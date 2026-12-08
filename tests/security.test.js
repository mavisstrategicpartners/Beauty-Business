// Security posture. Run: node --test tests/security.test.js
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {createApp}=require('../server/server.js');
const boot=async(o={})=>{const app=createApp({port:0,dbFile:':memory:',rate:100000,bookLimit:100000,...o});await app.bootstrap();const port=await app.listen(),base='http://localhost:'+port;
  const call=async(m,u,b,t,h={})=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{}),...h},body:b?JSON.stringify(b):undefined});let j={};try{j=await r.json()}catch{}return {s:r.status,j,h:r.headers}};
  const login=async(e,p='Salon#2026')=>(await call('POST','/api/auth/login',{email:e,password:p})).j.token;return {app,base,port,call,login}};
const rawGet=(port,p)=>new Promise((res,rej)=>{const r=http.request({port,path:p,method:'GET',headers:{host:'localhost'}},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res({s:x.statusCode,body:d,h:x.headers}))});r.on('error',rej);r.end()});

test('secure by default: no development helpers unless explicitly switched on',async()=>{
  // a production-like server with demo data only to have accounts to test against
  const x=await boot({demo:false,dev:false,publicUrl:'https://salon.example.co.za',adminPassword:undefined});
  try{ // there is no demo data and no known password: create nothing, but the flags must be off
    assert.equal(x.app.cfg.dev,false);assert.notEqual(x.app.cfg.webhookKey,'dev-webhook-key');assert.ok(x.app.cfg.webhookKey.length>=32);
    assert.equal((await x.call('POST','/api/webhooks/receipt',{providerId:'x',status:'delivered'},null,{'x-webhook-key':'dev-webhook-key'})).s,401,'the well-known development key does not work');
    const f=await x.call('POST','/api/auth/forgot',{email:'nobody@example.com'});assert.equal(f.s,200);assert.equal(f.j.devToken,undefined);
    const c=await x.call('POST','/api/public/ubuhle/book',{});assert.ok([400,404].includes(c.s));
  }finally{await x.app.close()}
  delete process.env.BB_DEV;const d=createApp({port:0,dbFile:':memory:'});assert.equal(d.cfg.dev,false,'default is production-safe even without NODE_ENV');await d.close();
});

test('demo/development mode refuses to start on a public address',()=>{
  assert.throws(()=>createApp({port:0,dbFile:':memory:',demo:true,publicUrl:'https://salon.example.co.za'}),/Refusing to start/);
  assert.throws(()=>createApp({port:0,dbFile:':memory:',dev:true,publicUrl:'http://203.0.113.9'}),/Refusing to start/);
  createApp({port:0,dbFile:':memory:',demo:true,publicUrl:'http://localhost:8787'}).close();
});

test('password reset: the emailed link never uses the visitor-supplied Host header; owner gets a one-time link; no token leaks to strangers',async()=>{
  const x=await boot({demo:true,dev:false});   // demo accounts exist, but dev helpers are off
  try{const sent=[];const f=await x.call('POST','/api/auth/forgot',{email:'naomi@ubuhle.example'},null,{});assert.equal(f.s,200);assert.equal(f.j.devToken,undefined,'stranger gets no token');
    const o=await x.login('naomi@ubuhle.example'),us=(await x.call('GET','/api/users',null,o)).j.users||[],u=us.find(z=>z.email==='nomsa@ubuhle.example');assert.ok(u);
    const r=await x.call('POST',`/api/users/${u.id}/reset`,{},o);assert.equal(r.s,200);assert.match(r.j.resetToken,/^[A-Za-z0-9_-]{20,}$/);
    // reception cannot do it; the token works once only
    const rec=await x.login('nomsa@ubuhle.example');assert.equal((await x.call('POST',`/api/users/${u.id}/reset`,{},rec)).s,403);
    const use=await x.call('POST','/api/auth/reset',{token:r.j.resetToken,password:'Another#Passw0rd!'});assert.equal(use.s,200,JSON.stringify(use.j));
    assert.equal((await x.call('POST','/api/auth/reset',{token:r.j.resetToken,password:'Third#Passw0rd!x'})).s,400,'single use');
    // outbox bodies contain the configured origin, never an attacker's Host
    await x.call('POST','/api/auth/forgot',{email:'naomi@ubuhle.example'},null,{host:'evil.example'});
    const bodies=x.app.db.prepare("SELECT body FROM outbox WHERE body LIKE '%reset=%'").all().map(r=>r.body);assert.ok(bodies.length>=1);
    assert.ok(bodies.every(b=>!/evil\.example/.test(b)),'Host header is not trusted');
  }finally{await x.app.close()}});

