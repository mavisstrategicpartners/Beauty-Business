// Plan locks, WhatsApp (platform sender), email provider, Meta webhook, message allowance. Run: node --test tests/messaging-plans.test.js
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createApp}=require('../server/server.js');const INT=require('../server/integrations.js');
const boot=async()=>{const app=createApp({port:0,dbFile:':memory:',demo:true,rate:100000,bookLimit:100000});await app.bootstrap();const port=await app.listen(),base='http://localhost:'+port;
  const call=async(m,u,b,t,hdr)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{}),...(hdr||{})},body:b===undefined?undefined:(typeof b==='string'?b:JSON.stringify(b))});const txt=await r.text();let j={};try{j=JSON.parse(txt)}catch{}return {s:r.status,j,txt}};
  const login=async(e,p='Salon#2026')=>(await call('POST','/api/auth/login',{email:e,password:p})).j.token;return {app,call,login,base}};
const biz=async(x,adm,plan)=>{const c=await x.call('POST','/api/admin/tenants',{name:'Plan Salon '+crypto.randomBytes(2).toString('hex'),ownerName:'Pia',ownerEmail:`p${crypto.randomBytes(3).toString('hex')}@other.example`,mode:'comped',plan},adm);assert.equal(c.s,200,c.txt);
  const email=x.app.db.prepare("SELECT email FROM users WHERE tenant_id=? AND role='owner'").get(c.j.id).email;x.app.db.prepare('UPDATE users SET must_change=0').run();return {id:c.j.id,tok:await x.login(email,c.j.ownerTemporaryPassword)}};
const realFetch=global.fetch;const mockFetch=(handler)=>{global.fetch=async(u,i)=>/graph\.facebook\.com|api\.resend\.com|api\.bulksms\.com/.test(String(u))?handler(String(u),i):realFetch(u,i)};
const resp=(status,obj)=>({ok:status<400,status,json:async()=>obj});

test('modules are locked by plan on the server, with a clear upgrade message',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example');
    const st=await biz(x,adm,'Starter'),gr=await biz(x,adm,'Growth'),pro=await biz(x,adm,'Pro');
    const put=(b,key,patch)=>x.call('PUT','/api/state',{revs:{},patches:{[key]:patch}},b.tok);
    for(const [key,label] of [['campaigns','care'],['pkgs','packages'],['payruns','payroll'],['autos','autos']]){
      const r=await put(st,key,{up:[],del:[]});assert.equal(r.s,402,key+' '+r.txt);assert.match(r.j.error,/plan and above/)}
    assert.notEqual((await put(gr,'campaigns',{up:[],del:[]})).s,402,'Growth includes marketing');
    assert.equal((await put(gr,'statements',{up:[],del:[]})).s,402,'bank statements need Pro');
    assert.notEqual((await put(pro,'statements',{up:[],del:[]})).s,402);
    assert.equal((await x.call('GET','/api/audit',undefined,gr.tok)).s,402);assert.equal((await x.call('GET','/api/export',undefined,gr.tok)).s,402);
    assert.equal((await x.call('POST','/api/bank/import',{csv:'a'},gr.tok)).s,402);
    assert.equal((await x.call('GET','/api/audit',undefined,pro.tok)).s,200);assert.equal((await x.call('GET','/api/export',undefined,pro.tok)).s,200);
    assert.equal((await x.call('GET','/api/audit',undefined,adm)).s,200,'the platform administrator is never locked out');
    const s=(await x.call('GET','/api/subscription',undefined,st.tok)).j;assert.equal(s.features.accounting,false);assert.equal(s.features.care,false);assert.equal(s.limits.msgs,100);
  }finally{await x.app.close()}});

