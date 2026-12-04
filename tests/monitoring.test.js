// Monitoring and alerts. Run: node --test tests/monitoring.test.js
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createApp}=require('../server/server.js'),Mon=require('../server/monitor.js'),PF=require('../server/payfast.js');
const boot=async(o={})=>{const app=createApp({port:0,dbFile:':memory:',demo:true,rate:100000,...o});await app.bootstrap();const base='http://localhost:'+await app.listen();
  const call=async(m,u,b,t,raw)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':raw?'application/x-www-form-urlencoded':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?(raw?b:JSON.stringify(b)):undefined});let j={};try{j=await r.json()}catch{}return {s:r.status,j}};
  const login=async(e)=>(await call('POST','/api/auth/login',{email:e,password:'Salon#2026'})).j.token;return {app,base,call,login}};
const H=3600e3;
const collect=()=>{const sent=[];const f=async(text,a)=>{sent.push({text,...a})};f.sent=sent;return f};

test('health check is public, cheap and reveals nothing sensitive',async()=>{
  const x=await boot();try{const r=await x.call('GET','/healthz');assert.equal(r.s,200);assert.equal(r.j.ok,true);assert.deepEqual(Object.keys(r.j).sort(),['ok','uptime']);
  }finally{await x.app.close()}});

test('alerts fire once, remind every 6 hours, and announce when resolved',async()=>{
  const x=await boot();try{const db=x.app.db,send=collect(),T=Date.now();
    assert.equal((await Mon.tick(db,x.app.cfg,send,T)).open,0,'a healthy system has no alerts');
    // a dead message, three failed payments, a stuck payment
    db.prepare("INSERT INTO outbox(id,tenant_id,channel,to_addr,body,idem,status,attempts,next_at,err,created,updated) VALUES('m1','t1','whatsapp','0825550000','hi','i1','dead',5,0,'bad',?,?)").run(T-H,T-H);
    for(let i=0;i<3;i++)db.prepare("INSERT INTO payments(id,tenant_id,kind,target,amount,descr,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?)").run('pm_f'+i,'t1','pos','',100,'{}','failed',T-H,T-H);
    db.prepare("INSERT INTO payments(id,tenant_id,kind,target,amount,descr,status,created,updated) VALUES('pm_p','t1','deposit','',100,'{}','pending',?,?)").run(T-3*H,T-3*H);
    let r=await Mon.tick(db,x.app.cfg,send,T);assert.equal(r.open,3);assert.equal(send.sent.length,3);assert.ok(send.sent.every(s=>s.kind==='NEW'));
    assert.ok(send.sent.some(s=>/could not be delivered/.test(s.text))&&send.sent.some(s=>/failed or were cancelled/.test(s.text))&&send.sent.some(s=>/pending for over 2 hours/.test(s.text)));
    await Mon.tick(db,x.app.cfg,send,T+10*60e3);assert.equal(send.sent.length,3,'no repeat within 6 hours');
    await Mon.tick(db,x.app.cfg,send,T+7*H);assert.equal(send.sent.filter(s=>s.kind==='STILL').length,3,'reminders after 6 hours');
    db.prepare("DELETE FROM payments WHERE id LIKE 'pm_%'").run();db.prepare("UPDATE outbox SET status='sent' WHERE id='m1'").run();
    await Mon.tick(db,x.app.cfg,send,T+7*H+60e3);assert.equal(send.sent.filter(s=>s.kind==='RESOLVED').length,3,'all resolved');assert.equal(Mon.open(db).filter(a=>!/^backup:/.test(a.key)).length,0);   // (a PostgreSQL server also expects backup files)
    // the same problem coming back opens a fresh alert
    db.prepare("UPDATE outbox SET status='dead',updated=? WHERE id='m1'").run(T+7*H);await Mon.tick(db,x.app.cfg,send,T+7*H+120e3);assert.equal(send.sent.filter(s=>s.kind==='NEW'&&!/backup/i.test(s.text)).length,4);
  }finally{await x.app.close()}});

