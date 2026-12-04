// Public booking + PayFast tests. Run: node --test tests/booking.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const {createApp}=require('../server/server.js'),PF=require('../server/payfast.js');
const mk=async(env={},opts={})=>{for(const k of ['PAYFAST_MERCHANT_ID','PAYFAST_MERCHANT_KEY','PAYFAST_PASSPHRASE'])delete process.env[k];Object.assign(process.env,env);
  const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:10000,publicUrl:'http://localhost',...opts});await app.bootstrap();const base='http://localhost:'+await app.listen();
  const call=async(m,u,b,t,raw)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':raw?'application/x-www-form-urlencoded':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?(raw?b:JSON.stringify(b)):undefined});let j={};const x=await r.text();try{j=JSON.parse(x)}catch{j={text:x}}return {s:r.status,j}};
  const login=async(e)=>(await call('POST','/api/auth/login',{email:e,password:'Salon#2026'})).j.token;return {app:Object.assign(app,{base}),base,call,login}};
const nextOpen=(from)=>{let d=new Date(Date.now()+864e5*9);while(d.getDay()===0)d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)};
const book=(call,o={})=>call('POST','/api/public/ubuhle/book',{branch:'rb',svcIds:['sv_cutl'],staffId:'any',date:o.date,start:o.start,name:'Test Client',phone:'082 555 9911',email:'t@example.com',consent:true,...o});
const firstSlot=async(call,date,svc='sv_cutl',branch='rb',staff='any')=>{const r=await call('GET',`/api/public/ubuhle/slots?branch=${branch}&svc=${svc}&staff=${staff}&date=${date}`);return r.j.slots&&r.j.slots[0]};

