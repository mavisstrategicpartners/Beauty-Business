'use strict';
/* Backups you can trust: a restore point is only useful if it is complete, uncorrupted and its books balance.
   - checkState():  re-runs the accounting/booking rules on a whole business's data
   - fileBackup():  consistent copy of the entire database to a file outside the live database, with a checksum, pruned by age
   - verifyFile():  opens a backup file read-only and checks SQLite integrity, every business's ledger and every audit chain */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const Inv=require('./invariants'),Audit=require('./audit');

const EMPTY={journals:[],invoices:[],appts:[],payruns:{},stock:[],pkgs:[]};
/* Whole-state check: every rule the server enforces on a save, applied to the full data set. */
function checkState(state){
  const errs=Inv.check(EMPTY,state,{appts:new Set((state.appts||[]).map(a=>a.id))},{role:'owner'},{manualJournal:['owner']}).map(e=>e.message);
  const jids=new Set((state.journals||[]).map(j=>j.id));
  for(const i of state.invoices||[])if(i.jid&&!jids.has(i.jid))errs.push(`Invoice ${i.no} points to a journal (${i.jid}) that does not exist.`);
  return errs;
}
const sha256=(file)=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/* PostgreSQL tools read the connection from environment variables, so the password never appears in the process list. */
function pgEnv(url,dbname){const u=new URL(url);return {...process.env,PGHOST:u.hostname,PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:dbname||u.pathname.slice(1),...(u.searchParams.get('sslmode')?{PGSSLMODE:(m=>m==='no-verify'?'require':m)(u.searchParams.get('sslmode'))}:{})}}
const withDb=(url,name)=>{const u=new URL(url);u.pathname='/'+name;return u.toString()};
function pgTool(tool,args,env){const r=cp.spawnSync(tool,args,{env,encoding:'utf8'});if(r.error)throw new Error(`${tool} is not installed on this server (install the PostgreSQL client tools): ${r.error.message}`);if(r.status!==0)throw new Error(`${tool} failed: ${(r.stderr||'').trim().slice(0,300)}`);return r}
/* A restore must never recreate the "public" schema, or change privileges/ownership of a managed host such as Supabase
   (those statements fail there, or worse). So the restore uses a table of contents without schema, comment-on-schema and
   privilege entries. */
function restoreArgs(file,env){
  const toc=String(pgTool('pg_restore',['--list',file],env).stdout||'');
  const keep=toc.split('\n').filter(l=>!/^\d+; \d+ \d+ (SCHEMA - public|COMMENT - SCHEMA public|ACL|DEFAULT ACL|EXTENSION|COMMENT - EXTENSION) /.test(l));
  const list=path.join(require('node:os').tmpdir(),'bb-toc-'+crypto.randomBytes(5).toString('hex')+'.list');fs.writeFileSync(list,keep.join('\n'));
  return {args:['--no-owner','--no-privileges','-L',list],cleanup:()=>{try{fs.unlinkSync(list)}catch{}}};
}
const dumpSchemaArgs=(db)=>db.schema||/supabase\.(co|com)/i.test(db.url)?['--schema',db.schema||'public']:[];
function fileBackup(db,dir,{keep=14,label='backup'}={}){
  fs.mkdirSync(dir,{recursive:true});
  const stamp=new Date().toISOString().replace(/[:.]/g,'-'),pg=db.dialect==='postgres',file=path.join(dir,`bb-${label}-${stamp}.${pg?'pgdump':'db'}`);
  if(pg)pgTool('pg_dump',['--format=custom','--no-owner','--file',file,...(db.schema||/supabase\.(co|com)/i.test(db.url)?['--schema',db.schema||'public']:[])],pgEnv(process.env.BB_BACKUP_DATABASE_URL||db.url));   // on Supabase only our own schema is dumped; BB_BACKUP_DATABASE_URL can point at the direct connection   // consistent snapshot, safe while the app is running
  else db.exec(`VACUUM INTO '${file.replace(/'/g,"''")}'`);            // consistent snapshot, safe while the app is running
  const sum=sha256(file);fs.writeFileSync(file+'.sha256',sum+'  '+path.basename(file)+'\n');
  const old=fs.readdirSync(dir).filter(f=>/^bb-.*\.(db|pgdump)$/.test(f)).sort();
  for(const f of old.slice(0,Math.max(0,old.length-keep))){for(const x of [f,f+'.sha256'])try{fs.unlinkSync(path.join(dir,x))}catch{}}
  return {file,bytes:fs.statSync(file).size,sha:sum};
}

