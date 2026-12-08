// Two-factor sign-in for the platform administrator. Run: node --test tests/twofactor.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const {createApp}=require('../server/server.js');const T=require('../server/totp.js');const PF=require('../server/payfast.js');
const ADM='platform@beautybusiness.example',PW='Salon#2026';
const boot=async(o={})=>{const app=createApp({port:0,dbFile:':memory:',demo:true,rate:100000,bookLimit:100000,require2fa:true,secret:'s'.repeat(48),...o});await app.bootstrap();const port=await app.listen(),base='http://localhost:'+port;
  const call=async(m,u,b,t)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?JSON.stringify(b):undefined});let j={};try{j=await r.json()}catch{}return {s:r.status,j}};return {app,call}};
const secretOf=(x)=>PF.unseal('s'.repeat(48),x.app.db.prepare("SELECT secret FROM user_2fa").get().secret);
const enrol=async(x)=>{const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;assert.equal(l.twofa.mode,'enroll');assert.equal(l.token,undefined,'no session before the code');
  const s=(await x.call('POST','/api/auth/2fa/setup',{ticket:l.twofa.ticket})).j;assert.match(s.uri,/^otpauth:\/\/totp\//);assert.ok(s.secret);
  const secret=secretOf(x),code=T.hotp(T.unb32(secret),T.stepOf());
  const e=await x.call('POST','/api/auth/2fa/enable',{ticket:l.twofa.ticket,code});assert.equal(e.s,200,JSON.stringify(e.j));return {secret,e:e.j,qr:s.qr}};

test('administrator must enrol at first sign-in, gets a QR and 10 recovery codes, and the secret is stored sealed',async()=>{
  const x=await boot();try{
    const r=await enrol(x);assert.ok(r.e.token&&r.e.recovery.length===10);assert.match(r.qr,/<svg/);
    assert.equal((await x.call('GET','/api/me',null,r.e.token)).s,200);
    const raw=x.app.db.prepare('SELECT secret,recovery FROM user_2fa').get();assert.ok(!raw.secret.includes(r.secret),'secret not stored in clear');assert.ok(!raw.recovery.includes(r.e.recovery[0]),'recovery codes stored hashed');
    // enrolment cannot be redone once enabled
    const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;assert.equal(l.twofa.mode,'verify');
    assert.equal((await x.call('POST','/api/auth/2fa/setup',{ticket:l.twofa.ticket})).s,400);
  }finally{await x.app.close()}});

test('later sign-ins need the code; wrong code, reused code and forged tickets are refused; 5 misses lock',async()=>{
  const x=await boot();try{
    const {secret}=await enrol(x);
    const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:l.twofa.ticket,code:'000000'})).s,401);
    // the code already used while enrolling can't be used again (replay), so wait for the next step by faking the clock via a future-step code
    const now=Date.now(),next=T.hotp(T.unb32(secret),T.stepOf(now)+1);
    const ok=await x.call('POST','/api/auth/2fa',{ticket:l.twofa.ticket,code:next});assert.equal(ok.s,200,JSON.stringify(ok.j));assert.ok(ok.j.token);
    const l2=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:l2.twofa.ticket,code:next})).s,401,'same code twice is refused');
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:'abc.def',code:next})).s,401,'forged ticket');
    // a ticket is not a session
    assert.equal((await x.call('GET','/api/me',null,l2.twofa.ticket)).s,401);
    for(let i=0;i<4;i++)await x.call('POST','/api/auth/2fa',{ticket:l2.twofa.ticket,code:'111111'});
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:l2.twofa.ticket,code:'111111'})).s,423);
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:l2.twofa.ticket,code:T.hotp(T.unb32(secret),T.stepOf(now)+2)})).s,423,'even the right code while locked');
  }finally{await x.app.close()}});

test('a recovery code works once; wrong password never reaches the second step',async()=>{
  const x=await boot();try{
    const {e}=await enrol(x);const rc=e.recovery[0];
    assert.equal((await x.call('POST','/api/auth/login',{email:ADM,password:'Wrong#Pass123'})).s,401);
    const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    const a=await x.call('POST','/api/auth/2fa',{ticket:l.twofa.ticket,code:rc});assert.equal(a.s,200);assert.equal(a.j.recoveryLeft,9);
    const l2=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:l2.twofa.ticket,code:rc})).s,401,'used recovery code is dead');
  }finally{await x.app.close()}});

