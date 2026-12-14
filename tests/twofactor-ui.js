// Browser test: admin two-factor enrolment and sign-in, cancel button, billing-lock screen. Run: node tests/twofactor-ui.js
const {chromium}=require('playwright');const {createApp}=require('../server/server.js');const assert=require('node:assert/strict');const T=require('../server/totp');const PF=require('../server/payfast');
(async()=>{
 const SEC='z'.repeat(48);
 const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,require2fa:true,secret:SEC,publicDir:require('path').join(__dirname,'../server/public')});await app.bootstrap();const port=await app.listen();const base='http://localhost:'+port;
 const b=await chromium.launch();const ok=(n)=>console.log('PASS',n);const errs=[];
 const call=async(m,u,body,t)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>({}))}};
 async function open(p){await p.goto(base);await p.waitForSelector('#landing:not([hidden])');await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#lg-e')}
 async function pwLogin(p,e,pw='Salon#2026'){await open(p);await p.fill('#lg-e',e);await p.fill('#lg-p',pw);await p.click('#lf button[type=submit]')}
 app.db.prepare('UPDATE users SET must_change=0').run();
 const mk=async()=>{const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();p.on('pageerror',e=>errs.push(e.message));return p};
 // --- administrator enrols
 const a=await mk();await pwLogin(a,'platform@beautybusiness.example');
 await a.waitForSelector('text=Protect this account');assert.ok(await a.locator('#login svg').count()>0,'QR drawn');ok('first sign-in forces two-factor set-up with a QR code');
 const secret=PF.unseal(SEC,app.db.prepare('SELECT secret FROM user_2fa').get().secret);
 await a.fill('#lg-c','000000');await a.click('#lf button[type=submit]');await a.waitForSelector('text=That code is not right');ok('wrong code refused');
 await a.fill('#lg-c',T.hotp(T.unb32(secret),T.stepOf()));await a.click('#lf button[type=submit]');
 await a.waitForSelector('text=Save your recovery codes');const codes=(await a.innerText('#rc')).split(/\s+/).filter(Boolean);assert.equal(codes.length,10);ok('10 recovery codes shown once');
 await a.click('[data-a="tf_done"]');await a.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});ok('administrator is in after saving the codes');
 // --- later sign-in asks for a code; a recovery code works
 const a2=await mk();await pwLogin(a2,'platform@beautybusiness.example');await a2.waitForSelector('text=Enter your code');
 await a2.fill('#lg-c',codes[0]);await a2.click('#lf button[type=submit]');await a2.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});ok('later sign-in asks for a code; a recovery code signs in');
 // --- owner: cancel button, then lapse and billing lock
 const adm=(await call('POST','/api/auth/login',{email:'platform@beautybusiness.example',password:'Salon#2026'})).j;
 const code=T.hotp(T.unb32(secret),T.stepOf()+1);const admTok=(await call('POST','/api/auth/2fa',{ticket:adm.twofa.ticket,code})).j.token;assert.ok(admTok);
 const c=(await call('POST','/api/admin/tenants',{name:'Cancel Salon',ownerName:'Cy',ownerEmail:'cy@cancel.example',mode:'trial'},admTok)).j;
 app.db.prepare('UPDATE users SET must_change=0').run();
 const o=await mk();await pwLogin(o,'cy@cancel.example',c.ownerTemporaryPassword);await o.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});
 await o.evaluate(()=>{ui.tab.su='sub';go('setup')});await o.waitForSelector('text=Choose Starter');assert.equal(await o.locator('[data-a="sub_cancel"]').count(),0,'no cancel while on trial');
 await o.click('[data-a="sub_buy"][data-p="Starter"]');await o.waitForURL(/\/pay\/sub\/sc_/);await o.click('#ok');await o.waitForURL(/subscribed=1/);
 await o.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});
 await o.waitForFunction(()=>{const m=document.querySelector('#main');return m&&m.innerText.length>40});await o.evaluate(()=>{delete ADM.c.sub;ui.tab.su='sub';go('setup');renderMain()});await o.waitForSelector('[data-a="sub_cancel"]',{timeout:6000}).catch(async e=>{console.log((await o.innerText('#main')).slice(0,900));throw e});
 await o.click('[data-a="sub_cancel"]');await o.waitForSelector('text=Cancel your subscription?');await o.click('[data-a="sub_cancel_ok"]');await o.waitForSelector('text=Your subscription is cancelled');ok('owner cancels inside the app and sees the end date');
 assert.equal(app.db.prepare('SELECT status FROM subscriptions WHERE tenant_id=?').get(c.id).status,'cancelled');
 app.jobs.billing(Date.now()+40*864e5);
 const o2=await mk();await pwLogin(o2,'cy@cancel.example',c.ownerTemporaryPassword);await o2.waitForSelector('text=Your subscription has lapsed');ok('lapsed owner lands on the billing screen');
 await o2.click('[data-a="sub_buy"][data-p="Growth"]');await o2.waitForURL(/\/pay\/sub\/sc_/);await o2.click('#ok');await o2.waitForURL(/subscribed=1/);
 await o2.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});ok('paying reopens the business');
 // --- an owner turns two-factor on from the Security panel, signs in with a code, and uses the lost-phone link
 const own=await mk();await pwLogin(own,'cy@cancel.example',c.ownerTemporaryPassword);await own.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});
 await own.click('button.hide-m[data-a="sec_open"]');await own.click('[data-a="sec_on"]');await own.waitForSelector('text=Scan with an authenticator app');
 const osec=PF.unseal(SEC,app.db.prepare("SELECT secret FROM user_2fa WHERE enabled=0").get().secret);
 await own.fill('[data-m="code"]',T.hotp(T.unb32(osec),T.stepOf()));await own.click('[data-a="sec_confirm"]');await own.waitForSelector('text=Save these recovery codes');ok('owner turns on two-factor from the Security panel');
 await own.click('[data-a="sec_done"]');await own.waitForSelector('text=Two-factor sign-in');assert.match(await own.innerText('#modal-root'),/On/);await own.click('[data-a="close"]');
 await own.click('[data-a="logout"]');await own.waitForSelector('#lg-e');await own.fill('#lg-e','cy@cancel.example');await own.fill('#lg-p',c.ownerTemporaryPassword);await own.click('#lf button[type=submit]');
 await own.waitForSelector('text=Enter your code');await own.click('[data-a="tf_lost"]');await own.waitForSelector('text=a link has been sent');ok('verify screen offers the lost-phone link');
 const msg=await own.innerText('#login');const tk=/tfreset=([\w-]+)/.exec(msg)[1];
 await own.goto(base+'/?tfreset='+tk);await own.waitForSelector('text=Remove two-factor');await own.fill('#lg-p','Wrong#Pass123');await own.click('#lf button[type=submit]');await own.waitForSelector('text=password is not right');
 await own.fill('#lg-p',c.ownerTemporaryPassword);await own.click('#lf button[type=submit]');await own.waitForSelector('text=Two-factor removed');assert.equal(app.db.prepare('SELECT COUNT(*) c FROM user_2fa WHERE enabled=1').get().c,1,'only the admin keeps it');ok('emailed link plus password removes two-factor');
 assert.deepEqual(errs,[],errs.join('\n'));await b.close();await app.close();console.log('two-factor UI: all passed');
})().catch(e=>{console.error(e);process.exit(1)});
