#!/usr/bin/env node
'use strict';
/* Copy a whole BeautyBusiness SQLite database into an EMPTY PostgreSQL database, then prove the copy is identical.
     node tools/migrate-to-postgres.js <path/to/beautybusiness.db> <postgres://user:pass@host:5432/dbname> [--schema name]
   Nothing is changed in the SQLite file (a temporary copy is used). Afterwards the same checks as a restore are run on PostgreSQL:
   every business's records read back identical, every ledger balances, every audit chain is intact.
   Then start the server with DATABASE_URL set to the same address. Keep the SQLite file as your fallback. */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const D=require('../server/db'),Store=require('../server/store'),Audit=require('../server/audit'),B=require('../server/backup'),Mon=require('../server/monitor');
const a=process.argv.slice(2),pos=a.filter(x=>!x.startsWith('--')),si=a.indexOf('--schema');
const [src,url]=pos,schema=si>=0?a[si+1]:undefined;
if(!src||!url||!D.isPg(url)){console.error('Usage: node tools/migrate-to-postgres.js <sqlite file> <postgres://...> [--schema name]');process.exit(2)}
if(!fs.existsSync(src)){console.error('No such file: '+src);process.exit(2)}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bb-mig-')),copy=path.join(tmp,'src.db');
const s0=new (require('node:sqlite').DatabaseSync)(src,{readOnly:true});s0.exec(`VACUUM INTO '${copy.replace(/'/g,"''")}'`);s0.close();
const from=D.open(copy);Mon.ensure(from);Store.migrateLegacy(from);
const to=D.open(url,{schema});Mon.ensure(to);
if(to.prepare('SELECT COUNT(*) c FROM tenants').get().c){console.error('The PostgreSQL database already has data. Use an empty database.');process.exit(1)}
const stable=(v)=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x);
const PLAIN=['tenants','users','sessions','resets','seq','audit','outbox','backups','tenant_cfg','client_otps','payments','events','alerts'];
const problems=[];
to.tx(()=>{
  for(const t of PLAIN){
    const rows=from.prepare(`SELECT * FROM ${t}`).all();if(!rows.length)continue;
    const cols=Object.keys(rows[0]).filter(c=>!(t==='tenants'&&0)),ins=to.prepare(`INSERT INTO ${t}(${cols.map(c=>`"${c}"`).join(',')}) VALUES(${cols.map(()=>'?').join(',')})`);
    for(const r of rows)ins.run(...cols.map(c=>r[c]===undefined?null:(r[c] instanceof Uint8Array&&!Buffer.isBuffer(r[c])?Buffer.from(r[c]):r[c])));
    if(t==='audit'||t==='events')to.prepare(`SELECT setval(pg_get_serial_sequence('${t}','${t==='audit'?'seq':'id'}'),(SELECT MAX(${t==='audit'?'seq':'id'}) FROM ${t}))`).get();
    console.log(`  ${t}: ${rows.length} rows`);
  }
  for(const t of from.prepare('SELECT id FROM tenants').all()){
    const st=Store.loadAll(from,t.id);Store.writeKeys(to,t.id,st,Store.ALL);
    for(const r of from.prepare('SELECT key,rev,json FROM state WHERE tenant_id=?').all(t.id))to.prepare('UPDATE state SET rev=? WHERE tenant_id=? AND key=?').run(r.rev,t.id,r.key);
  }
});
for(const t of from.prepare('SELECT id,name FROM tenants').all()){
  const x=Store.loadAll(from,t.id),y=Store.loadAll(to,t.id);
  if(stable(x)!==stable(y))problems.push(`${t.name}: records differ after the copy`);
  const errs=B.checkState(y);if(errs.length)problems.push(`${t.name}: ${errs[0]}`);
  const au=Audit.verify(to,t.id);if(!au.ok)problems.push(`${t.name}: audit trail ${au.reason}`);
  console.log(`  ${t.name}: ${['clients','appts','invoices','journals'].map(k=>y[k].length+' '+k).join(', ')}; ledger ${errs.length?'PROBLEM':'balanced'}; audit ${au.ok?'intact':'BROKEN'}`);
}
for(const t of PLAIN){const n=from.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c,m=to.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;if(n!==m)problems.push(`${t}: ${n} rows became ${m}`)}
from.close();to.close();fs.rmSync(tmp,{recursive:true,force:true});
if(problems.length){console.error('\nThe copy did NOT verify:\n - '+problems.join('\n - '));process.exit(1)}
console.log('\nDone. PostgreSQL holds an identical, verified copy. Set DATABASE_URL to this address and start the server.');
