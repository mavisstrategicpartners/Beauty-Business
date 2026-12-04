// Two-way text replies (1 = confirm, 2 = reschedule, NO = cancel). Run: node --test tests/twoway.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const {createApp}=require('../server/server.js'),TW=require('../server/twoway.js');
let app,base;
const call=async(m,u,b,t,h)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{}),...(h||{})},body:b==null?undefined:JSON.stringify(b)});let j={};try{j=await r.json()}catch{}return {s:r.status,j}};
const login=async(e)=>(await call('POST','/api/auth/login',{email:e,password:'Salon#2026'})).j.token;
const KEY={'x-webhook-key':'dev-webhook-key'};
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg'}).format(new Date());
test.before(async()=>{app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:10000});await app.bootstrap();base='http://localhost:'+await app.listen()});
test.after(()=>app.close());
test('keywords',()=>{assert.equal(TW.kindOf('1'),'confirm');assert.equal(TW.kindOf(' yes please'),'confirm');assert.equal(TW.kindOf('2'),'change');assert.equal(TW.kindOf('No.'),'cancel');assert.equal(TW.kindOf('hello'),null)});
test('replies confirm, flag a change, and cancel only when no deposit is held; strangers and bad keys get nothing',async()=>{
  const own=await login('naomi@ubuhle.example'),st=()=>call('GET','/api/state',null,own).then(r=>r.j.state);
  let S=await st();
  const pick=(f)=>{const a=S.appts.find(x=>x.date>=today&&['booked','confirmed'].includes(x.status)&&f(x)&&S.appts.filter(y=>y.clientId===x.clientId&&y.date>=today&&['booked','confirmed'].includes(y.status)).sort((p,q)=>(p.date+p.start).localeCompare(q.date+q.start))[0]===x);return a};
  const a1=pick(x=>x.status==='booked'&&!x.depositPaid),cl=(a)=>S.clients.find(c=>c.id===a.clientId);
  assert.ok(a1,'demo data has an upcoming booking');
  assert.equal((await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:cl(a1).phone,text:'1'})).s,401);
  assert.equal((await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:'+27829990000',text:'1'},null,KEY)).j.matched,false);
  let r=await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:cl(a1).phone,text:'1',id:'m1'},null,KEY);assert.equal(r.j.action,'confirmed');
  S=await st();assert.equal(S.appts.find(x=>x.id===a1.id).status,'confirmed');
  r=await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:cl(a1).phone,text:'1',id:'m1'},null,KEY); // provider retry of the same message: one reply only
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM outbox WHERE idem='reply:m1'").get().n,1);
  r=await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:cl(a1).phone,text:'2'},null,KEY);assert.equal(r.j.action,'change_requested');
  S=await st();assert.equal(S.appts.find(x=>x.id===a1.id).clientReply.kind,'change');assert.equal(S.appts.find(x=>x.id===a1.id).status,'confirmed');
  r=await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:cl(a1).phone,text:'NO'},null,KEY);assert.equal(r.j.action,'cancelled');
  S=await st();assert.equal(S.appts.find(x=>x.id===a1.id).status,'cancelled');
  const a2=pick(x=>x.depositPaid);
  if(a2){r=await call('POST','/api/webhooks/inbound',{slug:'ubuhle',from:cl(a2).phone,text:'NO'},null,KEY);assert.equal(r.j.action,'cancel_requested');S=await st();assert.equal(S.appts.find(x=>x.id===a2.id).status,a2.status)}
  const aud=(await call('GET','/api/audit',null,own)).j;assert.ok(aud.rows.some(x=>x.action==='Client text reply'));
});
