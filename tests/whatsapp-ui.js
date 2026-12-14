// Browser test: a salon owner connects its own WhatsApp number; staff get the Booksy-style chat button. Run: node tests/whatsapp-ui.js
const {chromium}=require('playwright');const {createApp}=require('../server/server.js');const assert=require('node:assert/strict');
(async()=>{
 const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,publicDir:require('path').join(__dirname,'../server/public')});await app.bootstrap();const port=await app.listen();const base='http://localhost:'+port;
 const realFetch=global.fetch;global.fetch=async(u,i)=>/graph\.facebook\.com/.test(String(u))?{ok:true,status:200,json:async()=>({display_phone_number:'+27 82 555 0101',verified_name:'WA Test Salon'})}:realFetch(u,i);
 const b=await chromium.launch();const ok=(n)=>console.log('PASS',n);const errs=[];
 const call=async(m,u,body,t)=>{const r=await realFetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>({}))}};
 const adm=(await call('POST','/api/auth/login',{email:'platform@beautybusiness.example',password:'Salon#2026'})).j.token;
 const c=(await call('POST','/api/admin/tenants',{name:'WA Test Salon',ownerName:'Wendy',ownerEmail:'wendy@wa.example',mode:'comped',plan:'Growth'},adm)).j;app.db.prepare('UPDATE users SET must_change=0').run();
 const pg=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(base);await pg.waitForSelector('#landing:not([hidden])');await pg.click('#landing [data-a="land_login"]');await pg.fill('#lg-e','wendy@wa.example');await pg.fill('#lg-p',c.ownerTemporaryPassword);await pg.click('#lf button[type=submit]');
 await pg.waitForFunction(()=>typeof API!=='undefined'&&API.on&&document.body.classList.contains('locked')===false,null,{timeout:8000});await pg.waitForFunction(()=>{const m=document.querySelector('#main');return m&&m.innerText.length>40});
 await pg.evaluate(()=>{ui.tab.su='int';go('setup')});await pg.waitForSelector('text=WhatsApp messages to your clients');
 assert.match(await pg.innerText('#main'),/WhatsApp is not connected yet/);assert.equal(await pg.locator('[data-a="wa_mode"][data-m="own"]').isDisabled(),true,'own number cannot be switched on before a test');ok('card shows not-connected and blocks own number until tested');
 await pg.locator('details summary').first().click();
 await pg.fill('#wa-ph','109876543210');await pg.fill('#wa-tk','EAAB'+'x'.repeat(60));await pg.fill('#wa-sc','a'.repeat(32));await pg.click('[data-a="wa_save"]');await pg.waitForSelector('text=Not tested yet');
 await pg.click('[data-a="wa_test"]');await pg.waitForSelector('text=Connection tested');ok('details saved and connection tested');
 await pg.click('[data-a="wa_mode"][data-m="own"]');await pg.waitForSelector('text=Sending from your own number: +27 82 555 0101');ok('owner switches to their own number');
 assert.ok(!(await pg.content()).includes('x'.repeat(60)),'token is never put back in the page');
 // Booksy-style chat button on the client card
 await pg.evaluate(()=>{S.clients.push({id:'CW1',name:'Thandi Nkosi',phone:'082 123 4567',email:'',bday:'',joined:TODAY,allergy:null,branch:S.branches?S.branches[0].id:'',src:'Online',w:1,consent:{popia:true,whatsapp:true,email:true,sms:true,marketing:true},ptsAdj:0});openClient('CW1')});
 await pg.waitForSelector('a:has-text("WhatsApp")');const href=await pg.locator('a:has-text("WhatsApp")').first().getAttribute('href');
 assert.match(href,/^https:\/\/wa\.me\/27821234567\?text=Hi%20Thandi%2C/);assert.match(decodeURIComponent(href),/WA Test Salon|it's/);ok('client card has a WhatsApp chat button with a ready-typed message');
 assert.deepEqual(errs,[],errs.join('\n'));await b.close();await app.close();console.log('whatsapp UI: all passed');
})().catch(e=>{console.error(e);process.exit(1)});
