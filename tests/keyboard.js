const {chromium}=require('playwright');const assert=require('assert');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForSelector('#landing:not([hidden])');await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#login:not([hidden])');
 assert.ok(await p.$('a.skip-link[href="#main"]'),'skip link');assert.ok(await p.$('main#main[tabindex="-1"]'));
 await p.evaluate(()=>enterApp(ACCOUNTS[0]));await p.waitForSelector('.kpi');
 // dialog: focus moves in, Tab is trapped, Esc closes and returns focus
 await p.evaluate(()=>{ui.tab.sf='team';go('staff')});await p.waitForTimeout(100);
 await p.focus('[data-a="editstaff"]:not([data-id])');await p.keyboard.press('Enter');await p.waitForSelector('.modal');
 assert.ok(await p.evaluate(()=>!!document.activeElement.closest('.modal')),'focus inside dialog');
 const dlg=await p.evaluate(()=>{const d=document.querySelector('.modal');return [d.getAttribute('role'),d.getAttribute('aria-modal'),!!d.getAttribute('aria-label')]});assert.deepEqual(dlg,['dialog','true',true]);
 for(let i=0;i<80;i++){await p.keyboard.press('Tab');assert.ok(await p.evaluate(()=>!!document.activeElement.closest('.modal')),'Tab escaped the dialog at '+i)}
 for(let i=0;i<5;i++){await p.keyboard.press('Shift+Tab');assert.ok(await p.evaluate(()=>!!document.activeElement.closest('.modal')))}
 await p.keyboard.press('Escape');assert.ok(!(await p.$('.modal')));assert.equal(await p.evaluate(()=>document.activeElement.dataset.a),'editstaff','focus returned');
 // tabs: roving tabindex + arrow keys + aria-selected
 await p.evaluate(()=>{ui.tab.ac='ov';go('accounting')});await p.waitForTimeout(100);
 const t0=await p.evaluate(()=>[...document.querySelectorAll('[role=tab]')].map(x=>[x.getAttribute('aria-selected'),x.tabIndex]));assert.equal(t0.filter(x=>x[0]==='true').length,1);assert.equal(t0.filter(x=>x[1]===0).length,1);
 await p.focus('[role=tab][aria-selected=true]');await p.keyboard.press('ArrowRight');await p.waitForTimeout(150);
 assert.equal(await p.evaluate(()=>document.querySelector('[role=tab][aria-selected=true]')===document.activeElement),true);assert.notEqual(await p.evaluate(()=>ui.tab.ac),'ov');
 // calendar items are operable from the keyboard
 await p.evaluate(()=>go('calendar'));await p.waitForTimeout(200);
 const n=await p.evaluate(()=>[...document.querySelectorAll('#main [data-a]')].filter(e=>!/^(BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL|SUMMARY)$/.test(e.tagName)&&e.tabIndex<0&&e.dataset.a!=='colclick'&&!e.querySelector('button,a[href],input,select,textarea')).length);assert.equal(n,0,'every clickable element is keyboard reachable');
 const live=await p.evaluate(()=>document.getElementById('toasts').getAttribute('aria-live'));assert.equal(live,'polite');
 assert.equal(errs.length,0,errs.join('|'));console.log('keyboard tests OK');await b.close()})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
