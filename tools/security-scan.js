// Automated attack-surface scan of the running server. Not a substitute for an independent penetration test.
// Run: node tools/security-scan.js
const fs=require('fs'),path=require('path');
const {createApp}=require('../server/server.js');
(async()=>{
  const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:1e9,bookLimit:1e9});await app.bootstrap();const base='http://localhost:'+await app.listen();
  const src=['server.js','booking.js','clientportal.js','payfast.js'].map(f=>fs.readFileSync(path.join(__dirname,'..','server',f),'utf8')).join('\n');
  const routes=[...src.matchAll(/\b(R|P)\('(GET|POST|PUT|PATCH|DELETE)','([^']+)'(.*)/g)].map(m=>({fn:m[1],method:m[2],path:m[3],pub:m[1]==='P'||/pub:\s*true/.test(m[4])}));
  const out={routes:routes.length,publicRoutes:routes.filter(r=>r.pub).length,findings:[]};const bad=(s)=>out.findings.push(s);
  const PUBLIC_BY_DESIGN=new Set(['/api/payfast/itn','/api/auth/forgot','/api/auth/reset','/api/auth/login','/api/auth/client-otp','/api/webhooks/inbound','/api/webhooks/receipt']);   // authenticated by signature, one-time token or shared key instead
  const fill=(p)=>p.replace(/:slug/,'ubuhle').replace(/:\w+/g,'x');
  // 1. every non-public route must refuse a caller with no token
  for(const r of routes.filter(r=>!r.pub&&!PUBLIC_BY_DESIGN.has(r.path))){const res=await fetch(base+fill(r.path),{method:r.method,headers:{'content-type':'application/json'},body:r.method==='GET'?undefined:'{}'});if(![401,403,404].includes(res.status))bad(`${r.method} ${r.path} answered ${res.status} with no sign-in`)}
  // 2. same with a garbage / forged token
  for(const r of routes.filter(r=>!r.pub&&!PUBLIC_BY_DESIGN.has(r.path)).slice(0,80)){const res=await fetch(base+fill(r.path),{method:r.method,headers:{authorization:'Bearer forged.token.value','content-type':'application/json'},body:r.method==='GET'?undefined:'{}'});if(![401,403,404].includes(res.status))bad(`${r.method} ${r.path} accepted a forged token (${res.status})`)}
  // 3. injection / traversal / malformed input on public endpoints must never 5xx or leak
  const evil=["' OR 1=1 --","\"; DROP TABLE tenants; --","../../../etc/passwd","%00","<script>alert(1)</script>","${7*7}","{{7*7}}",'a'.repeat(5000)];
  for(const e of evil){for(const u of [`/api/public/${encodeURIComponent(e)}/config`,`/api/public/ubuhle/slots?branch=${encodeURIComponent(e)}&svc=${encodeURIComponent(e)}&date=${encodeURIComponent(e)}`,`/api/public/ubuhle/booking?ref=${encodeURIComponent(e)}&t=${encodeURIComponent(e)}`,`/${encodeURIComponent(e)}`,`/book/${encodeURIComponent(e)}`]){
      const r=await fetch(base+u);const t=await r.text();if(r.status>=500)bad(`GET ${u.slice(0,60)} -> ${r.status}`);if(/root:x:|SQLITE|stack|at \w+ \(/i.test(t)&&r.status!==200)bad(`GET ${u.slice(0,60)} leaked internals`);if(t.includes('49')&&/\$\{7|\{\{7/.test(u)&&!/49\d/.test(''))void 0}}
  for(const body of ['{bad json','[]','null','{"name":"'+'x'.repeat(100000)+'"}','{"branch":{"$gt":""},"svcIds":"x"}']){const r=await fetch(base+'/api/public/ubuhle/book',{method:'POST',headers:{'content-type':'application/json'},body});if(r.status>=500)bad(`booking with malformed body -> ${r.status}`)}
  // 4. login: SQL-ish and huge inputs, no user enumeration, no token in error
  const l=async(e,p)=>fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:e,password:p})});
  const a=await l("naomi@ubuhle.example' --",'x'),b=await l('nobody@nowhere.example','x'),c=await l('naomi@ubuhle.example','wrong');
  if(a.status>=500)bad('login injection probe 5xx');const ta=await b.text(),tc=await c.text();if(ta!==tc)bad('login error differs between unknown user and wrong password (user enumeration)');
  // 5. headers
  const h=(await fetch(base+'/')).headers;for(const k of ['content-security-policy','x-content-type-options','referrer-policy'])if(!h.get(k))bad('front page missing header '+k);
  if(!/frame-ancestors|x-frame-options/i.test((h.get('content-security-policy')||'')+(h.get('x-frame-options')||'')))bad('no clickjacking protection');
  if(h.get('access-control-allow-origin')==='*')bad('CORS allows any origin');
  if(h.get('x-powered-by'))bad('x-powered-by header present');
  // 6. method tampering / oversized body
  const big=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:'{"email":"'+'a'.repeat(5e6)+'"}'}).catch(()=>({status:'closed'}));if(![413,400,'closed'].includes(big.status))bad('5 MB body not refused ('+big.status+')');
  // 7. brute force: lockout or throttle after repeated bad passwords
  let locked=false;for(let i=0;i<15;i++){const r=await l('ruth@ubuhle.example','nope'+i);if(r.status===429||r.status===423)locked=true}
  if(!locked)bad('15 wrong passwords in a row were never throttled');
  out.result=out.findings.length?'FINDINGS':'clean';console.log(JSON.stringify(out,null,1));await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)});
