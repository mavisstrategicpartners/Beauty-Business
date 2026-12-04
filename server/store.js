'use strict';
const zlib=require('node:zlib'),crypto=require('node:crypto');
const P=require('./policy');
const {rid}=require('./db');
const ALL=[...P.ARR_KEYS,...P.OBJ_KEYS];
const emptyFor=(k)=>P.ARR_KEYS.includes(k)?[]:{};
const {ENT,q}=require('./schema');
const REL='"@rel"';   // marker kept in the "state" table for record types that now live in their own tables
const sha1=(x)=>crypto.createHash('sha1').update(x).digest('hex');
const stable=(v)=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x);
const isObj=(x)=>x&&typeof x==='object'&&!Array.isArray(x);
/* split one record into typed column values plus the leftover fields ("extra") */
function split(cols,obj,skip){
  const vals={},extra={},used=new Set();
  for(const c of cols){const v=obj[c.f];let ok=false;
    if(c.t==='text')ok=typeof v==='string';else if(c.t==='ref')ok=typeof v==='string'&&v!=='';else if(c.t==='num')ok=typeof v==='number'&&Number.isFinite(v);else if(c.t==='bool')ok=typeof v==='boolean';
    vals[c.col]=ok?(c.t==='bool'?(v?1:0):v):null;if(ok)used.add(c.f)}
  for(const k of Object.keys(obj))if(!used.has(k)&&!skip.has(k)&&obj[k]!==undefined)extra[k]=obj[k];
  return {vals,extra};
}
function join(cols,row){
  const x=row.extra,o=x&&x!=='{}'?JSON.parse(x):{};
  for(let i=0;i<cols.length;i++){const c=cols[i],v=row[c.col];if(v!==null&&v!==undefined)o[c.f]=c.b?v!==0:v}
  return o}
function loadEntity(db,tenant,key){
  const e=ENT[key],rows=db.prepare(`SELECT * FROM ${q(e.table)} WHERE tenant_id=? ORDER BY ord`).all(tenant);
  if(!e.prepared){for(const c of e.cols)c.b=c.t==='bool';for(const k of Object.values(e.kids||{}))for(const c of k.cols)c.b=c.t==='bool';e.prepared=true}
  const kids={};
  for(const [kf,k] of Object.entries(e.kids||{})){const m=new Map();
    for(const r of db.prepare(`SELECT * FROM ${q(k.table)} WHERE tenant_id=? ORDER BY parent_id,n`).all(tenant)){(m.get(r.parent_id)||m.set(r.parent_id,[]).get(r.parent_id)).push(join(k.cols,r))}
    kids[kf]=m}
  return rows.map(r=>{const o=join(e.cols,r),kk=o._kids||[];delete o._kids;if(!e.noid)o.id=r.id;for(const kf of kk)o[kf]=(kids[kf]&&kids[kf].get(r.id))||[];return o});
}
/* Read-only copy of a business's records, kept in memory and re-read only when something was saved (the per-record-type revision numbers change).
   Callers must treat it as read-only. Anything that changes records uses loadAll(), which always returns a private copy. */
