// Load test against a real running server (in-memory demo DB). Run: node tools/load-test.js   (needs: npm i autocannon in a scratch folder, AC=path)
const {createApp}=require('../server/server.js');
const ac=require(process.env.AC||'autocannon');
const run=(o)=>new Promise((res,rej)=>ac({duration:8,connections:50,...o},(e,r)=>e?rej(e):res(r)));
(async()=>{
  const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:1e9,bookLimit:1e9});await app.bootstrap();const port=await app.listen(),base='http://localhost:'+port;
  const tok=(await (await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'naomi@ubuhle.example',password:'Salon#2026'})})).json()).token;
  const d=new Date(Date.now()+864e5*9);while(d.getDay()===0)d.setDate(d.getDate()+1);const date=d.toISOString().slice(0,10);
  const rows=[];const go=async(name,o)=>{const r=await run(o);rows.push({name,conns:o.connections||50,rps:Math.round(r.requests.average),p50:r.latency.p50,p97_5:r.latency.p97_5,p99:r.latency.p99,max:r.latency.max,non2xx:r.non2xx,codes:Object.fromEntries(Object.entries(r.statusCodeStats||{}).map(([k,v])=>[k,v.count])),errors:r.errors,timeouts:r.timeouts});};
  await go('GET /healthz',{url:base+'/healthz'});
  await go('GET / (app shell)',{url:base+'/'});
  await go('GET public booking config',{url:base+'/api/public/ubuhle/config'});
  await go('GET public slots (availability engine)',{url:`${base}/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=any&date=${date}`});
  await go('GET /api/state (owner, full business state)',{url:base+'/api/state',headers:{authorization:'Bearer '+tok},connections:20});
  let i=0;await go('POST public booking (creates bookings)',{url:base+'/api/public/ubuhle/book',method:'POST',headers:{'content-type':'application/json'},connections:20,duration:8,
    requests:[{setupRequest:(req)=>{i++;const dd=new Date(Date.now()+864e5*(10+(i%40)));if(dd.getDay()===0)dd.setDate(dd.getDate()+1);req.body=JSON.stringify({branch:'rb',svcIds:['sv_cutl'],staffId:'any',name:'Load '+i,email:'l@example.com',phone:'082 6'+String(100000+i).slice(-6),consent:true,date:dd.toISOString().slice(0,10),start:480+(i%20)*30});return req}}]});
  const q=(s)=>app.db.prepare(s).get();
  const st=require('../server/store.js').loadAll(app.db,'t1');
  const INV=require('../server/invariants.js');
  const Backup=require('../server/backup.js');const chk=Backup.checkState?Backup.checkState(st):null;
  console.log(JSON.stringify({rows,afterLoad:{appts:st.appts.length,onlineBookings:st.appts.filter(a=>a.src==='online').length,ledgerCheck:chk&&(chk.ok??chk),integrity:app.db.dialect==='sqlite'?q('PRAGMA integrity_check'):'n/a (PostgreSQL)'},node:process.version},null,1));
  await app.close();
})().catch(e=>{console.error(e);process.exit(1)});