test('expired ticket is refused; owners are not asked for a code; BB_2FA_RESET clears the second step',async()=>{
  const x=await boot();try{
    const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    const Auth=require('../server/auth.js');const old=Auth.sign('s'.repeat(48),{k:'2fa',uid:'x',mode:'enroll',exp:Date.now()-1});
    assert.equal((await x.call('POST','/api/auth/2fa/setup',{ticket:old})).s,401);
    const o=await x.call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:PW});assert.ok(o.j.token,'owner signs in with password only');
    await enrol(x);assert.ok(x.app.db.prepare('SELECT 1 FROM user_2fa').get());
    process.env.BB_2FA_RESET=ADM;try{await x.app.bootstrap()}finally{delete process.env.BB_2FA_RESET}
    assert.equal(x.app.db.prepare('SELECT COUNT(*) c FROM user_2fa').get().c,0);
    assert.equal((await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j.twofa.mode,'enroll');
  }finally{await x.app.close()}});

test('without require2fa (development) the administrator signs in with the password alone',async()=>{
  const x=await boot({require2fa:false});try{assert.ok((await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j.token)}finally{await x.app.close()}});

const enableFor=async(x,email,pw=PW)=>{const tok=(await x.call('POST','/api/auth/login',{email,password:pw})).j.token;assert.ok(tok,'plain sign-in before two-factor');
  const b=(await x.call('POST','/api/auth/2fa/begin',{},tok)).j;assert.ok(b.secret&&b.qr);
  const row=x.app.db.prepare("SELECT secret FROM user_2fa WHERE user_id=(SELECT id FROM users WHERE email=?)").get(email),secret=PF.unseal('s'.repeat(48),row.secret);
  assert.equal((await x.call('POST','/api/auth/2fa/confirm',{code:'000000'},tok)).s,401);
  const c=await x.call('POST','/api/auth/2fa/confirm',{code:T.hotp(T.unb32(secret),T.stepOf())},tok);assert.equal(c.s,200,JSON.stringify(c.j));return {tok,secret,recovery:c.j.recovery}};

test('an owner can turn two-factor on for themselves; after that sign-in needs the code, and turning it off needs password and code',async()=>{
  const x=await boot();try{
    const e=await enableFor(x,'naomi@ubuhle.example');assert.equal(e.recovery.length,10);
    const st=(await x.call('GET','/api/auth/2fa/status',null,e.tok)).j;assert.deepEqual([st.enabled,st.required,st.recoveryLeft],[true,false,10]);
    const l=(await x.call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:PW})).j;assert.equal(l.twofa.mode,'verify');assert.equal(l.token,undefined);
    const code=()=>T.hotp(T.unb32(e.secret),T.stepOf()+1);
    assert.equal((await x.call('POST','/api/auth/2fa/disable',{password:'Wrong#Pass123',code:code()},e.tok)).s,401);
    const d=await x.call('POST','/api/auth/2fa/disable',{password:PW,code:code()},e.tok);assert.equal(d.s,200,JSON.stringify(d.j));
    assert.ok((await x.call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:PW})).j.token,'back to password only');
    // the platform admin can never switch it off
    const a=await enrol(x);const adm=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    const tok=(await x.call('POST','/api/auth/2fa',{ticket:adm.twofa.ticket,code:T.hotp(T.unb32(a.secret),T.stepOf()+1)})).j.token;
    assert.equal((await x.call('POST','/api/auth/2fa/disable',{password:PW,code:T.hotp(T.unb32(a.secret),T.stepOf()+2)},tok)).s,403);
  }finally{await x.app.close()}});

