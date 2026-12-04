// Backup and restore integrity. Run: node --test tests/backup.test.js
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {createApp}=require('../server/server.js'),B=require('../server/backup.js'),Store=require('../server/store.js'),Audit=require('../server/audit.js');
const {DatabaseSync}=require('node:sqlite');
const mkApp=async(file)=>{const app=createApp({port:0,dbFile:file,secret:'test-secret',demo:true,dev:true,rate:10000});await app.bootstrap();return app};
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'bbk-'));

test('file backup is consistent, checksummed, verifiable and pruned',async()=>{
  const dir=tmp(),app=await mkApp(path.join(dir,'live.db'));try{
    const bd=path.join(dir,'bk');const r=B.fileBackup(app.db,bd,{keep:2,label:'t'});
    assert.ok(fs.existsSync(r.file)&&fs.existsSync(r.file+'.sha256'));
    const v=B.verifyFile(r.file);assert.equal(v.ok,true,JSON.stringify(v.problems));assert.ok(v.tenants.length>=1&&v.tenants.every(t=>t.auditOk&&t.ledgerErrors===0));
    // flip a byte: checksum must catch it
    const bad=r.file.replace('.db','-bad.db');fs.copyFileSync(r.file,bad);fs.copyFileSync(r.file+'.sha256',bad+'.sha256');const buf=fs.readFileSync(bad);buf[buf.length-50]^=0xff;fs.writeFileSync(bad,buf);
    assert.equal(B.verifyFile(bad).ok,false,'damaged backup is rejected');
    assert.equal(B.verifyFile(path.join(dir,'nope.db')).ok,false);
    // pruning keeps only the newest N
    for(let i=0;i<3;i++){await new Promise(r=>setTimeout(r,5));B.fileBackup(app.db,bd,{keep:2,label:'t'})}
    assert.equal(fs.readdirSync(bd).filter(f=>/^bb-t-.*\.db$/.test(f)&&!f.includes('-bad')).length,2);
  }finally{await app.close()}});

test('a backup whose books do not balance is detected and refused on restore',async()=>{
  const app=await mkApp(':memory:');try{
    const st=Store.loadAll(app.db,'t1');assert.deepEqual(B.checkState(st),[],'demo data is clean');
    const snapOk=Store.snapshot(app.db,'t1','good');
    st.journals[0].lines[0].dr+=100;                                  // tamper: unbalanced journal
    assert.ok(B.checkState(st).some(e=>/balance/i.test(e)));
    // a damaged backup (the database itself would refuse unbalanced journals, so build the file by hand)
    const zlib=require('node:zlib'),crypto=require('node:crypto'),raw=zlib.gzipSync(JSON.stringify({state:st,seq:Store.seqAll(app.db,'t1'),at:Date.now()}));
    app.db.prepare('INSERT INTO backups(id,tenant_id,ts,label,bytes,sha,data) VALUES(?,?,?,?,?,?,?)').run('bk_bad','t1',Date.now(),'bad',raw.length,crypto.createHash('sha256').update(raw).digest('hex'),raw);
    const snapBad={id:'bk_bad'};
    const r=Store.restore(app.db,'t1',snapBad.id);assert.ok(r.error&&/do not balance/.test(r.error),'refused: '+JSON.stringify(r));
    assert.ok(Store.restore(app.db,'t1',snapOk.id).ok,'the good one still restores');
    assert.deepEqual(B.checkState(Store.loadAll(app.db,'t1')),[]);
    // corrupt stored bytes: integrity check catches it
    app.db.prepare('UPDATE backups SET data=? WHERE id=?').run(Buffer.from('garbage'),snapOk.id);assert.match(Store.restore(app.db,'t1',snapOk.id).error,/integrity/);
  }finally{await app.close()}});

test('restore tool: verifies, refuses a bad file, keeps the old database, and the restored data matches',async()=>{
  const dir=tmp(),live=path.join(dir,'live.db'),app=await mkApp(live);const bd=path.join(dir,'bk');
  const before=Store.loadAll(app.db,'t1'),bk=B.fileBackup(app.db,bd,{label:'t'});
  // change data after the backup
  app.db.prepare("DELETE FROM invoices WHERE tenant_id='t1'").run();await app.close();
  const tool=path.join(__dirname,'..','tools','restore-db.js');
  const bad=bk.file.replace('.db','-x.db');fs.copyFileSync(bk.file,bad);const b=fs.readFileSync(bad);b[b.length-80]^=1;fs.writeFileSync(bad,b);fs.copyFileSync(bk.file+'.sha256',bad+'.sha256');   // the checksum written with the good copy no longer matches
  assert.notEqual(cp.spawnSync('node',[tool,bad,'--to',live]).status,0,'bad file refused');
  const ok=cp.spawnSync('node',[tool,bk.file,'--to',live],{encoding:'utf8'});assert.equal(ok.status,0,ok.stdout+ok.stderr);
  assert.ok(fs.readdirSync(dir).some(f=>f.startsWith('live.db.before-restore-')),'old database kept');
  const d=new DatabaseSync(live);try{const after=Store.loadAll(d,'t1');assert.equal(after.invoices.length,before.invoices.length);assert.deepEqual(B.checkState(after),[]);assert.equal(Audit.verify(d,'t1').ok,true)}finally{d.close()}
});

test('API: owner can verify a backup; only platform admin can write a file backup; reception cannot touch backups',async()=>{
  const dir=tmp(),app=await mkApp(path.join(dir,'live.db'));const base='http://localhost:'+await app.listen();
  const call=async(m,u,b,t)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?JSON.stringify(b):undefined});return {s:r.status,j:await r.json().catch(()=>({}))}};
  const login=async(e)=>(await call('POST','/api/auth/login',{email:e,password:'Salon#2026'})).j.token;
  try{const o=await login('naomi@ubuhle.example'),r=await login('nomsa@ubuhle.example'),a=await login('platform@beautybusiness.example');
    const bk=await call('POST','/api/backups',{label:'api'},o);assert.equal(bk.s,200);
    const v=await call('GET',`/api/backups/${bk.j.id}/verify`,null,o);assert.equal(v.s,200);assert.equal(v.j.ok,true);
    assert.equal((await call('GET',`/api/backups/${bk.j.id}/verify`,null,r)).s,403);assert.equal((await call('POST','/api/admin/file-backup',{},o)).s,403);
    const f=await call('POST','/api/admin/file-backup',{},a);assert.equal(f.s,200,JSON.stringify(f.j));assert.equal(f.j.verified.ok,true);
  }finally{await app.close()}});
