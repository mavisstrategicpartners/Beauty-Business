const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
 const t0=Date.now();await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForSelector('#landing:not([hidden])');await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#login:not([hidden])');await p.evaluate(()=>enterApp(ACCOUNTS[0]));await p.waitForSelector('.kpi');console.log('boot ms',Date.now()-t0);
 let t=Date.now();await p.evaluate(()=>go('clients'));console.log('clients render ms',Date.now()-t);
 // UI booking flow
 await p.evaluate(()=>go('calendar'));
 await p.click('[data-a="newbook"]');
 await p.selectOption('#bk-client',{index:5});
 await p.selectOption('#bk-st','st1');
 await p.waitForTimeout(100);
 await p.click('.chipsel:has-text("Ladies Cut")');
 const msg1=await p.innerText('.modal .callout:last-of-type');console.log('callout:',msg1.replace(/\n/g,' ').slice(0,120));
 // force conflict: pick time of existing appt for st1 tomorrow
 const info=await p.evaluate(()=>{const a=S.appts.find(a=>a.staffId==='st1'&&a.date>TODAY&&a.type==='appt'&&isLive(a));return {d:a.date,s:a.start}});
 await p.fill('#bk-date',info.d);await p.selectOption('#bk-time',String(info.s));await p.waitForTimeout(100);
 console.log('conflict:',(await p.innerText('.modal .callout.bad')).replace(/\n/g,' ').slice(0,140));
 const dis=await p.$eval('[data-a="bk_ok"]',b=>b.disabled);console.log('create disabled on conflict:',dis);
 await p.click('[data-a="bk_use"]');await p.waitForTimeout(100);
 console.log('after next-free:',(await p.innerText('.modal .callout:last-of-type')).replace(/\n/g,' ').slice(0,80));
 const before=await p.evaluate(()=>S.appts.length);await p.click('[data-a="bk_ok"]');await p.waitForTimeout(200);
 console.log('appts +',await p.evaluate(()=>S.appts.length)-before);
 // POS via UI
 await p.evaluate(()=>{ui.tab.co='reg';go('checkout')});
 await p.click('[data-a="tk_sel"] >> nth=0');await p.click('[data-a="tk_pay"][data-m="card"]');
 await p.click('[data-a="tk_done"]');await p.waitForTimeout(200);
 console.log('receipt modal:',(await p.innerText('.modal-h')).replace(/\n/g,' '));
 const inv0=await p.evaluate(()=>S.invoices.length);
 // refund request as reception
 await p.click('[data-a="close"]');await p.selectOption('#role-sw','reception');
 await p.evaluate(()=>{ui.tab.co='inv';go('checkout')});await p.click('tbody tr.click >> nth=0');await p.click('[data-a="refund"]');await p.fill('#rf-w','test');await p.click('[data-a="refund_ok"]');
 console.log('approvals pending:',await p.evaluate(()=>S.approvals.filter(a=>a.status==='pending').length));
 await p.selectOption('#role-sw','owner');await p.evaluate(()=>go('dashboard'));
 await p.click('[data-a="approve"] >> nth=0');
 console.log('tb ok',await p.evaluate(()=>{const t=trialBalance();return t.dr===t.cr}));
 // drag drop reschedule
 await p.evaluate(()=>{ui.date=TODAY;go('calendar')});
 const ok=await p.evaluate(()=>{const a=S.appts.find(a=>a.date===TODAY&&a.status==='confirmed'&&a.staffId==='st1');if(!a)return 'none';const st=staffOf('st1');
   let tgt=null;for(let t=480;t<1000;t+=15){if(!findConflict({...a,start:t},a.id)){tgt=t;break}}return {id:a.id,tgt}});
 console.log('drag candidate',JSON.stringify(ok));
 // mobile
 const m=await b.newPage({viewport:{width:390,height:844}});await m.goto('file://'+require('path').resolve(__dirname,'../index.html'));await m.waitForSelector('#landing:not([hidden])');await m.click('#landing [data-a="land_login"]');await m.waitForSelector('#login:not([hidden])');await m.evaluate(()=>enterApp(ACCOUNTS[0]));
 await m.click('.hamb');await m.waitForTimeout(300);await m.selectOption('#role-sw-m','stylist');await m.waitForTimeout(200);
 console.log('mobile stylist view:',await m.$eval('h1',h=>h.innerText));
 console.log(errs.join('\n')||'no page errors');await b.close();
})();