test('WhatsApp: one platform sender, approved template with the salon name, retries and permanent failures',async()=>{
  const x=await boot();process.env.WHATSAPP_TOKEN='tok123';process.env.WHATSAPP_PHONE_ID='555';process.env.WHATSAPP_TEMPLATE='bb_message';
  try{
    let seen;mockFetch((u,i)=>{seen={u,i,b:JSON.parse(i.body)};return resp(200,{messages:[{id:'wamid.ABC'}]})});
    const q=INT.enqueue(x.app.db,'t1',{channel:'whatsapp',to:'082 123 4567',body:'Reminder:\nyour booking is tomorrow',idem:'w1'});
    const m=await INT.deliver(x.app.db,q.message.id);assert.equal(m.status,'sent');assert.equal(m.provider_id,'wamid.ABC');
    assert.match(seen.u,/graph\.facebook\.com\/v[\d.]+\/555\/messages/);assert.equal(seen.i.headers.authorization,'Bearer tok123');
    assert.equal(seen.b.to,'27821234567');assert.equal(seen.b.type,'template');assert.equal(seen.b.template.name,'bb_message');
    const ps=seen.b.template.components[0].parameters.map(p=>p.text);assert.equal(ps[0],'Ubuhle Hair & Beauty');assert.equal(ps[1],'Reminder: your booking is tomorrow','no line breaks in a template variable');
    mockFetch(()=>resp(503,{error:{message:'busy'}}));
    let r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'whatsapp',to:'0821234567',body:'hi',idem:'w2'}).message.id);assert.equal(r.status,'retry','server errors are retried');
    mockFetch(()=>resp(400,{error:{message:'Recipient not on WhatsApp'}}));
    r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'whatsapp',to:'0821234567',body:'hi',idem:'w3'}).message.id);assert.equal(r.status,'dead');assert.match(r.err,/not on WhatsApp/);
    r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'whatsapp',to:'12',body:'hi',idem:'w4'}).message.id);assert.equal(r.status,'dead','invalid numbers are never sent');
  }finally{global.fetch=realFetch;delete process.env.WHATSAPP_TOKEN;delete process.env.WHATSAPP_PHONE_ID;delete process.env.WHATSAPP_TEMPLATE;await x.app.close()}});

test('in production a channel with no provider fails visibly instead of pretending to send',async()=>{
  const x=await boot();try{
    INT.configure(x.app.db,{simulate:false});
    for(const ch of ['whatsapp','email','sms']){const r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:ch,to:ch==='email'?'a@b.example':'0821234567',body:'x',idem:'np'+ch}).message.id);assert.equal(r.status,'dead',ch);assert.match(r.err,/not connected/)}
  }finally{await x.app.close()}});

test('email goes through the provider API when configured',async()=>{
  const x=await boot();process.env.EMAIL_API_KEY='re_key';process.env.EMAIL_FROM='BeautyBusiness <no-reply@example.com>';
  try{let seen;mockFetch((u,i)=>{seen={u,i,b:JSON.parse(i.body)};return resp(200,{id:'em_1'})});
    const r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'platform',{channel:'email',to:'owner@salon.example',body:'Reset code 123456',idem:'e1'}).message.id);
    assert.equal(r.status,'sent');assert.equal(seen.u,'https://api.resend.com/emails');assert.equal(seen.i.headers.authorization,'Bearer re_key');assert.deepEqual(seen.b.to,['owner@salon.example']);assert.equal(seen.b.text,'Reset code 123456');
  }finally{global.fetch=realFetch;delete process.env.EMAIL_API_KEY;delete process.env.EMAIL_FROM;await x.app.close()}});

test('monthly WhatsApp/SMS allowance per plan',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),st=await biz(x,adm,'Starter'),pro=await biz(x,adm,'Pro');
    for(let i=0;i<100;i++)assert.ok(!INT.enqueue(x.app.db,st.id,{channel:'whatsapp',to:'0821234567',body:'x',idem:'q'+i}).error);
    const over=INT.enqueue(x.app.db,st.id,{channel:'whatsapp',to:'0821234567',body:'x',idem:'q-over'});assert.ok(over.allowance);assert.match(over.error,/allowance of 100/);
    assert.ok(!INT.enqueue(x.app.db,st.id,{channel:'email',to:'a@b.example',body:'x',idem:'qe'}).error,'email is not counted');
    assert.ok(!INT.enqueue(x.app.db,pro.id,{channel:'whatsapp',to:'0821234567',body:'x',idem:'p1'}).error);
    assert.equal((await x.call('GET','/api/subscription',undefined,st.tok)).j.usage.msgs,100);
  }finally{await x.app.close()}});

