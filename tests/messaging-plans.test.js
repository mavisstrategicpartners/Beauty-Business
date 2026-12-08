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
