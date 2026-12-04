const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForSelector('#landing:not([hidden])');
 const lt=await p.innerText('#landing');for(const s of ['Everything the salon does, in one place.','What do we do?','Core Modules & What They Will Do','Proposed System Structure','User Roles & Access','Shared Foundation: Database • Authentication • Permissions • Notifications • Audit Logs • Backups','Business Owner','Platform Administrator'])if(!lt.includes(s)){console.error('landing missing:',s);process.exit(1)}
 await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#lf');
 await p.screenshot({path:'s_login.png'});
 await p.fill('#lg-e','naomi@ubuhle.example');await p.fill('#lg-p','wrong');await p.click('#lf button[type=submit]');
 console.log('bad:',(await p.innerText('#login .callout')).replace(/\n/g,' '));
 for(let i=0;i<4;i++){await p.fill('#lg-e','x@y.z');await p.fill('#lg-p','nope');await p.click('#lf button[type=submit]')}
 console.log('lock:',(await p.innerText('#login .callout')).replace(/\n/g,' '));
 await p.evaluate(()=>{auth.lockUntil=0});
 await p.click('[data-a="login_mode"][data-m="forgot"]');await p.fill('#lg-e','naomi@ubuhle.example');await p.click('#lf button[type=submit]');
 console.log('forgot:',(await p.innerText('#login .callout')).slice(0,60));
 await p.click('[data-a="login_mode"][data-m="in"]');
 await p.evaluate(()=>ACT.login_fill({dataset:{e:'thandi@ubuhle.example'}}));await p.click('#lf button[type=submit]');await p.waitForTimeout(300);
 console.log('stylist h1:',await p.innerText('h1'),'| login hidden:',await p.$eval('#login',e=>e.hidden));
 await p.click('[data-a="logout"]');await p.waitForSelector('#lf');console.log('signed out ok');
 await p.evaluate(()=>ACT.login_fill({dataset:{e:'naomi@ubuhle.example'}}));await p.click('#lf button[type=submit]');await p.waitForTimeout(300);
 const m=await b.newPage({viewport:{width:390,height:844}});await m.goto('file://'+require('path').resolve(__dirname,'../index.html'));await m.waitForSelector('#landing:not([hidden])');await m.click('#landing [data-a="land_login"]');await m.waitForSelector('#lf');await m.screenshot({path:'s_login_m.png'});
 console.log(errs.join('\n')||'no errors');await b.close();
})();
