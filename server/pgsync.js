'use strict';
/* A PostgreSQL connection with the same call style as node:sqlite (prepare().get/all/run, exec), so the whole server
   works on either database. One connection on a worker thread; each call waits for its answer, which keeps
   BEGIN ... COMMIT transactions exactly as they behave on SQLite. */
const {Worker,MessageChannel,receiveMessageOnPort}=require('node:worker_threads'),path=require('node:path');
const toPg=(sql)=>{   // ? placeholders -> $1,$2 ; MAX(a,b) -> GREATEST(a,b); skips text inside quotes
  let out='',n=0,q=false;
  for(let i=0;i<sql.length;i++){const ch=sql[i];if(ch==="'")q=!q;out+=(!q&&ch==='?')?'$'+(++n):ch}
  return out.replace(/\bMAX\(([^(),]+),([^(),]+)\)/g,'GREATEST($1,$2)');
};
/* statements written in SQLite flavour (CREATE TABLE ...) are translated: 64-bit integers, double precision, bytea, bigserial */
const ddl=(sql)=>/^\s*(CREATE|ALTER)\b/i.test(sql)?sql.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g,'BIGSERIAL PRIMARY KEY').replace(/\bINTEGER\b/g,'BIGINT').replace(/\bREAL\b/g,'DOUBLE PRECISION').replace(/\bBLOB\b/g,'BYTEA'):sql;
function connect(url,{schema,ssl}={}){
  const {port1,port2}=new MessageChannel(),sab=new SharedArrayBuffer(4),i32=new Int32Array(sab);
  const w=new Worker(path.join(__dirname,'pgworker.js'),{workerData:{url,schema,ssl,port:port2},transferList:[port2]});
  w.unref();let dead=null;w.on('error',e=>{dead=e});
  const call=(msg)=>{
    if(dead)throw dead;
    Atomics.store(i32,0,0);w.postMessage({...msg,sab});
    const r=Atomics.wait(i32,0,0,120000);if(r==='timed-out')throw new Error('The database did not answer in 120 seconds');
    const got=receiveMessageOnPort(port1);if(!got)throw dead||new Error('No answer from the database');
    const m=got.message;if(!m.ok){const e=new Error(m.message);e.code=m.code;e.detail=m.detail;e.constraint=m.constraint;throw e}
    return m;
  };
  let depth=0;
  const db={
    dialect:'postgres',schema,url,
    prepare(sql){const t=toPg(sql);return {
      get:(...p)=>call({sql:t,params:p}).rows[0],
      all:(...p)=>call({sql:t,params:p}).rows,
      run:(...p)=>({changes:call({sql:t,params:p}).rowCount})}},
    exec(sql){call({sql:ddl(sql),multi:true})},
    tx(fn){if(depth>0)return fn();db.exec('BEGIN');depth++;try{const r=fn();db.exec('COMMIT');return r}catch(e){try{db.exec('ROLLBACK')}catch{}throw e}finally{depth--}},
    dropSchema(){call({op:'dropSchema'})},
    close(){try{call({op:'end'})}catch{}try{w.terminate()}catch{}},
  };
  call({sql:'SELECT 1'});     // fail early if the database cannot be reached
  return db;
}
module.exports={connect,toPg};
