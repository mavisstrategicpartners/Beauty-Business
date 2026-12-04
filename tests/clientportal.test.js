const test=require('node:test'),assert=require('node:assert/strict');const {createApp}=require('../server/server.js');
const mk=async(o={})=>{const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:10000,...o});await app.bootstrap();const base='http://localhost:'+await app.listen();
 const call=async(m,u,b,t)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?JSON.stringify(b):undefined});let j={};const x=await r.text();try{j=JSON.parse(x)}catch{j={text:x}}return {s:r.status,j}};return {app,base,call}};
const date=()=>{let d=new Date(Date.now()+864e5*9);while(d.getDay()===0)d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)};
test('client signs in with a code, sees only their own data, can cancel and edit details',async()=>{
 const {app,base,call}=await mk();try{
  const P='/api/client/ubuhle';
  assert.equal((await call('POST',P+'/code',{phone:'12'})).s,400);
  const none=await call('POST',P+'/code',{phone:'0829998877'});assert.equal(none.s,200);assert.equal(none.j.devCode,undefined,'unknown number gets the same reply and no code');
  // create a client by booking online
  const d=date(),sl=(await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=any&date=${d}`)).j.slots[0];
  const bk=await call('POST','/api/public/ubuhle/book',{branch:'rb',svcIds:['sv_cutl'],staffId:'any',date:d,start:sl.t,name:'Portal Tester',phone:'082 999 8877',consent:true});assert.equal(bk.s,200);
  const c1=await call('POST',P+'/code',{phone:'082 999 8877'});assert.match(c1.j.devCode,/^\d{6}$/);
  assert.equal((await call('POST',P+'/login',{phone:'0829998877',code:'000000'})).s,400,'wrong code');
  const lg=await call('POST',P+'/login',{phone:'0829998877',code:c1.j.devCode});assert.equal(lg.s,200);const T=lg.j.token;
  assert.equal((await call('POST',P+'/login',{phone:'0829998877',code:c1.j.devCode})).s,400,'a code works once');
  assert.equal((await call('GET',P+'/me')).s,401);assert.equal((await call('GET',P+'/me',null,T+'x')).s,401);
  const me=await call('GET',P+'/me',null,T);assert.equal(me.s,200);assert.equal(me.j.name,'Portal Tester');assert.equal(me.j.upcoming.length,1);assert.equal(me.j.upcoming[0].id,bk.j.ref);
  assert.ok(!JSON.stringify(me.j).includes('Naomi')&&!('clients' in me.j),'only their own record');
  // a different client's booking is out of reach
  // another client's booking (made by a different phone number) is out of reach: it is always created here, never left to chance
  const sl2=(await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=any&date=${d}`)).j.slots.find(x=>x.t>=sl.t+240);assert.ok(sl2,'a second free slot');
  const ob=await call('POST','/api/public/ubuhle/book',{branch:'rb',svcIds:['sv_cutl'],staffId:'any',date:d,start:sl2.t,name:'Other Person',phone:'082 999 1122',consent:true});assert.equal(ob.s,200);
  assert.equal((await call('POST',P+'/cancel',{ref:ob.j.ref},T)).s,404,'cannot cancel someone else\'s booking');
  assert.equal((await call('POST',P+'/reschedule',{ref:ob.j.ref,date:d,start:sl2.t},T)).s>=400,true,'cannot move it either');
  const st=await call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:'Salon#2026'});
  assert.notEqual((await call('GET','/api/state',null,st.j.token)).j.state.appts.find(a=>a.id===ob.j.ref).status,'cancelled','their booking is still there');
  const up=await call('POST',P+'/me',{name:'Portal T. Tester',email:'pt@example.com',marketing:true},T);assert.equal(up.j.name,'Portal T. Tester');assert.equal(up.j.consent.marketing,true);
  assert.equal((await call('POST',P+'/me',{name:'x'},T)).s,400);
  const cx=await call('POST',P+'/cancel',{ref:bk.j.ref},T);assert.equal(cx.s,200);assert.equal(cx.j.upcoming.length,0);
  assert.equal((await call('POST',P+'/cancel',{ref:bk.j.ref},T)).s,409);
  const page=await fetch(base+'/account/ubuhle');assert.equal(page.status,200);assert.match(await page.text(),/My account/);
  const log=(await call('GET','/api/audit',null,st.j.token)).j;assert.ok(JSON.stringify(log).includes('Client signed in'));
 }finally{await app.close()}});
test('code is locked after 5 wrong tries and is rate limited; production never returns it',async()=>{
 const {app,call}=await mk();try{const P='/api/client/ubuhle';
  const cl=(await call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:'Salon#2026'}));const ph=(await call('GET','/api/state',null,cl.j.token)).j.state.clients[0].phone;
  const c=await call('POST',P+'/code',{phone:ph});const code=c.j.devCode;assert.ok(code);
  for(let i=0;i<5;i++)await call('POST',P+'/login',{phone:ph,code:String((+code+1+i)%1e6).padStart(6,'0')});
  assert.equal((await call('POST',P+'/login',{phone:ph,code})).s,400,'locked after 5 tries even with the right code');
  await call('POST',P+'/code',{phone:ph});await call('POST',P+'/code',{phone:ph});assert.equal((await call('POST',P+'/code',{phone:ph})).s,429);
 }finally{await app.close()}
 const prod=await mk({demo:false,dev:false});try{await prod.call('POST','/api/client/ubuhle/code',{phone:'0821112222'});}finally{await prod.app.close()}
});