const shared=new WeakMap();
function loadShared(db,tenant){
  const sig=db.prepare('SELECT key,rev FROM state WHERE tenant_id=? ORDER BY key').all(tenant).map(r=>r.key+':'+r.rev).join('|');
  let m=shared.get(db);if(!m)shared.set(db,m=new Map());
  const c=m.get(tenant);if(c&&c.sig===sig)return c.state;
  const state=loadAll(db,tenant);m.delete(tenant);m.set(tenant,{sig,state});if(m.size>30)m.delete(m.keys().next().value);
  return state;
}
function loadAll(db,tenant){
  const s={};for(const k of ALL)s[k]=emptyFor(k);
  for(const r of db.prepare('SELECT key,json FROM state WHERE tenant_id=?').all(tenant))if(!ENT[r.key])s[r.key]=JSON.parse(r.json);
  for(const k of Object.keys(ENT))s[k]=loadEntity(db,tenant,k);
  return s;
}
const revs=(db,tenant)=>Object.fromEntries(db.prepare('SELECT key,rev FROM state WHERE tenant_id=?').all(tenant).map(r=>[r.key,r.rev]));
function writeEntity(db,tenant,key,arr){
  const e=ENT[key];if(!Array.isArray(arr))throw new Error(`${key} must be a list`);
  const ex=new Map(db.prepare(`SELECT id,ord,h FROM ${q(e.table)} WHERE tenant_id=?`).all(tenant).map(r=>[r.id,r]));
  const seen=new Set(),occ=new Map(),items=[];
  for(const o of arr){
    if(!isObj(o))throw new Error(`${key}: every record must be an object`);
    const h=sha1(stable(o));let id=e.noid?null:o.id;
    if(e.noid){const n=(occ.get(h)||0)+1;occ.set(h,n);id=h+'.'+n}
    if(typeof id!=='string'||!id)throw new Error(`${key}: a record has no id`);
    if(seen.has(id))throw new Error(`${key}: duplicate id ${id}`);seen.add(id);items.push({o,id,h})}
  // keep the list order with a sparse "ord" so adding at the front or back, or removing, rewrites only the rows that changed
  let prev=-Infinity,inc=true;for(const it of items){const r=ex.get(it.id);if(r){if(r.ord<=prev){inc=false;break}prev=r.ord}}
  const n=items.length;let ords=new Array(n);
  if(inc){let i=0;while(i<n){const r=ex.get(items[i].id);if(r){ords[i]=r.ord;i++;continue}
      let j=i;while(j<n&&!ex.get(items[j].id))j++;const m=j-i,L=i>0?ords[i-1]:null,R=j<n?ex.get(items[j].id).ord:null;
      for(let t=0;t<m;t++)ords[i+t]=L===null&&R===null?i+t+1:L===null?R-(m-t):R===null?L+t+1:L+(R-L)*(t+1)/(m+1);
      if(L!==null&&R!==null&&(R-L)/(m+1)<1e-7)inc=false;i=j}}
  if(!inc)ords=items.map((_,i)=>i+1);
  for(const id of ex.keys())if(!seen.has(id))db.prepare(`DELETE FROM ${q(e.table)} WHERE tenant_id=? AND id=?`).run(tenant,id);
  const colNames=e.cols.map(c=>c.col);
  const ins=db.prepare(`INSERT INTO ${q(e.table)}(tenant_id,id,ord,h,${colNames.map(q).join(',')}${colNames.length?',':''}extra) VALUES(${'?,'.repeat(4+colNames.length)}?) ON CONFLICT(tenant_id,id) DO UPDATE SET ord=excluded.ord,h=excluded.h,${colNames.map(c=>`${q(c)}=excluded.${q(c)}`).join(',')}${colNames.length?',':''}extra=excluded.extra`);
  const setOrd=db.prepare(`UPDATE ${q(e.table)} SET ord=? WHERE tenant_id=? AND id=?`);
  items.forEach((it,i)=>{
    const r=ex.get(it.id);
    if(r&&r.h===it.h){if(r.ord!==ords[i])setOrd.run(ords[i],tenant,it.id);return}
    const kidKeys=Object.keys(e.kids||{}).filter(kf=>Array.isArray(it.o[kf])&&it.o[kf].every(isObj));
    const skip=new Set(['id',...kidKeys]);const {vals,extra}=split(e.cols,it.o,skip);
    if(kidKeys.length)extra._kids=kidKeys;
    ins.run(tenant,it.id,ords[i],it.h,...colNames.map(c=>vals[c]),JSON.stringify(extra));
    for(const kf of kidKeys){const k=e.kids[kf],kn=k.cols.map(c=>c.col);
      db.prepare(`DELETE FROM ${q(k.table)} WHERE tenant_id=? AND parent_id=?`).run(tenant,it.id);
      const ki=db.prepare(`INSERT INTO ${q(k.table)}(tenant_id,parent_id,n,${kn.map(q).join(',')}${kn.length?',':''}extra) VALUES(?,?,?,${'?,'.repeat(kn.length)}?)`);
      it.o[kf].forEach((line,n)=>{const sp=split(k.cols,line,new Set());ki.run(tenant,it.id,n,...kn.map(c=>sp.vals[c]),JSON.stringify(sp.extra))})}
  });
}
function writeKeys(db,tenant,state,keys){
  db.tx(()=>{
    const up=db.prepare('INSERT INTO state(tenant_id,key,rev,json) VALUES(?,?,1,?) ON CONFLICT(tenant_id,key) DO UPDATE SET rev=state.rev+1,json=excluded.json');
    for(const k of keys){
      if(ENT[k]){writeEntity(db,tenant,k,state[k]);up.run(tenant,k,REL)}
      else up.run(tenant,k,JSON.stringify(state[k]));
    }
  });
}
/* Remove every record of one business (used when a backup is restored over it). */
function wipe(db,tenant){db.tx(()=>{db.prepare('DELETE FROM state WHERE tenant_id=?').run(tenant);for(const e of Object.values(ENT))db.prepare(`DELETE FROM ${q(e.table)} WHERE tenant_id=?`).run(tenant)})}
/* Databases made before the relational tables hold each record type as one JSON document. Convert them once, and check
   that every record reads back identical before committing; if anything differs the conversion is rolled back. */
