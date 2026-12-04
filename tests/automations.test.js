// Automatic client messages run on the server with no one clicking anything. Run: node --test tests/automations.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const {createApp}=require('../server/server.js'),Store=require('../server/store.js');
let app;
const ymd=(d)=>new Intl.DateTimeFormat('en-CA',{timeZone:process.env.TZ||undefined}).format(d);
test.before(async()=>{app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:10000});await app.bootstrap()});
test.after(()=>app.close());
const load=()=>{const s=Store.loadAll(app.db,'t1');return s};
const msgsOf=(kind,id)=>app.db.prepare("SELECT * FROM outbox WHERE tenant_id='t1' AND idem LIKE ?").all(kind+'|'+id+'%');
test('a booking for tomorrow gets one reminder, once, only with consent; birthday waits for 09:00 and marketing consent',()=>{
  const now=new Date();now.setHours(10,0,0,0);const nowMs=now.getTime();
  const tom=new Date(nowMs+864e5),bd=ymd(now).slice(5);
  let s=load();
  const mk=(id,consent,extra={})=>({id,name:'Auto '+id,phone:'+2782000'+id.slice(-4),email:'',bday:'',joined:'2020-01-01',allergy:null,branch:'rb',src:'Walk-in',w:1,pref:'',consent,ptsAdj:0,...extra});
  const yes={popia:true,whatsapp:true,email:false,sms:false,marketing:true},nomk={...yes,marketing:false},none={popia:false,whatsapp:false,email:false,sms:false,marketing:false};
  s.clients.push(mk('CAUTO1',yes,{bday:bd}),mk('CAUTO2',none),mk('CAUTO3',nomk,{bday:bd}));
  const svc=s.services[0].id,st=s.staff[0].id;
  for(const [i,c] of ['CAUTO1','CAUTO2'].entries())s.appts.push({id:'AUTO'+(i+1),type:'appt',branch:'rb',date:ymd(tom),start:300+i*60,dur:60,staffId:st,lines:[{svcId:svc,name:'x',price:100,dur:60,cat:'cut'}],status:'booked',clientId:c,src:'phone',notes:'',depositPaid:false,depositDue:0,created:nowMs});
  Store.writeKeys(app.db,'t1',s,['clients','appts']);
  const r1=app.jobs.automations(nowMs);assert.ok(r1.length&&r1[0].queued>=1);
  assert.equal(msgsOf('reminder24','AUTO1').length,1,'reminder queued for the consenting client');
  assert.equal(msgsOf('reminder24','AUTO2').length,0,'no consent, no message');
  assert.equal(msgsOf('birthday','CAUTO1').length,1,'birthday greeting sent');
  assert.equal(msgsOf('birthday','CAUTO3').length,0,'birthday needs marketing consent');
  const before=app.db.prepare("SELECT COUNT(*) n FROM outbox WHERE tenant_id='t1'").get().n;
  app.jobs.automations(nowMs+15*60e3);   // the job runs again 15 minutes later: nothing new
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM outbox WHERE tenant_id='t1'").get().n,before,'no duplicates on re-run');
  const m=load().msgs.filter(x=>x.apptId==='AUTO1'&&x.kind==='reminder24');assert.equal(m.length,1);assert.equal(m[0].status,'queued','real status comes from the outbox, not a simulation');
  assert.match(m[0].text,/Auto CAUTO1|Auto/);
  assert.ok(app.db.prepare("SELECT 1 FROM audit WHERE action='Automated messages queued'").get());
});
test('before 09:00 no birthday greetings go out',()=>{
  const now=new Date();now.setHours(7,0,0,0);
  let s=load();s.clients.push({id:'CAUTO9',name:'Early Bird',phone:'+27820009999',email:'',bday:ymd(now).slice(5),joined:'2020-01-01',allergy:null,branch:'rb',src:'Walk-in',w:1,pref:'',consent:{popia:true,whatsapp:true,email:false,sms:false,marketing:true},ptsAdj:0});
  Store.writeKeys(app.db,'t1',s,['clients']);app.jobs.automations(now.getTime());
  assert.equal(msgsOf('birthday','CAUTO9').length,0);
  now.setHours(9,30,0,0);app.jobs.automations(now.getTime());assert.equal(msgsOf('birthday','CAUTO9').length,1);
});
test('a paid visit gets a thank-you and a review request once; a no-show gets a follow-up; anniversary needs the first visit a year ago',()=>{
  const now=new Date();now.setHours(11,0,0,0);const nowMs=now.getTime(),t=ymd(now);
  const yes={popia:true,whatsapp:true,email:false,sms:false,marketing:true};
  let s=load();const svc=s.services[0].id,st=s.staff[0].id;
  const cl=(id,extra)=>({id,name:'Visit '+id,phone:'+2783000'+id.slice(-4),email:'',bday:'',joined:'2019-01-01',allergy:null,branch:'rb',src:'Walk-in',w:1,pref:'',consent:yes,ptsAdj:0,...extra});
  s.clients.push(cl('CVIS1'),cl('CVIS2'),cl('CVIS3'));
  const ap=(id,c,status,h)=>s.appts.push({id,type:'appt',branch:'rb',date:t,start:h*60-300,dur:60,staffId:st,lines:[{svcId:svc,name:'x',price:100,dur:60,cat:'cut'}],status,clientId:c,src:'phone',notes:'',depositPaid:false,depositDue:0,created:nowMs});
  ap('AVIS1','CVIS1','paid',8);ap('AVIS2','CVIS2','no_show',9);
  const lastYear=(Number(t.slice(0,4))-1)+t.slice(4);
  s.invoices.push({no:'INVANN',id:'INVANN',date:lastYear,clientId:'CVIS3',branch:'rb',lines:[],refunds:[],redeem:0,total:100,paid:100,status:'paid'});
  Store.writeKeys(app.db,'t1',s,['clients','appts','invoices']);
  app.jobs.automations(nowMs);
  for(const [k,id] of [['thanks','AVIS1'],['review','AVIS1'],['noshow','AVIS2']])assert.equal(msgsOf(k,id).length,1,k);
  assert.equal(msgsOf('anniv','CVIS3').length,0,'anniversary is off unless the owner switches it on');
  s=load();s.autos.find(a=>a.id==='anniv').on=true;Store.writeKeys(app.db,'t1',s,['autos']);
  app.jobs.automations(nowMs+60e3);assert.equal(msgsOf('anniv','CVIS3').length,1);
  app.jobs.automations(nowMs+120e3);assert.equal(msgsOf('anniv','CVIS3').length,1,'still one');
  assert.equal(msgsOf('thanks','AVIS1').length,1);
});