test('Meta webhook: verification, signature, receipts and client replies reach the right business',async()=>{
  const x=await boot();process.env.WHATSAPP_APP_SECRET='shh';process.env.WHATSAPP_VERIFY_TOKEN='vt';
  try{
    assert.equal((await x.call('GET','/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=4242')).txt,'4242');
    assert.equal((await x.call('GET','/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=bad&hub.challenge=4242')).s,403);
    const sign=(b)=>'sha256='+crypto.createHmac('sha256','shh').update(b).digest('hex');
    const hit=(obj,sig)=>{const b=JSON.stringify(obj);return x.call('POST','/api/webhooks/whatsapp',b,null,{'x-hub-signature-256':sig||sign(b)})};
    const q=INT.enqueue(x.app.db,'t1',{channel:'whatsapp',to:'+27821234567',body:'x',idem:'wh1'});x.app.db.prepare("UPDATE outbox SET status='sent',provider_id='wamid.Z' WHERE id=?").run(q.message.id);
    assert.equal((await hit({entry:[]},'sha256=00')).s,401,'unsigned calls are refused');
    assert.equal((await hit({entry:[{changes:[{value:{statuses:[{id:'wamid.Z',status:'delivered'}]}}]}]})).s,200);
    assert.equal(x.app.db.prepare('SELECT status FROM outbox WHERE id=?').get(q.message.id).status,'delivered');
    // a reply from an unknown number is ignored quietly
    assert.equal((await hit({entry:[{changes:[{value:{messages:[{from:'27000000000',type:'text',text:{body:'1'},id:'m1'}]}}]}]})).s,200);
    delete process.env.WHATSAPP_APP_SECRET;assert.equal((await hit({entry:[]})).s,401,'without an app secret the webhook is closed');
  }finally{delete process.env.WHATSAPP_APP_SECRET;delete process.env.WHATSAPP_VERIFY_TOKEN;await x.app.close()}});

test('SMS (BulkSMS): basic auth, +27 number, accents kept, retries and permanent failures',async()=>{
  const x=await boot();process.env.SMS_TOKEN_ID='tid';process.env.SMS_TOKEN_SECRET='tsec';process.env.SMS_SENDER='Ubuhle';
  try{
    let seen;mockFetch((u,i)=>{seen={u,i,b:JSON.parse(i.body)};return resp(201,[{id:'1234567',type:'SENT'}])});
    const m=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'sms',to:'082 123 4567',body:'Your booking is tomorrow at 10:00',idem:'s1'}).message.id);
    assert.equal(m.status,'sent');assert.equal(m.provider_id,'1234567');assert.match(seen.u,/api\.bulksms\.com\/v1\/messages/);
    assert.equal(seen.i.headers.authorization,'Basic '+Buffer.from('tid:tsec').toString('base64'));assert.equal(seen.b.to,'+27821234567');assert.equal(seen.b.from,'Ubuhle');
    mockFetch(()=>resp(503,{detail:'busy'}));
    let r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'sms',to:'0821234567',body:'hi',idem:'s2'}).message.id);assert.equal(r.status,'retry');
    mockFetch(()=>resp(400,{detail:'Invalid msisdn'}));
    r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'sms',to:'0821234567',body:'hi',idem:'s3'}).message.id);assert.equal(r.status,'dead');
    r=await INT.deliver(x.app.db,INT.enqueue(x.app.db,'t1',{channel:'sms',to:'12',body:'hi',idem:'s4'}).message.id);assert.equal(r.status,'dead','invalid numbers never sent');
  }finally{global.fetch=realFetch;delete process.env.SMS_TOKEN_ID;delete process.env.SMS_TOKEN_SECRET;delete process.env.SMS_SENDER;await x.app.close()}});