function migrateLegacy(db,{beforeFirst}={}){
  const rows=db.prepare('SELECT tenant_id,key,json FROM state').all().filter(r=>ENT[r.key]&&r.json!==REL);
  if(!rows.length)return {migrated:0};
  if(beforeFirst)beforeFirst(rows.length);
  let n=0;const byT={};for(const r of rows)(byT[r.tenant_id]||(byT[r.tenant_id]=[])).push(r);
  for(const [t,rs] of Object.entries(byT)){
    db.tx(()=>{
      for(const r of rs){
        const arr=JSON.parse(r.json);writeEntity(db,t,r.key,arr);
        const back=loadEntity(db,t,r.key);
        if(stable(back)!==stable(arr))throw new Error(`Migration check failed for ${t}/${r.key}: records did not read back identical`);
        db.prepare('UPDATE state SET json=? WHERE tenant_id=? AND key=?').run(REL,t,r.key);n+=arr.length;
      }
    });
  }
  return {migrated:n,tables:rows.length};
}
function seqNext(db,tenant,key){
  db.prepare('INSERT INTO seq(tenant_id,key,n) VALUES(?,?,1) ON CONFLICT(tenant_id,key) DO UPDATE SET n=seq.n+1').run(tenant,key);
  return db.prepare('SELECT n FROM seq WHERE tenant_id=? AND key=?').get(tenant,key).n;
}
const seqAll=(db,tenant)=>Object.fromEntries(db.prepare('SELECT key,n FROM seq WHERE tenant_id=?').all(tenant).map(r=>[r.key,r.n]));
function seqRaise(db,tenant,map){
  for(const [k,n] of Object.entries(map||{}))db.prepare('INSERT INTO seq(tenant_id,key,n) VALUES(?,?,?) ON CONFLICT(tenant_id,key) DO UPDATE SET n=MAX(seq.n,excluded.n)').run(tenant,k,n);
}
function seedTenant(db,tenant,state){
  db.tx(()=>{for(const k of ALL)if(state[k]!==undefined)writeKeys(db,tenant,state,[k]);seqRaise(db,tenant,state.seq)});
}
/* A new business starts with the catalogue (services, staff templates, plans) but none of the demo's transactions. */
function blankFrom(tpl,name){
  const s=JSON.parse(JSON.stringify(tpl));
  for(const k of ['appts','invoices','journals','expenses','payables','pos','stockLog','leaves','attendance','msgs','tasks','notes','complaints','waitlist','approvals','campaigns','statements','pkgs','members','clients'])s[k]=[];
  s.payruns={};s.drafts={};s.seq={};for(const a of s.autos||[])a.sent=0;s.settings.salon=name;s.settings.legal=name;
  s.settings.vatNo='';s.settings.reviewLink='';s.settings.online={enabled:false,leadMin:120,daysAhead:60,text:'',svcIds:null};
  // one branch to start with (the owner adds more in Settings) and one team member: the owner
  const first=(tpl.branchesCfg&&tpl.branchesCfg.list&&tpl.branchesCfg.list[0])||{id:'rb',cap:{chair:3,basin:1,nail:3,room:2},priceAdj:1,open:{1:[480,1080],2:[480,1080],3:[480,1080],4:[480,1080],5:[480,1080],6:[480,960]}};
  const br={...JSON.parse(JSON.stringify(first)),id:'rb',name:'Main branch',city:'',address:'',priceAdj:1,active:true};
  s.branchesCfg={list:[br]};
  s.staff=[{id:'st1',name:'Owner',title:'Owner',branch:'rb',skills:['cut','blow','colour','braid','nails','lash','skin'],emp:'contractor',base:0,paye:0,rates:{hair:0,colour:0,braids:0,nails:0,lash:0,skin:0,retail:0},color:'#B83A66',days:[1,2,3,4,5,6],bookable:true,phone:'',active:true}];
  for(const v of s.services||[])v.branches=['rb'];
  for(const it of s.stock||[]){const q={};q.rb=0;it.qty=q}
  return s;
}
function snapshot(db,tenant,label){
  const data=zlib.gzipSync(JSON.stringify({state:loadAll(db,tenant),seq:seqAll(db,tenant),at:Date.now()}));
  const id=rid('bk_'),sha=crypto.createHash('sha256').update(data).digest('hex');
  db.prepare('INSERT INTO backups(id,tenant_id,ts,label,bytes,sha,data) VALUES(?,?,?,?,?,?,?)').run(id,tenant,Date.now(),label||'',data.length,sha,data);
  // keep the newest 30 automatic copies per business; manual and safety copies are never pruned
  const auto=db.prepare("SELECT id FROM backups WHERE tenant_id=? AND label='Nightly backup' ORDER BY ts DESC").all(tenant);
  for(const o of auto.slice(30))db.prepare('DELETE FROM backups WHERE id=?').run(o.id);
  return {id,bytes:data.length,sha};
}
function restore(db,tenant,backupId){
  const b=db.prepare('SELECT * FROM backups WHERE id=? AND tenant_id=?').get(backupId,tenant);if(!b)return {error:'Backup not found'};
  if(crypto.createHash('sha256').update(b.data).digest('hex')!==b.sha)return {error:'Backup file failed its integrity check'};
  const j=JSON.parse(zlib.gunzipSync(b.data));
  const errs=require('./backup').checkState(j.state);if(errs.length)return {error:'This backup was not restored because its books do not balance: '+errs.slice(0,3).join(' ')};
  db.tx(()=>{wipe(db,tenant);for(const k of ALL)if(j.state[k]!==undefined)writeKeys(db,tenant,j.state,[k]);seqRaise(db,tenant,j.seq)});
  return {ok:true,at:j.at};
}
module.exports={loadShared,migrateLegacy,wipe,loadAll,revs,writeKeys,seqNext,seqAll,seqRaise,seedTenant,blankFrom,snapshot,restore,ALL,emptyFor};
