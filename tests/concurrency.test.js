// Races and repeats: simultaneous bookings, repeated payment notifications, duplicate invoice numbers. Run: node --test tests/concurrency.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const {createApp}=require('../server/server.js'),PF=require('../server/payfast.js'),B=require('../server/backup.js'),Store=require('../server/store.js');
const mk=async(env={},opts={})=>{for(const k of ['PAYFAST_MERCHANT_ID','PAYFAST_MERCHANT_KEY','PAYFAST_PASSPHRASE'])delete process.env[k];Object.assign(process.env,env);
  const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:100000,bookLimit:100000,publicUrl:'http://localhost',...opts});await app.bootstrap();const base='http://localhost:'+await app.listen();
  const call=async(m,u,b,t,raw)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':raw?'application/x-www-form-urlencoded':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?(raw?b:JSON.stringify(b)):undefined});let j={};try{j=await r.json()}catch{}return {s:r.status,j}};
  const login=async(e)=>(await call('POST','/api/auth/login',{email:e,password:'Salon#2026'})).j.token;return {app,base,call,login}};
const nextOpen=()=>{let d=new Date(Date.now()+864e5*9);while(d.getDay()===0)d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)};
const book=(call,o)=>call('POST','/api/public/ubuhle/book',{branch:'rb',svcIds:['sv_cutl'],staffId:'any',name:'Race Client',email:'r@example.com',consent:true,...o});
const slots=async(call,date,staff='any')=>(await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=${staff}&date=${date}`)).j.slots||[];
const overlaps=(appts)=>{const by={};for(const a of appts)if(a.status!=='cancelled'&&a.status!=='no_show'&&a.staffId&&a.staffId!=='any')(by[a.staffId+'|'+a.date]??=[]).push(a);
  const bad=[];for(const l of Object.values(by))for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++)if(l[i].start<l[j].start+l[j].dur&&l[j].start<l[i].start+l[i].dur)bad.push([l[i].id,l[j].id]);return bad};

test('20 clients try to book the same slot with the same stylist at once: exactly one gets it',async()=>{
  const {app,call,login}=await mk();try{
    const date=nextOpen(),sl=(await slots(call,date))[0];assert.ok(sl);
    // find which stylists can take it, then target one of them
    const probe=await book(call,{date,start:sl.t,phone:'082 555 7000'});assert.equal(probe.s,200);
    const t=await login('naomi@ubuhle.example');const st0=(await call('GET','/api/state',null,t)).j.state;const staffId=st0.appts.find(a=>a.id===probe.j.ref).staffId;
    const res=await Promise.all(Array.from({length:20},(_,i)=>book(call,{date,start:sl.t,staffId,phone:'082 555 71'+String(i).padStart(2,'0'),name:'Racer '+i})));
    assert.equal(res.filter(r=>r.s===200).length,0,'the probe already holds the slot, so nobody else may get it: '+res.map(r=>r.s).join(','));
    assert.ok(res.every(r=>r.s===409),'all refused with a clear conflict');
    // fresh slot, same staff, 20 at once: exactly one wins
    const sl2=(await slots(call,date,staffId)).find(x=>x.t>=sl.t+240);assert.ok(sl2);
    const res2=await Promise.all(Array.from({length:20},(_,i)=>book(call,{date,start:sl2.t,staffId,phone:'082 555 72'+String(i).padStart(2,'0'),name:'Racer '+i})));
    assert.equal(res2.filter(r=>r.s===200).length,1,res2.map(r=>r.s).join(','));assert.equal(res2.filter(r=>r.s===409).length,19);
    const st=(await call('GET','/api/state',null,t)).j.state;assert.deepEqual(overlaps(st.appts),[],'no stylist is double-booked');
    assert.equal(new Set(st.appts.map(a=>a.id)).size,st.appts.length,'booking references are unique');
  }finally{await app.close()}});

test('"no preference" bookings in parallel never double-book any stylist, and never exceed the people available',async()=>{
  const {app,call,login}=await mk();try{
    const date=nextOpen(),sl=(await slots(call,date))[0];
    const res=await Promise.all(Array.from({length:25},(_,i)=>book(call,{date,start:sl.t,phone:'082 555 73'+String(i).padStart(2,'0'),name:'Any '+i})));
    const ok=res.filter(r=>r.s===200);assert.ok(ok.length>=1&&ok.length<25,'some succeed, the rest are refused: '+res.map(r=>r.s).join(','));assert.ok(res.every(r=>r.s===200||r.s===409));
    const t=await login('naomi@ubuhle.example'),st=(await call('GET','/api/state',null,t)).j.state;
    assert.deepEqual(overlaps(st.appts),[]);const mine=st.appts.filter(a=>a.date===date&&a.start===sl.t&&a.src==='online');assert.equal(mine.length,ok.length);
    assert.equal(new Set(mine.map(a=>a.staffId)).size,mine.length,'each online booking got a different stylist');
    assert.deepEqual(B.checkState(Store.loadAll(app.db,'t1')),[]);
  }finally{await app.close()}});

test('two receptionists save clashing appointments at the same moment: one is saved, one is refused',async()=>{
  const {app,call,login}=await mk();try{
    const r1=await login('nomsa@ubuhle.example'),o=await login('naomi@ubuhle.example');
    const st=(await call('GET','/api/state',null,o)).j.state,date=nextOpen(),free=(await slots(call,date,'st1'))[0];assert.ok(free,'st1 has a free slot');
    const mkA=(id)=>({id,type:'appt',branch:'rb',date,start:free.t,staffId:'st1',clientId:st.clients[0].id,lines:[{svcId:'sv_cutl'}],status:'booked',src:'phone',notes:'',depositDue:0,depositPaid:false,created:Date.now(),dur:60});
    const res=await Promise.all([call('PUT','/api/state',{patches:{appts:{up:[mkA('ARACE1')],del:[]}}},r1),call('PUT','/api/state',{patches:{appts:{up:[mkA('ARACE2')],del:[]}}},o)]);
    assert.equal(res.filter(r=>r.s===200).length,1,JSON.stringify(res.map(r=>[r.s,r.j.error||r.j.code])));
    const after=(await call('GET','/api/state',null,o)).j.state;assert.equal(after.appts.filter(a=>a.id.startsWith('ARACE')).length,1);assert.deepEqual(overlaps(after.appts),[]);
  }finally{await app.close()}});

test('invoice numbers: 40 parallel allocations are all unique; a duplicate invoice number is refused',async()=>{
  const {app,call,login}=await mk();try{
    const o=await login('naomi@ubuhle.example');
    const ns=(await Promise.all(Array.from({length:40},()=>call('POST','/api/seq',{key:'INV'},o)))).map(r=>r.j.n);assert.equal(new Set(ns).size,40,'no number handed out twice');
    const st=(await call('GET','/api/state',null,o)).j.state,inv=structuredClone(st.invoices[0]);
    const clone={...inv,id:'INV-DUP',no:inv.no};                         // same number, new id: a double-clicked checkout
    const r=await call('PUT','/api/state',{patches:{invoices:{up:[clone],del:[]}}},o);assert.ok(r.s>=400,'duplicate refused: '+r.s);
    assert.equal((await call('GET','/api/state',null,o)).j.state.invoices.filter(i=>i.no===inv.no).length,1);
  }finally{await app.close()}});

test('the same PayFast payment notification delivered 8 times at once posts the deposit exactly once',async()=>{
  const {app,call,login}=await mk({PAYFAST_MERCHANT_ID:'10000100',PAYFAST_MERCHANT_KEY:'46f0cd694581a',PAYFAST_PASSPHRASE:'test pass'},{payfastSkipValidate:true});
  try{const o=await login('naomi@ubuhle.example');
    const cfg=(await call('GET','/api/public/ubuhle/config')).j,svc=cfg.services.find(s=>s.prices.rb>=cfg.depositMin),date=nextOpen();
    const sl=(await call('GET',`/api/public/ubuhle/slots?branch=rb&svc=${svc.id}&staff=any&date=${date}`)).j.slots[0];
    const r=await book(call,{date,start:sl.t,svcIds:[svc.id],phone:'082 555 7400'});assert.equal(r.s,200,JSON.stringify(r.j));const id=r.j.payUrl.slice(5);
    const itn=()=>{const pairs=[['m_payment_id',id],['pf_payment_id','1089251'],['payment_status','COMPLETE'],['item_name','Deposit'],['amount_gross',r.j.deposit.toFixed(2)],['amount_fee','2.00'],['amount_net','98.00'],['custom_str1','t1'],['merchant_id','10000100']];pairs.push(['signature',PF.sign(pairs,'test pass')]);return pairs.map(([k,v])=>k+'='+PF.enc(v)).join('&')};
    const res=await Promise.all(Array.from({length:8},()=>call('POST','/api/payfast/itn',itn(),null,true)));assert.ok(res.every(x=>x.s===200),res.map(x=>x.s).join(','));
    const st=(await call('GET','/api/state',null,o)).j.state;assert.equal(st.journals.filter(j=>j.src==='deposit'&&j.ref===r.j.ref).length,1,'one deposit journal');
    const dep=st.journals.find(j=>j.src==='deposit'&&j.ref===r.j.ref);assert.equal(dep.lines.reduce((t,l)=>t+l.dr,0),r.j.deposit);assert.deepEqual(B.checkState(st),[]);
    // a late FAILED/CANCELLED notice after payment must not undo it
    const late=(()=>{const pairs=[['m_payment_id',id],['pf_payment_id','1089251'],['payment_status','CANCELLED'],['item_name','Deposit'],['amount_gross',r.j.deposit.toFixed(2)],['amount_fee','2.00'],['amount_net','98.00'],['custom_str1','t1'],['merchant_id','10000100']];pairs.push(['signature',PF.sign(pairs,'test pass')]);return pairs.map(([k,v])=>k+'='+PF.enc(v)).join('&')})();
    await call('POST','/api/payfast/itn',late,null,true);const st2=(await call('GET','/api/state',null,o)).j.state;assert.equal(st2.appts.find(a=>a.id===r.j.ref).depositPaid,true,'paid stays paid');
  }finally{await app.close()}});