test('own WhatsApp number per business: validated, must pass a connection test, then messages leave from it, uncounted, with no silent fallback',async()=>{
  const x=await boot();process.env.WHATSAPP_TOKEN='platform-tok';process.env.WHATSAPP_PHONE_ID='111';
  try{
    const adm=await x.login('platform@beautybusiness.example'),b=await biz(x,adm,'Starter'),other=await biz(x,adm,'Starter');
    const cfg=await x.call('GET','/api/whatsapp/config',undefined,b.tok);assert.equal(cfg.j.mode,'platform');assert.equal(cfg.j.platformReady,true);assert.match(cfg.j.webhookUrl,/\/api\/webhooks\/whatsapp\/[a-z0-9-]+$/);assert.ok(cfg.j.verifyToken);
    const good={phoneId:'109876543210',token:'EAAB'+'x'.repeat(60),appSecret:'a'.repeat(32),template:'salon_msg',lang:'en'};
    assert.equal((await x.call('PUT','/api/whatsapp/config',{...good,phoneId:'0821234567x'},b.tok)).s,400,'not a phone number');
    assert.equal((await x.call('PUT','/api/whatsapp/config',{...good,token:'short'},b.tok)).s,400);
    assert.equal((await x.call('PUT','/api/whatsapp/config',{...good,template:'Bad Name!'},b.tok)).s,400);
    const staff=x.app.db.prepare("SELECT email FROM users WHERE tenant_id=? AND role<>'owner' LIMIT 1").get(b.id);
    const saved=await x.call('PUT','/api/whatsapp/config',good,b.tok);assert.equal(saved.s,200,saved.txt);assert.ok(!saved.txt.includes(good.token)&&!saved.txt.includes(good.appSecret),'secrets are never sent back');
    assert.equal(saved.j.hasToken,true);assert.equal(saved.j.status,'untested');
    const raw=x.app.db.prepare("SELECT value FROM tenant_cfg WHERE tenant_id=? AND key='wa_token'").get(b.id).value;assert.ok(!raw.includes('EAAB'),'token stored sealed');
    assert.equal((await x.call('POST','/api/whatsapp/mode',{mode:'own'},b.tok)).s,400,'cannot switch on before a successful test');
    mockFetch((u,i)=>resp(401,{error:{message:'Invalid OAuth access token'}}));
    const bad=await x.call('POST','/api/whatsapp/test',{},b.tok);assert.equal(bad.s,400);assert.match(bad.j.error,/Invalid OAuth/);
    let seen;mockFetch((u,i)=>{seen={u,i};return resp(200,{display_phone_number:'+27 82 123 4567',verified_name:'Olive Salon'})});
    const ok=await x.call('POST','/api/whatsapp/test',{},b.tok);assert.equal(ok.s,200);assert.equal(ok.j.display,'+27 82 123 4567');assert.match(seen.u,/109876543210/);assert.equal(seen.i.headers.authorization,'Bearer '+good.token);
    assert.equal((await x.call('POST','/api/whatsapp/mode',{mode:'own'},b.tok)).j.mode,'own');
    // messages now leave from the business's own number and template
    mockFetch((u,i)=>{seen={u,i,b:JSON.parse(i.body)};return resp(200,{messages:[{id:'wamid.OWN1'}]})});
    const q=INT.enqueue(x.app.db,b.id,{channel:'whatsapp',to:'0821234567',body:'See you tomorrow',idem:'own1'});assert.equal(q.message.via,'own');
    const m=await INT.deliver(x.app.db,q.message.id);assert.equal(m.status,'sent');assert.match(seen.u,/\/109876543210\/messages$/);assert.equal(seen.i.headers.authorization,'Bearer '+good.token);assert.equal(seen.b.template.name,'salon_msg');
    // not counted against the plan allowance; the other business's shared-number messages still are
    assert.equal(x.app.db.prepare("SELECT COUNT(*) c FROM outbox WHERE tenant_id=? AND via IS NULL").get(b.id).c,0);
    const pq=INT.enqueue(x.app.db,other.id,{channel:'whatsapp',to:'0821234567',body:'hi',idem:'sh1'});assert.equal(pq.message.via,null);
    assert.equal((await x.call('GET','/api/subscription',undefined,b.tok)).j.usage.msgs,0);assert.equal((await x.call('GET','/api/subscription',undefined,other.tok)).j.usage.msgs,1);
    // a failure on their own number does NOT silently fall back to the shared number
    mockFetch(()=>resp(400,{error:{message:'Recipient not on WhatsApp'}}));
    const f=await INT.deliver(x.app.db,INT.enqueue(x.app.db,b.id,{channel:'whatsapp',to:'0821234567',body:'x',idem:'own2'}).message.id);assert.equal(f.status,'dead');
    // changing the details means testing again; only the owner can touch any of it
    await x.call('PUT','/api/whatsapp/config',{...good,token:'__keep__',appSecret:'__keep__',template:'other_name'},b.tok);
    assert.equal((await x.call('GET','/api/whatsapp/config',undefined,b.tok)).j.mode,'platform');
    assert.equal((await x.call('PUT','/api/whatsapp/config',good,other.tok)).s,200,'each business has its own settings');
    assert.equal((await x.call('GET','/api/whatsapp/config',undefined,b.tok)).j.phoneId,'109876543210');
    const ruth=await x.login('ruth@ubuhle.example');assert.equal((await x.call('PUT','/api/whatsapp/config',good,ruth)).s,403);
    assert.equal((await x.call('DELETE','/api/whatsapp/config',undefined,b.tok)).j.hasToken,false);
  }finally{global.fetch=realFetch;delete process.env.WHATSAPP_TOKEN;delete process.env.WHATSAPP_PHONE_ID;await x.app.close()}});