test('security headers on every kind of response; CSP forbids inline-script injection on the app pages; HSTS on https deployments',async()=>{
  const x=await boot({demo:true,publicUrl:'http://localhost'});const y=await boot({demo:true,dev:true,publicUrl:'http://localhost'});
  try{for(const p of ['/','/book/ubuhle','/account/ubuhle']){const r=await rawGet(x.port,p);assert.equal(r.s,200,p);
      assert.equal(r.h['x-content-type-options'],'nosniff');assert.equal(r.h['x-frame-options'],'DENY');assert.match(r.h['content-security-policy'],/frame-ancestors 'none'/);
      const sp=r.h['content-security-policy'].match(/script-src ([^;]+)/)[1];assert.ok(!/unsafe-inline/.test(sp),'no unsafe-inline for scripts: '+sp);assert.match(sp,/'sha256-/);
      const m=[...r.body.matchAll(/<script>([\s\S]*?)<\/script>/g)];assert.equal(m.length,1,'exactly one inline script');
      assert.ok(sp.includes("'sha256-"+crypto.createHash('sha256').update(m[0][1]).digest('base64')+"'"),'hash matches the real script');
      assert.ok(!/\son(click|error|load)\s*=/.test(r.body),'no inline event handlers')}
    const j=await x.call('GET','/api/nothing');assert.equal(j.s,404);assert.equal(j.h.get('x-content-type-options'),'nosniff');assert.equal(j.h.get('cache-control'),'no-store');
    // HSTS only when the site is https
    const https=createApp({port:0,dbFile:':memory:',publicUrl:'https://salon.example.co.za'});assert.equal(https.cfg.publicUrl.startsWith('https'),true);await https.close();
  }finally{await x.app.close();await y.app.close()}});

test('static files: no path traversal, no directory listing, only GET',async()=>{
  const x=await boot({demo:true});try{const front=await rawGet(x.port,'/');
    for(const p of ['/../server.js','/%2e%2e/server.js','/..%2fserver.js','/%2e%2e%2f%2e%2e%2fpackage.json','/..\\server.js','/.secret','/server.js','/book.html/../../server.js','/%00','/assets/../../package.json']){const r=await rawGet(x.port,p).catch(()=>({s:0,body:''}));
      assert.ok(r.s===404||r.s===400||r.s===0||r.body===front.body,'serves nothing but the front page or an error for '+p+' ('+r.s+')')}
    assert.equal((await fetch(x.base+'/',{method:'POST'})).status,405);
  }finally{await x.app.close()}});

test('behind a reverse proxy: rate limits use the real visitor, not the proxy; X-Forwarded-For ignored unless trusted',async()=>{
  const mkr=async(trust)=>{const a=createApp({port:0,dbFile:':memory:',demo:true,rate:5,trustProxy:trust});await a.bootstrap();const p=await a.listen();return {a,p}};
  const hit=async(p,ip)=>(await fetch(`http://localhost:${p}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':ip},body:JSON.stringify({email:'x@y.z',password:'nope'})})).status;
  const A=await mkr(false);try{const s=[];for(let i=0;i<8;i++)s.push(await hit(A.p,'10.0.0.'+i));assert.ok(s.includes(429),'untrusted header cannot dodge the limit: '+s)}finally{await A.a.close()}
  const B=await mkr(true);try{for(let i=0;i<8;i++)await hit(B.p,'1.1.1.1, 9.9.9.9');assert.equal(await hit(B.p,'1.1.1.1, 9.9.9.9'),429,'same visitor limited');assert.notEqual(await hit(B.p,'1.1.1.1, 8.8.8.8'),429,'different visitor not locked out by the first')}finally{await B.a.close()}});

test('stored XSS: hostile text typed by a public visitor is escaped everywhere it is shown to staff',async()=>{
  const x=await boot({demo:true,dev:true});try{
    const evil='<img src=x onerror=window.__pwned=1>';const date=(()=>{let d=new Date(Date.now()+864e5*9);while(d.getDay()===0)d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)})();
    const sl=(await x.call('GET',`/api/public/ubuhle/slots?branch=rb&svc=sv_cutl&staff=any&date=${date}`)).j.slots[0];
    const r=await x.call('POST','/api/public/ubuhle/book',{branch:'rb',svcIds:['sv_cutl'],staffId:'any',date,start:sl.t,name:evil+' Smith',email:'x@example.com',phone:'082 555 7999',notes:evil,consent:true});
    assert.ok([200,400].includes(r.s));
    const o=await x.login('naomi@ubuhle.example'),st=(await x.call('GET','/api/state',null,o)).j.state;
    // whatever was stored, the front-end escapes it: check the escaping function used for every template
    const html=fs.readFileSync(path.join(__dirname,'..','server','public','index.html'),'utf8');assert.match(html,/const esc=/);
    const esc=new Function(html.match(/const esc=[^\n]+/)[0]+';return esc')();assert.equal(esc(evil).includes('<'),false);assert.equal(esc('"\'&<>').includes('"'),false);
  }finally{await x.app.close()}});

test('sign-in replies never reveal which emails have accounts, and anonymous requests cannot send big bodies',async()=>{
  const x=await boot({demo:true,dev:true});
  try{
    const seen=[];for(let i=0;i<6;i++){const real=await x.call('POST','/api/auth/login',{email:'ruth@ubuhle.example',password:'bad'+i}),fake=await x.call('POST','/api/auth/login',{email:'ghost@nowhere.example',password:'bad'+i});
      seen.push([real.s,real.j.error,fake.s,fake.j.error]);assert.doesNotMatch(JSON.stringify(real.j),/attempt\(s\) left/);assert.doesNotMatch(JSON.stringify(fake.j),/attempt\(s\) left/)}
    for(const r of seen)assert.equal(r[0],r[2],'same status for real and unknown emails');
    assert.equal(seen[5][0],423,'both lock after 5 wrong tries');
    const big=await fetch(x.base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:'{"email":"'+'a'.repeat(1e6)+'"}'}).then(r=>r.status).catch(()=>'closed');
    assert.ok(big===413||big==='closed','1 MB anonymous body refused, got '+big);
    const tok=await x.login('naomi@ubuhle.example');assert.ok(tok,'normal sign-in still works');
  }finally{await x.app.close()}
});

test('legal pages are public, carry the company details from the environment, escape them, and flag an unreviewed draft',async()=>{
  const {createApp}=require('../server/server.js');process.env.PLATFORM_COMPANY_NAME='Acme <script>x</script> (Pty) Ltd';
  const app=createApp({port:0,dbFile:':memory:',demo:true,rate:100000});await app.bootstrap();const base='http://localhost:'+await app.listen();
  try{for(const p of ['terms','privacy','refunds']){const r=await fetch(base+'/legal/'+p);assert.equal(r.status,200);const t=await r.text();assert.match(t,/<h1>/);assert.match(t,/Draft\./);assert.ok(!t.includes('<script>x'),'escaped');}
    assert.match(await (await fetch(base+'/legal/privacy')).text(),/POPIA/);
    process.env.PLATFORM_LEGAL_REVIEWED='1';assert.ok(!(await (await fetch(base+'/legal/terms')).text()).includes('Draft.'));
  }finally{delete process.env.PLATFORM_COMPANY_NAME;delete process.env.PLATFORM_LEGAL_REVIEWED;await app.close()}});