test('new recovery codes replace the old ones; an owner or the admin can clear someone else\'s lost phone, nobody else can',async()=>{
  const x=await boot();try{
    const e=await enableFor(x,'naomi@ubuhle.example');
    const n=await x.call('POST','/api/auth/2fa/recovery-new',{password:PW,code:T.hotp(T.unb32(e.secret),T.stepOf()+1)},e.tok);assert.equal(n.s,200);assert.notEqual(n.j.recovery[0],e.recovery[0]);
    const l=(await x.call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:PW})).j;
    assert.equal((await x.call('POST','/api/auth/2fa',{ticket:l.twofa.ticket,code:e.recovery[0]})).s,401,'old recovery code is dead');
    const own=(await x.call('POST','/api/auth/login',{email:'ruth@ubuhle.example',password:PW})).j.token;const ruth=x.app.db.prepare("SELECT id FROM users WHERE email='ruth@ubuhle.example'").get().id,naomi=x.app.db.prepare("SELECT id FROM users WHERE email='naomi@ubuhle.example'").get().id;
    assert.equal((await x.call('POST',`/api/users/${naomi}/2fa-reset`,{},own)).s,403,'finance staff cannot reset an owner');
    const ownerTok=(await x.call('POST','/api/auth/2fa',{ticket:l.twofa.ticket,code:n.j.recovery[0]})).j.token;assert.ok(ownerTok);
    const mine=await enableFor(x,'ruth@ubuhle.example');
    assert.equal((await x.call('POST',`/api/users/${naomi}/2fa-reset`,{},ownerTok)).s,400,'not your own');
    assert.equal((await x.call('POST',`/api/users/${ruth}/2fa-reset`,{},ownerTok)).s,200,'owner clears a staff member');
    assert.ok((await x.call('POST','/api/auth/login',{email:'ruth@ubuhle.example',password:PW})).j.token,'Ruth is back to password only');
  }finally{await x.app.close()}});

test('lost phone, no recovery codes: an emailed one-time link plus the password clears two-factor; wrong password, reuse and expiry are refused',async()=>{
  const x=await boot({dev:true});try{
    await enrol(x);const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    const r=await x.call('POST','/api/auth/2fa/lost',{ticket:l.twofa.ticket});assert.equal(r.s,200);assert.ok(r.j.devToken);
    assert.ok(x.app.db.prepare("SELECT 1 FROM outbox WHERE body LIKE '%tfreset=%'").get(),'email queued');
    assert.equal((await x.call('POST','/api/auth/reset',{token:r.j.devToken,password:'Newpass#12345'})).s,400,'it is not a password-reset token');
    assert.equal((await x.call('POST','/api/auth/2fa/reset',{token:r.j.devToken,password:'Wrong#Pass123'})).s,401);
    assert.equal((await x.call('POST','/api/auth/2fa/reset',{token:'nope',password:PW})).s,400);
    assert.equal((await x.call('POST','/api/auth/2fa/reset',{token:r.j.devToken,password:PW})).s,200);
    assert.equal((await x.call('POST','/api/auth/2fa/reset',{token:r.j.devToken,password:PW})).s,400,'single use');
    assert.equal(x.app.db.prepare('SELECT COUNT(*) c FROM user_2fa').get().c,0);
    assert.equal((await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j.twofa.mode,'enroll','must set it up again');
    // a link past its 30 minutes is dead
    await enrol(x);const l2=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;const r2=await x.call('POST','/api/auth/2fa/lost',{ticket:l2.twofa.ticket});
    x.app.db.prepare('UPDATE resets SET exp=?').run(Date.now()-1);assert.equal((await x.call('POST','/api/auth/2fa/reset',{token:r2.j.devToken,password:PW})).s,400);
  }finally{await x.app.close()}});

test('the lost-phone request reveals nothing without a valid ticket, and sends no link without a public address',async()=>{
  const x=await boot();try{await enrol(x);const l=(await x.call('POST','/api/auth/login',{email:ADM,password:PW})).j;
    assert.equal((await x.call('POST','/api/auth/2fa/lost',{ticket:'bad.ticket'})).s,401);
    const r=await x.call('POST','/api/auth/2fa/lost',{ticket:l.twofa.ticket});assert.equal(r.s,200);assert.equal(r.j.devToken,undefined);
  }finally{await x.app.close()}});