function checkTenants(db,rep,bad){
  const Store=require('./store');
  for(const t of db.prepare("SELECT id,name FROM tenants WHERE id!='platform'").all()){
    const errs=checkState(Store.loadAll(db,t.id)),au=Audit.verify(db,t.id);
    rep.tenants.push({id:t.id,name:t.name,ledgerErrors:errs.length,auditOk:au.ok,auditRows:au.checked});
    for(const e of errs.slice(0,5))bad(`${t.name}: ${e}`);if(!au.ok)bad(`${t.name}: audit trail ${au.reason}`);
  }
}
/* A PostgreSQL backup is checked by restoring it into a scratch database, running the same checks as for a file, and dropping the scratch database. */
function verifyPg(file,db,rep,bad){
  try{pgTool('pg_restore',['--list',file],pgEnv(db.url))}catch(e){bad('Not a readable PostgreSQL backup: '+e.message);return rep}
  const {connect}=require('./pgsync'),name='bb_verify_'+crypto.randomBytes(4).toString('hex');let admin;
  try{admin=connect(withDb(db.url,'postgres'))}catch(e){rep.note='Deep check skipped (could not connect to the maintenance database): '+e.message;return rep}
  let scratch;
  try{admin.exec(`CREATE DATABASE "${name}"`)}catch(e){rep.note='Deep check skipped (this login may not create databases): '+e.message;admin.close();return rep}
  try{
    const ra=restoreArgs(file,pgEnv(db.url));try{pgTool('pg_restore',[...ra.args,'--dbname',name,file],pgEnv(db.url,name))}finally{ra.cleanup()}
    scratch=connect(withDb(db.url,name),{schema:db.schema});checkTenants(scratch,rep,bad);rep.deep=true;
  }catch(e){bad('Check failed: '+e.message)}
  finally{try{scratch&&scratch.close()}catch{}try{admin.exec(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)}catch{}admin.close()}
  return rep;
}
function verifyFile(file,db){
  const rep={file,ok:true,problems:[],tenants:[]};const bad=(m)=>{rep.ok=false;rep.problems.push(m)};
  if(!fs.existsSync(file)){bad('Backup file not found');return rep}
  const side=file+'.sha256';
  if(fs.existsSync(side)){const want=fs.readFileSync(side,'utf8').split(/\s+/)[0];if(want!==sha256(file))bad('Checksum does not match: the file changed or is damaged')}else rep.note='No checksum file next to it';
  if(/\.pgdump$/.test(file)){if(!db||db.dialect!=='postgres'){rep.note=(rep.note?rep.note+'. ':'')+'PostgreSQL backup: only the checksum was checked (pass the live PostgreSQL connection to check the contents)';return rep}return verifyPg(file,db,rep,bad)}
  let sdb;try{sdb=new DatabaseSync(file,{readOnly:true})}catch(e){bad('Not a readable database: '+e.message);return rep}
  db=sdb;try{
    const ic=db.prepare('PRAGMA integrity_check').all().map(r=>Object.values(r)[0]);if(ic.length!==1||ic[0]!=='ok')bad('SQLite integrity check failed: '+ic.slice(0,3).join('; '));
    checkTenants(db,rep,bad);
  }catch(e){bad('Check failed: '+e.message)}finally{try{db.close()}catch{}}
  return rep;
}
module.exports={restoreArgs,dumpSchemaArgs,checkState,fileBackup,verifyFile,sha256,pgEnv,pgTool,withDb};