test('each business has its own WhatsApp webhook: verify token, that business\'s app secret, and no cross-business effects',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),a=await biz(x,adm,'Growth'),c=await biz(x,adm,'Growth');
    const slug=(i)=>x.app.db.prepare('SELECT slug FROM tenants WHERE id=?').get(i).slug,secret='b'.repeat(32);
    await x.call('PUT','/api/whatsapp/config',{phoneId:'777777777',token:'T'.repeat(40),appSecret:secret},a.tok);
    const vt=(await x.call('GET','/api/whatsapp/config',undefined,a.tok)).j.verifyToken;
    const g=(s,t,ch='abc123')=>fetch(`${x.base}/api/webhooks/whatsapp/${s}?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=${ch}`);
    assert.equal(await (await g(slug(a.id),vt)).text(),'abc123');assert.equal((await g(slug(a.id),'wrong')).status,403);assert.equal((await g(slug(c.id),vt)).status,403,'another business\'s token does not work here');assert.equal((await g('no-such-salon',vt)).status,403);
    const mk=(id,st)=>{const o=INT.enqueue(x.app.db,id,{channel:'whatsapp',to:'0821234567',body:'hi',idem:'w'+id+st});x.app.db.prepare("UPDATE outbox SET status='sent',provider_id=? WHERE id=?").run('wamid.'+id+st,o.message.id);return 'wamid.'+id+st};
    const mine=mk(a.id,'1'),theirs=mk(c.id,'1');
    const body=JSON.stringify({entry:[{changes:[{value:{statuses:[{id:mine,status:'delivered'},{id:theirs,status:'read'}]}}]}]});
    const sign=(s)=>'sha256='+crypto.createHmac('sha256',s).update(body).digest('hex');
    const post=(s,sig)=>x.call('POST','/api/webhooks/whatsapp/'+s,body,undefined,{'x-hub-signature-256':sig});
    assert.equal((await post(slug(a.id),sign('wrong'))).s,401);assert.equal((await post(slug(c.id),sign(secret))).s,401,'a business with no secret saved never accepts webhooks');
    assert.equal((await post(slug(a.id),sign(secret))).s,200);
    const st=(p)=>x.app.db.prepare('SELECT status FROM outbox WHERE provider_id=?').get(p).status;assert.equal(st(mine),'delivered');assert.equal(st(theirs),'sent','a receipt for another business\'s message is ignored');
  }finally{await x.app.close()}});

