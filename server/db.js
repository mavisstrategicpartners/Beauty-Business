'use strict';
const {DatabaseSync}=require('node:sqlite');
const Schema=require('./schema');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const CORE=`
  CREATE TABLE IF NOT EXISTS tenants(id TEXT PRIMARY KEY,name TEXT NOT NULL,plan TEXT NOT NULL DEFAULT 'Starter',status TEXT NOT NULL DEFAULT 'active',flags TEXT NOT NULL DEFAULT '{}',created INTEGER NOT NULL,slug TEXT);
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id),email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,role TEXT NOT NULL,branch TEXT NOT NULL DEFAULT '',staff_id TEXT NOT NULL DEFAULT '',pw_hash TEXT NOT NULL,salt TEXT NOT NULL,failed INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,must_change INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,last_login INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,exp INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,ip TEXT,ua TEXT,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS resets(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,exp INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS state(tenant_id TEXT NOT NULL,key TEXT NOT NULL,rev INTEGER NOT NULL DEFAULT 1,json TEXT NOT NULL,PRIMARY KEY(tenant_id,key));
  CREATE TABLE IF NOT EXISTS seq(tenant_id TEXT NOT NULL,key TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(tenant_id,key));
  CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id TEXT NOT NULL,ts INTEGER NOT NULL,user_id TEXT,who TEXT,role TEXT,action TEXT NOT NULL,detail TEXT,prev_hash TEXT NOT NULL,hash TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS audit_t ON audit(tenant_id,seq);
  CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,channel TEXT NOT NULL,to_addr TEXT NOT NULL,body TEXT NOT NULL,idem TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,err TEXT,provider_id TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL,UNIQUE(tenant_id,idem));
  CREATE TABLE IF NOT EXISTS backups(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,ts INTEGER NOT NULL,label TEXT,bytes INTEGER NOT NULL,sha TEXT NOT NULL,data BLOB NOT NULL);
  CREATE TABLE IF NOT EXISTS tenant_cfg(tenant_id TEXT NOT NULL,key TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(tenant_id,key));
  CREATE TABLE IF NOT EXISTS client_otps(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,phone TEXT NOT NULL,hash TEXT NOT NULL,exp INTEGER NOT NULL,tries INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,kind TEXT NOT NULL,target TEXT,amount REAL NOT NULL,descr TEXT,status TEXT NOT NULL,pf_id TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL)
  `;
const SQLITE_OPEN=/\.db$|:memory:|\.sqlite3?$/;
const isPg=(t)=>/^postgres(ql)?:\/\//i.test(String(t||''));
/* DDL is written in SQLite flavour and translated for PostgreSQL (64-bit integers, double precision, bytea, bigserial). */
const forPg=(sql)=>sql.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g,'BIGSERIAL PRIMARY KEY').replace(/\bINTEGER\b/g,'BIGINT').replace(/\bREAL\b/g,'DOUBLE PRECISION').replace(/\bBLOB\b/g,'BYTEA');
function statements(){return CORE.split(';').map(x=>x.trim()).filter(Boolean).concat(Schema.ddl())}
function open(target,opts={}){
  if(isPg(target)){
    const db=require('./pgsync').connect(target,{schema:opts.schema,ssl:opts.ssl});
    const run=(sqls)=>{for(const x of sqls)db.exec(forPg(x))};
    db.tx(()=>{run(statements());for(const x of Schema.PG_ONLY)db.exec(x)});
    return db;
  }
  const file=target;
  if(file!==':memory:')fs.mkdirSync(path.dirname(file),{recursive:true});
  const db=new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;');
  db.dialect='sqlite';let depth=0;
  db.tx=(fn)=>{if(depth>0)return fn();db.exec('BEGIN');depth++;try{const r=fn();db.exec('COMMIT');return r}catch(e){try{db.exec('ROLLBACK')}catch{}throw e}finally{depth--}};
  // older databases: add the slug column, and rename payments.desc (a reserved word in PostgreSQL)
  const has=(t,c)=>db.prepare(`SELECT 1 FROM pragma_table_info('${t}') WHERE name=?`).get(c);
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='tenants'").get()&&!has('tenants','slug'))db.exec('ALTER TABLE tenants ADD COLUMN slug TEXT');
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='payments'").get()&&has('payments','desc')&&!has('payments','descr'))db.exec('ALTER TABLE payments RENAME COLUMN "desc" TO descr');
  for(const x of statements())db.exec(x);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug ON tenants(slug) WHERE slug IS NOT NULL');
  return db;
}
;const rid=(p)=>p+crypto.randomBytes(6).toString('hex');
module.exports={open,rid,isPg,forPg};
