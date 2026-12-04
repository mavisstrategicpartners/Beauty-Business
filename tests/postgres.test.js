// PostgreSQL-only behaviour. Needs a database: BB_TEST_PG=postgres://user@host:5432/dbname node --test tests/postgres.test.js
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const URL_=process.env.BB_TEST_PG;
const {createApp}=require('../server/server.js'),Store=require('../server/store.js'),B=require('../server/backup.js');
const mk=async()=>{const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:1e5});await app.bootstrap();return app};

test('PostgreSQL refuses an unbalanced journal when the transaction commits',{skip:!URL_},async()=>{
  const app=await mk();try{
    const db=app.db;let err;
    try{db.tx(()=>{db.prepare("INSERT INTO journals(tenant_id,id,ord,h,date,memo,extra) VALUES('t1','J-UNBAL',0,'x','2026-12-01','test','{}')").run();
      db.prepare("INSERT INTO journal_lines(tenant_id,parent_id,n,a,dr,cr,extra) VALUES('t1','J-UNBAL',0,'1000',100,0,'{}')").run();
      db.prepare("INSERT INTO journal_lines(tenant_id,parent_id,n,a,dr,cr,extra) VALUES('t1','J-UNBAL',1,'4000',0,90,'{}')").run()})}catch(e){err=e}
    assert.ok(err&&/does not balance/.test(err.message),'refused: '+(err&&err.message));assert.equal(db.prepare("SELECT COUNT(*) c FROM journals WHERE id='J-UNBAL'").get().c,0,'rolled back');
    db.tx(()=>{db.prepare("INSERT INTO journals(tenant_id,id,ord,h,date,memo,extra) VALUES('t1','J-OK',0,'x','2026-12-01','test','{}')").run();
      db.prepare("INSERT INTO journal_lines(tenant_id,parent_id,n,a,dr,cr,extra) VALUES('t1','J-OK',0,'1000',100,0,'{}')").run();
      db.prepare("INSERT INTO journal_lines(tenant_id,parent_id,n,a,dr,cr,extra) VALUES('t1','J-OK',1,'4000',0,100,'{}')").run()});
    assert.equal(db.prepare("SELECT COUNT(*) c FROM journals WHERE id='J-OK'").get().c,1,'a balanced one is accepted');
  }finally{await app.close()}});

test('PostgreSQL backup: pg_dump file is checksummed, restored into a scratch database and checked; a damaged copy is refused',{skip:!URL_},async()=>{
  const app=await mk();const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bb-pg-'));
  try{
    const r=B.fileBackup(app.db,dir,{label:'t'});assert.match(r.file,/\.pgdump$/);
    const v=B.verifyFile(r.file,app.db);assert.equal(v.ok,true,JSON.stringify(v));assert.equal(v.deep,true,'contents were checked in a scratch database');
    assert.ok(v.tenants.find(t=>t.id==='t1'&&t.auditOk&&t.ledgerErrors===0));
    const bad=r.file.replace('.pgdump','-x.pgdump');fs.copyFileSync(r.file,bad);const b=fs.readFileSync(bad);b[Math.floor(b.length/2)]^=0xff;fs.writeFileSync(bad,b);fs.copyFileSync(r.file+'.sha256',bad+'.sha256');
    assert.equal(B.verifyFile(bad,app.db).ok,false);
  }finally{await app.close()}});