test('real events raise alerts: rejected PayFast notices, lock-outs, server errors',async()=>{
  const x=await boot({PAYFAST:0});try{const send=collect();
    for(let i=0;i<3;i++)assert.equal((await x.call('POST','/api/payfast/itn','payment_status=COMPLETE&signature=bad',null,true)).s,400);
    // lock five different accounts
    for(const e of ['naomi','busisiwe','nomsa','thandi','ruth'])for(let i=0;i<6;i++)await x.call('POST','/api/auth/login',{email:e+'@ubuhle.example',password:'wrong'});
    for(let i=0;i<5;i++)Mon.log(x.app.db,'error','server_error','boom '+i);
    await Mon.tick(x.app.db,x.app.cfg,send);const keys=send.sent.map(s=>s.key);
    for(const k of ['payfast:itn','auth:lockouts','errors:spike'])assert.ok(keys.includes(k),k+' in '+keys);
    assert.ok(!send.sent.some(s=>/Salon#2026|@ubuhle/.test(s.text)),'no secrets in alert text');
  }finally{await x.app.close()}});

test('who sees what: owner sees only their business, reception nothing, platform admin everything',async()=>{
  const x=await boot();try{const db=x.app.db;
    db.prepare("INSERT INTO tenants(id,name,plan,status,flags,created,slug) VALUES('t2','Other Salon','Starter','active','{}',?,'other')").run(Date.now());
    for(const [t,id] of [['t1','a'],['t2','b']])db.prepare("INSERT INTO outbox(id,tenant_id,channel,to_addr,body,idem,status,attempts,next_at,err,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run('m'+id,t,'sms','082','x','i'+id,'dead',5,0,'e',Date.now(),Date.now());
    Mon.log(db,'critical','backup_failed','platform-wide problem');await Mon.tick(db,x.app.cfg,collect());
    const o=await x.login('naomi@ubuhle.example'),rec=await x.login('nomsa@ubuhle.example'),a=await x.login('platform@beautybusiness.example');
    const mo=await x.call('GET','/api/monitor',null,o);assert.equal(mo.s,200);assert.ok(mo.j.alerts.length>=1&&mo.j.alerts.every(z=>z.tenant_id==='t1'),'owner sees only t1: '+JSON.stringify(mo.j.alerts));
    assert.ok(!JSON.stringify(mo.j).includes('Other Salon'));assert.equal(mo.j.stats.uptimeSeconds,undefined);
    assert.equal((await x.call('GET','/api/monitor',null,rec)).s,403);
    const ma=await x.call('GET','/api/monitor',null,a);assert.equal(ma.s,200);assert.ok(ma.j.alerts.some(z=>z.tenant_id==='t2')&&ma.j.alerts.some(z=>z.key==='backup:failed'));assert.equal(typeof ma.j.stats.uptimeSeconds,'number');
    assert.equal((await x.call('POST','/api/monitor/check',{},o)).s,403);assert.equal((await x.call('POST','/api/monitor/check',{},a)).s,200);
    assert.equal((await x.call('GET','/api/monitor')).s,401);
  }finally{await x.app.close()}});

test('missing or stale database backups raise a critical alert, and a fresh verified backup clears it',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bbm-')),x=await boot({dbFile:path.join(dir,'live.db'),backupDir:path.join(dir,'bk')});
  try{const send=collect(),cfg=x.app.cfg,T=Date.now();cfg.started=T-3*H;
    await Mon.tick(x.app.db,cfg,send,T);assert.ok(send.sent.some(s=>s.key==='backup:none'&&s.level==='critical'));
    assert.ok(x.app.jobs.fileBackup(),'job writes and verifies a backup');
    await Mon.tick(x.app.db,cfg,send,T);assert.ok(send.sent.some(s=>s.key==='backup:none'&&s.kind==='RESOLVED'));
    assert.equal(x.app.jobs.fileBackup(),null,'not repeated within 24 hours');
    await Mon.tick(x.app.db,cfg,send,T+40*H);assert.ok(send.sent.some(s=>s.key==='backup:old'),'a 40-hour-old backup is flagged');
  }finally{await x.app.close()}});

test('integrity job finds a tampered audit trail or an unbalanced ledger',async()=>{
  const x=await boot();try{const db=x.app.db,send=collect();assert.equal(x.app.jobs.integrity(),0);
    db.prepare("UPDATE audit SET detail='tampered' WHERE seq=(SELECT MIN(seq) FROM audit WHERE tenant_id='t1')").run();
    assert.equal(x.app.jobs.integrity(),1);await Mon.tick(db,x.app.cfg,send);assert.ok(send.sent.some(s=>s.key==='integrity:failed'&&s.level==='critical'));
  }finally{await x.app.close()}});

test('alert delivery: webhook receives the text; a dead webhook never breaks the app; email goes through the outbox',async()=>{
  const got=[];const srv=http.createServer((q,r)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{got.push(JSON.parse(d));r.end('ok')})});await new Promise(r=>srv.listen(0,r));
  const url='http://localhost:'+srv.address().port+'/hook';
  const x=await boot({alertWebhook:url,alertEmail:'ops@example.co.za'});try{Mon.log(x.app.db,'critical','backup_failed','disk full');
    await x.app.jobs.monitor();assert.equal(got.length,1);assert.match(got[0].text,/BeautyBusiness NEW CRITICAL/);assert.match(got[0].text,/backup failed/i);
    assert.ok(x.app.db.prepare("SELECT COUNT(*) c FROM outbox WHERE to_addr='ops@example.co.za'").get().c>=1,'operator email queued');
    x.app.cfg.alertWebhook='http://localhost:1/nothing';Mon.log(x.app.db,'error','server_error','a');for(let i=0;i<5;i++)Mon.log(x.app.db,'error','server_error','b'+i);
    await assert.doesNotReject(()=>x.app.jobs.monitor());
  }finally{await x.app.close();srv.close()}});
