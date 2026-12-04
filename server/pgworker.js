'use strict';
/* Runs the PostgreSQL connection on its own thread. server/pgsync.js talks to it and waits for each answer,
   so the rest of the server can keep its simple one-query-at-a-time style with the same transaction behaviour. */
const {workerData}=require('node:worker_threads');
const {parentPort}=require('node:worker_threads');
const pg=require('pg');
pg.types.setTypeParser(20,Number);      // bigint (counts, millisecond timestamps) as numbers
pg.types.setTypeParser(1700,Number);    // numeric
const {url,schema,ssl,port}=workerData;
const client=new pg.Client({connectionString:url,ssl:ssl?{rejectUnauthorized:ssl==='verify'}:undefined,application_name:'beautybusiness'});
const ready=client.connect().then(async()=>{
  if(schema){await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);await client.query(`SET search_path TO "${schema}"`)}
});
ready.catch(()=>{});
parentPort.on('message',async(m)=>{
  const i32=new Int32Array(m.sab);let out;
  try{
    await ready;
    if(m.op==='end'){await client.end();out={ok:true}}
    else if(m.op==='dropSchema'){await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);out={ok:true}}
    else{const r=await client.query(m.multi?m.sql:{text:m.sql,values:m.params});const x=Array.isArray(r)?r[r.length-1]:r;out={ok:true,rows:x.rows||[],rowCount:x.rowCount||0}}
  }catch(e){out={ok:false,message:e.message,code:e.code,detail:e.detail,constraint:e.constraint}}
  port.postMessage(out);Atomics.store(i32,0,1);Atomics.notify(i32,0);
});
