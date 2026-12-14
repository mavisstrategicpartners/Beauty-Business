// Browser test of the subscription screens against a real server. Run: node tests/subscription-ui.js
const {chromium}=require('playwright');const {createApp}=require('../server/server.js');const assert=require('node:assert/strict');
(async()=>{
 const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,publicDir:require('path').join(__dirname,'../server/public')});await app.bootstrap();const port=await app.listen();const base='http://localhost:'+port;
 const b=await chromium.launch();const ok=(n)=>console.log('PASS',n);
 async function login(p,email,pw='Salon#2026'){await p.goto(base);await p.waitForSelector('#landing:not([hidden])');await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#lg-e');await p.fill('#lg-e',email);await p.fill('#lg-p',pw);await p.click('#lf button[type=submit]');}
 const call=async(m,u,body,t)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>({}))}};
 // platform admin creates a trial business; its owner subscribes through the simulated checkout
 const adm=(await call('POST','/api/auth/login',{email:'platform@beautybusiness.example',password:'Salon#2026'})).j.token;
 const c=(await call('POST','/api/admin/tenants',{name:'Browser Test Salon',ownerName:'Bea',ownerEmail:'bea@browser.example',mode:'trial'},adm)).j;
 app.db.prepare('UPDATE users SET must_change=0').run();
 const pg=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await login(pg,'bea@browser.example',c.ownerTemporaryPassword);
 await pg.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});
 await pg.waitForSelector('text=Free trial: 14 days left');ok('trial banner shows 14 days left');
 await pg.evaluate(()=>{ui.tab.su='sub';go('setup')});await pg.waitForSelector('text=Choose Growth');
 const t=await pg.innerText('#main');for(const s of ['Starter','Growth','Pro','R590','R1 490','R2 490','Users','of 3']) assert.ok(t.replace(/ /g,' ').includes(s),'missing '+s);ok('subscription page shows the three paid tiers, prices and usage');
 await pg.click('[data-a="sub_buy"][data-p="Growth"]');await pg.waitForURL(/\/pay\/sub\/sc_/);assert.match(await pg.innerText('body'),/Test subscription/);ok('checkout page opens');
 await pg.click('#ok');await pg.waitForURL(/subscribed=1/);ok('simulated payment returns to the app');
 await pg.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000}).catch(()=>{});
 const row=app.db.prepare('SELECT plan,status FROM subscriptions WHERE tenant_id=?').get(c.id);assert.deepEqual({...row},{plan:'Growth',status:'active'});ok('plan is Growth and active in the database');
 await pg.waitForFunction(()=>{const m=document.querySelector('#main');return m&&m.innerText.length>40});await pg.evaluate(()=>{delete ADM.c.sub;delete ADM.c.inv;ui.tab.su='sub';go('setup');renderMain()});await pg.waitForSelector('text=Edit invoice details');
 assert.match(await pg.innerText('#main'),/BB-\d{4}-000001/);ok('receipt appears under Subscription after payment');
 const [pop]=await Promise.all([pg.context().waitForEvent('page'),pg.click('[data-a="inv_view"]')]);await pop.waitForLoadState();assert.match(await pop.innerText('body'),/Receipt/);await pop.close();ok('receipt opens as a printable page');
 // the administrator's business list
 const a=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();a.on('pageerror',e=>errs.push(e.message));
 await login(a,'platform@beautybusiness.example');await a.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});
 await a.evaluate(()=>{ui.tab.ad='biz';go('platform')});await a.waitForSelector('text=Browser Test Salon');const bt=await a.innerText('#main');assert.match(bt,/pays by card/);assert.match(bt,/Make complimentary/);ok('administrator sees billing state and the complimentary action');
 await a.evaluate(()=>ACT.ad_new());await a.waitForSelector('#nb-p');assert.match(await a.innerText('#modal-root'),/Free 14-day trial/);ok('new-business form offers trial or complimentary only');
 assert.deepEqual(errs,[],errs.join('\n'));await b.close();await app.close();console.log('subscription UI: all passed');
})().catch(e=>{console.error(e);process.exit(1)});