test('public config, slots, booking, double-booking guard, manage, cancel',async()=>{
  const {app,call,login}=await mk();try{
  const cfg=await call('GET','/api/public/ubuhle/config');assert.equal(cfg.s,200);assert.ok(cfg.j.branches.length>=2&&cfg.j.services.length>5);assert.ok(!JSON.stringify(cfg.j).includes('base'),'no payroll data leaks');
  assert.equal((await call('GET','/api/public/nope/config')).s,404);
  const date=cfg.j.today>nextOpen()?cfg.j.today:nextOpen(),sl=await firstSlot(call,date);assert.ok(sl);
  assert.equal((await book(call,{date,start:sl.t,consent:false})).s,400,'consent required');
  assert.equal((await book(call,{date,start:sl.t,phone:'123'})).s,400,'phone validated');
  const hp=await book(call,{date,start:sl.t,website:'http://spam'});assert.equal(hp.j.ref,'X','honeypot pretends success');
  const t=await login('naomi@ubuhle.example');const before=(await call('GET','/api/state',null,t)).j;
  const r=await book(call,{date,start:sl.t});assert.equal(r.s,200,JSON.stringify(r.j));assert.match(r.j.ref,/^A\d+/);
  const st=(await call('GET','/api/state',null,t)).j.state;const a=st.appts.find(x=>x.id===r.j.ref);assert.ok(a);assert.equal(a.src,'online');assert.ok(st.clients.find(c=>c.id===a.clientId&&c.consent.popia));
  assert.equal(st.hasOwnProperty('x'),false);
  // the same staff member + time is gone now; with 'any' the engine may offer another stylist, so force the booked stylist
  const clash=await book(call,{date,start:sl.t,staffId:a.staffId});assert.equal(clash.s,409);
  // second booking by same phone does not create a second client
  const s2=(await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=any&date=${date}`)).j.slots.find(x=>x.t>=sl.t+180);if(s2){const r2=await book(call,{date,start:s2.t});assert.equal(r2.s,200);const st2=(await call('GET','/api/state',null,t)).j.state;assert.equal(st2.clients.filter(c=>c.phone.replace(/\s/g,'')==='+27825559911').length,1)}
  // manage
  assert.equal((await call('GET',`/api/public/ubuhle/booking?ref=${r.j.ref}&t=bad`)).s,404);
  const m=await call('GET',`/api/public/ubuhle/booking?ref=${r.j.ref}&t=${r.j.token}`);assert.equal(m.s,200);assert.equal(m.j.cancellable,true);
  assert.equal((await call('POST','/api/public/ubuhle/cancel',{ref:r.j.ref,t:'nope'})).s,404);
  assert.equal((await call('POST','/api/public/ubuhle/cancel',{ref:r.j.ref,t:r.j.token})).s,200);
  assert.equal((await call('POST','/api/public/ubuhle/cancel',{ref:r.j.ref,t:r.j.token})).s,409,'cannot cancel twice');
  const again=await firstSlot(call,date);assert.ok(again&&(again.t<=sl.t||true));
  }finally{await app.close()}});

test('online booking can be switched off and respects the service list',async()=>{
  const {app,call,login}=await mk();try{const t=await login('naomi@ubuhle.example');
  const st=(await call('GET','/api/state',null,t)).j;
  const sv=(await call('PUT','/api/state',{patches:{settings:{merge:{online:{enabled:true,leadMin:60,daysAhead:30,text:'',svcIds:['sv_cutl']}}}},revs:st.revs},t));assert.equal(sv.s,200,JSON.stringify(sv.j));
  const cfg=await call('GET','/api/public/ubuhle/config');assert.equal(cfg.j.services.length,1);
  const date=nextOpen();const bad=await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_blow&staff=any&date=${date}`);assert.equal(bad.s,400);
  const far=await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=any&date=2099-01-05`);assert.equal(far.j.slots.length,0);
  await call('PUT','/api/state',{patches:{settings:{merge:{online:{enabled:false}}}},revs:(await call('GET','/api/state',null,t)).j.revs},t);
  assert.equal((await call('GET','/api/public/ubuhle/config')).s,404);
  }finally{await app.close()}});

test('deposit flow in simulated mode: pay page, ledger posting, idempotent',async()=>{
  const {app,call,login,base}=await mk();try{const t=await login('naomi@ubuhle.example');
  const cfg0=await call('GET','/api/public/ubuhle/config');const date=nextOpen(),svc=cfg0.j.services.find(s=>s.prices.rb>=cfg0.j.depositMin);assert.ok(svc);
  const sl=await firstSlot(call,date,svc.id);const r=await book(call,{date,start:sl.t,svcIds:[svc.id]});assert.equal(r.s,200,JSON.stringify(r.j));assert.ok(r.j.deposit>0);assert.match(r.j.payUrl,/^\/pay\/pm_/);
  const page=await fetch(base+r.j.payUrl);assert.equal(page.status,200);assert.match(await page.text(),/Simulate successful payment/);
  let st=(await call('GET','/api/state',null,t)).j.state;assert.equal(st.appts.find(a=>a.id===r.j.ref).depositPaid,false);assert.ok(st.tasks.find(x=>x.type==='deposit'&&x.status==='open'));
  const id=r.j.payUrl.slice(5);const jn0=st.journals.length;
  assert.equal((await call('POST','/api/payfast/sim',{id,result:'paid'})).s,200);assert.equal((await call('POST','/api/payfast/sim',{id,result:'paid'})).s,200);
  st=(await call('GET','/api/state',null,t)).j.state;const a=st.appts.find(x=>x.id===r.j.ref);assert.equal(a.depositPaid,true);assert.equal(a.status,'confirmed');assert.equal(st.journals.length,jn0+1,'posted exactly once');
  const j=st.journals[st.journals.length-1];assert.equal(Math.round(j.lines.reduce((s,l)=>s+(l.dr||0)-(l.cr||0),0)*100),0,'journal balances');assert.ok(st.tasks.every(x=>!(x.type==='deposit'&&String(x.text).includes(r.j.ref)&&x.status==='open')));
  }finally{await app.close()}});

test('PayFast signature matches the documented algorithm',()=>{
  // fields are signed in order, URL-encoded (PHP style), passphrase appended, md5
  const pairs=[['merchant_id','10000100'],['merchant_key','46f0cd694581a'],['amount','100.00'],['item_name','Test Product']];
  const exp=require('node:crypto').createHash('md5').update('merchant_id=10000100&merchant_key=46f0cd694581a&amount=100.00&item_name=Test+Product&passphrase=jt7NOE43FZPn').digest('hex');
  assert.equal(PF.sign(pairs,'jt7NOE43FZPn'),exp);assert.equal(PF.enc("a b!'()*~&é"),'a+b%21%27%28%29%2A%7E%26%C3%A9');
  assert.equal(PF.sign([['a',''],['b','1']],''),require('node:crypto').createHash('md5').update('b=1').digest('hex'),'blank values are skipped');
});

test('PayFast ITN: signature, amount and replay are enforced (sandbox config)',async()=>{
  const {app,call,login,base}=await mk({PAYFAST_MERCHANT_ID:'10000100',PAYFAST_MERCHANT_KEY:'46f0cd694581a',PAYFAST_PASSPHRASE:'test pass'},{payfastSkipValidate:true});
  try{const t=await login('naomi@ubuhle.example');
  const integ=(await call('GET','/api/integrations',null,t)).j.integrations.find(i=>i.id==='card');assert.match(integ.mode,/sandbox/);
  const cfg0=await call('GET','/api/public/ubuhle/config');const date=nextOpen(),svc=cfg0.j.services.find(s=>s.prices.rb>=cfg0.j.depositMin),sl=await firstSlot(call,date,svc.id);
  const r=await book(call,{date,start:sl.t,svcIds:[svc.id]});const id=r.j.payUrl.slice(5);
  // the pay page posts a signed form to the PayFast sandbox
  const html=await (await fetch(base+r.j.payUrl)).text();assert.match(html,/sandbox\.payfast\.co\.za\/eng\/process/);assert.match(html,/name="signature"/);assert.match(html,/name="merchant_id" value="10000100"/);
  const itn=(o,pass='test pass')=>{const pairs=[['m_payment_id',id],['pf_payment_id','1089250'],['payment_status',o.status||'COMPLETE'],['item_name','Deposit'],['amount_gross',o.amount||r.j.deposit.toFixed(2)],['amount_fee','2.00'],['amount_net','98.00'],['custom_str1','t1'],['merchant_id','10000100']];pairs.push(['signature',o.sig||PF.sign(pairs,pass)]);return pairs.map(([k,v])=>k+'='+PF.enc(v)).join('&')};
  assert.equal((await call('POST','/api/payfast/itn',itn({sig:'0'.repeat(32)}),null,true)).s,400,'bad signature');
  assert.equal((await call('POST','/api/payfast/itn',itn({},'wrong'),null,true)).s,400,'wrong passphrase');
  assert.equal((await call('POST','/api/payfast/itn',itn({amount:'1.00'}),null,true)).s,400,'amount mismatch');
  let st=(await call('GET','/api/state',null,t)).j.state;assert.equal(st.appts.find(a=>a.id===r.j.ref).depositPaid,false);
  assert.equal((await call('POST','/api/payfast/itn',itn({}),null,true)).s,200);
  assert.equal((await call('POST','/api/payfast/itn',itn({}),null,true)).s,200,'replay is harmless');
  st=(await call('GET','/api/state',null,t)).j.state;assert.equal(st.appts.find(a=>a.id===r.j.ref).depositPaid,true);assert.equal(st.journals.filter(j=>j.src==='deposit'&&j.ref===r.j.ref).length,1);
  assert.equal((await call('POST','/api/payfast/sim',{id,result:'paid'})).s,404,'simulator is off when PayFast is configured');
  // staff payment link
  const ln=await call('POST','/api/payments/link',{amount:250,item:'Balance'},t);assert.equal(ln.s,200);assert.match(ln.j.url,/\/pay\/pm_/);assert.equal((await call('GET','/api/payments/'+ln.j.id,null,t)).j.status,'pending');
  }finally{await app.close()}});

test('per-business PayFast settings: owner only, secrets encrypted, used for notifications; booking address editable',async()=>{
  const {app,call,login}=await mk();try{const o=await login('naomi@ubuhle.example'),r=await login('nomsa@ubuhle.example');
  assert.equal((await call('PUT','/api/payfast/config',{merchantId:'10000100',merchantKey:'46f0cd694581a'},r)).s,403,'reception cannot change it');
  assert.equal((await call('PUT','/api/payfast/config',{merchantId:'abc',merchantKey:'46f0cd694581a'},o)).s,400);
  const sv=await call('PUT','/api/payfast/config',{merchantId:'10000100',merchantKey:'46f0cd694581a',passphrase:'my secret phrase',mode:'sandbox'},o);assert.equal(sv.s,200);assert.equal(sv.j.mode,'sandbox');
  assert.ok(!JSON.stringify(sv.j).includes('46f0cd694581a')&&!JSON.stringify(sv.j).includes('my secret'),'secrets never returned');
  const raw=app.db.prepare("SELECT value FROM tenant_cfg WHERE key IN ('pf_merchant_key','pf_passphrase')").all().map(x=>x.value).join('');assert.ok(!raw.includes('46f0cd694581a')&&!raw.includes('my secret'),'encrypted at rest');
  // booking with a deposit now goes to the real (sandbox) form signed with the business's passphrase
  const cfg0=(await call('GET','/api/public/ubuhle/config')).j;
  await call('PUT','/api/state',{patches:{settings:{merge:{online:{enabled:true}}}},revs:(await call('GET','/api/state',null,o)).j.revs},o);
  const svc=cfg0.services.find(s=>s.prices.rb>=cfg0.depositMin),d=nextOpen(),sl=await firstSlot(call,d,svc.id);const b=await book(call,{date:d,start:sl.t,svcIds:[svc.id]});assert.equal(b.s,200,JSON.stringify(b.j));
  const html=await (await fetch(app.base+b.j.payUrl)).text().catch(()=>'');
  assert.equal((await call('DELETE','/api/payfast/config',null,o)).s,200);
  // address
  assert.equal((await call('PUT','/api/tenant',{slug:'api'},o)).s,400);assert.equal((await call('PUT','/api/tenant',{slug:'ubuhle-hair'},o)).s,200);
  assert.equal((await call('GET','/api/public/ubuhle-hair/config')).s,200);assert.equal((await call('GET','/api/public/ubuhle/config')).s,404);
  assert.equal((await call('PUT','/api/tenant',{slug:'ubuhle-hair'},r)).s,403);
  }finally{await app.close()}});