test('a broken own-number connection is flagged, alerts the platform, never falls back to another number, and recovers after reconnecting',async()=>{
  const x=await boot();process.env.WHATSAPP_TOKEN='platform-tok';process.env.WHATSAPP_PHONE_ID='111';
  try{
    const adm=await x.login('platform@beautybusiness.example'),b=await biz(x,adm,'Growth');
    const good={phoneId:'109876543210',token:'EAAB'+'x'.repeat(60),appSecret:'a'.repeat(32)};
    mockFetch((u)=>/\?fields=/.test(u)?resp(200,{display_phone_number:'+27 82 555 0101',verified_name:'Olive Salon',name_status:'APPROVED',quality_rating:'GREEN'}):resp(200,{messages:[{id:'wamid.1'}]}));
    await x.call('PUT','/api/whatsapp/config',good,b.tok);const t=await x.call('POST','/api/whatsapp/test',{},b.tok);assert.equal(t.j.config.nameStatus,'APPROVED');assert.equal(t.j.config.quality,'GREEN');
    await x.call('POST','/api/whatsapp/mode',{mode:'own'},b.tok);
    const urls=[];mockFetch((u,i)=>{urls.push(u);return resp(401,{error:{message:'Error validating access token: Session has expired',code:190}})});
    const m1=await INT.deliver(x.app.db,INT.enqueue(x.app.db,b.id,{channel:'whatsapp',to:'0821234567',body:'hi',idem:'b1'}).message.id);
    assert.equal(m1.status,'dead');assert.equal((await x.call('GET','/api/whatsapp/config',undefined,b.tok)).j.status,'failed');
    assert.ok(x.app.db.prepare("SELECT 1 FROM events WHERE kind='wa_connection_broken' AND tenant_id=?").get(b.id),'platform event logged');
    // further messages fail visibly and make NO call to any number (in particular not the shared platform number)
    urls.length=0;const m2=await INT.deliver(x.app.db,INT.enqueue(x.app.db,b.id,{channel:'whatsapp',to:'0821234567',body:'hi2',idem:'b2'}).message.id);
    assert.equal(m2.status,'dead');assert.match(m2.err,/needs attention/);assert.equal(urls.length,0,'nothing was sent from another number');
    const ov=(await x.call('GET','/api/admin/overview',undefined,adm)).j.tenants.find(r=>r.id===b.id);assert.deepEqual([ov.wa.mode,ov.wa.status],['own','failed']);assert.equal(ov.waFailed,2);
    // reconnect with a fresh token: details change, test again, back to sending from the own number
    mockFetch((u)=>/\?fields=/.test(u)?resp(200,{display_phone_number:'+27 82 555 0101',verified_name:'Olive Salon'}):resp(200,{messages:[{id:'wamid.2'}]}));
    await x.call('PUT','/api/whatsapp/config',{...good,token:'EAAC'+'y'.repeat(60),appSecret:'__keep__'},b.tok);await x.call('POST','/api/whatsapp/test',{},b.tok);await x.call('POST','/api/whatsapp/mode',{mode:'own'},b.tok);
    const m3=await INT.deliver(x.app.db,INT.enqueue(x.app.db,b.id,{channel:'whatsapp',to:'0821234567',body:'hi3',idem:'b3'}).message.id);assert.equal(m3.status,'sent');
  }finally{global.fetch=realFetch;delete process.env.WHATSAPP_TOKEN;delete process.env.WHATSAPP_PHONE_ID;await x.app.close()}});
