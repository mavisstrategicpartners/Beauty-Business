'use strict';
/* Append-only, hash-chained audit log per tenant: each row's hash covers the previous row's hash,
   so editing or deleting any past row breaks verification from that point on. */
const crypto=require('node:crypto');
const H=(s)=>crypto.createHash('sha256').update(s).digest('hex');
const GENESIS='0'.repeat(64);
const rowHash=(prev,r)=>H([prev,r.tenant_id,r.ts,r.user_id||'',r.who||'',r.role||'',r.action,r.detail||''].join('\u001f'));
function append(db,tenant,{userId,who,role,action,detail}){
  const last=db.prepare('SELECT hash FROM audit WHERE tenant_id=? ORDER BY seq DESC LIMIT 1').get(tenant);
  const prev=last?last.hash:GENESIS,r={tenant_id:tenant,ts:Date.now(),user_id:userId||'',who:who||'system',role:role||'',action,detail:String(detail||'').slice(0,2000)};
  const hash=rowHash(prev,r);
  db.prepare('INSERT INTO audit(tenant_id,ts,user_id,who,role,action,detail,prev_hash,hash) VALUES(?,?,?,?,?,?,?,?,?)').run(tenant,r.ts,r.user_id,r.who,r.role,r.action,r.detail,prev,hash);
  return hash;
}
function verify(db,tenant){
  let prev=GENESIS,n=0;
  for(const r of db.prepare('SELECT * FROM audit WHERE tenant_id=? ORDER BY seq').all(tenant)){
    if(r.prev_hash!==prev)return {ok:false,at:r.seq,reason:'chain link broken (a row was removed or reordered)',checked:n};
    if(rowHash(prev,r)!==r.hash)return {ok:false,at:r.seq,reason:'row contents changed after it was written',checked:n};
    prev=r.hash;n++;
  }
  return {ok:true,checked:n,head:prev};
}
const list=(db,tenant,limit=200,offset=0)=>db.prepare('SELECT seq,ts,who,role,action,detail,hash FROM audit WHERE tenant_id=? ORDER BY seq DESC LIMIT ? OFFSET ?').all(tenant,limit,offset);
module.exports={append,verify,list,GENESIS};
