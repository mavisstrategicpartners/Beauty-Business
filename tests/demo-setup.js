const {chromium}=require('playwright');const assert=require('assert');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForSelector('#landing:not([hidden])');await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#login:not([hidden])');
 await p.evaluate(()=>enterApp(ACCOUNTS[0]));await p.waitForSelector('.kpi');
 // add a third branch via the UI
 await p.evaluate(()=>{ui.tab.su='biz';go('setup')});
 await p.click('[data-a="editbranch"]:not([data-id])');
 await p.fill('#bm-n','Fourways');await p.fill('#bm-a','William Nicol Dr');await p.fill('#bm-p','5');
 await p.click('[data-a="br_ok"]');await p.waitForTimeout(150);
 let r=await p.evaluate(()=>({n:BRANCHES.length,saved:S.branchesCfg.list.length,fw:BRANCHES.find(b=>b.name==='Fourways'),sv:S.services.every(s=>s.branches.includes(BRANCHES[2].id))}));
 assert.equal(r.n,3);assert.equal(r.saved,3);assert.ok(r.sv);assert.ok(Math.abs(r.fw.priceAdj-1.05)<1e-9);
 // bad hours rejected
 await p.click(`[data-a="editbranch"][data-id="${r.fw.id}"]`);await p.fill('[data-m="o1"]','18:00');await p.fill('[data-m="c1"]','09:00');
 await p.click('[data-a="br_ok"]');assert.ok(await p.$('.modal'),'modal stays open on bad hours');await p.click('[data-a="close"]');
 // add staff to new branch, book them
 await p.evaluate(()=>{ui.tab.sf='team';go('staff')});
 await p.click('[data-a="editstaff"]:not([data-id])');
 await p.fill('#sm-n','Test Newhire');await p.fill('#sm-t','Stylist');await p.selectOption('#sm-b',r.fw.id);await p.check('[data-m="k_cut"]');
 await p.click('[data-a="st_ok"]');await p.waitForTimeout(150);
 const st=await p.evaluate(()=>S.staff.find(s=>s.name==='Test Newhire'));assert.ok(st&&st.skills.includes('cut')&&st.branch===r.fw.id);
 const slot=await p.evaluate(({id,sid})=>{const s=S.services.find(x=>x.skill==='cut'&&x.branches.includes(id));return !!nextAvailable(id,sid,[s.id],TODAY)},{id:r.fw.id,sid:st.id});assert.ok(slot,'new hire has bookable slots at the new branch');
 // switching all pages with 3 branches throws nothing
 for(const v of ['dashboard','calendar','clients','staff','stock','checkout','accounting','reports','payroll','care','packages','setup'])await p.evaluate(v=>{try{go(v)}catch(e){window.__e=(window.__e||'')+v+':'+e.message}},v);
 assert.ok(!(await p.evaluate(()=>window.__e)),await p.evaluate(()=>window.__e));
 // close branch
 await p.evaluate(({id})=>{ui.tab.su='biz';go('setup');window.confirm=()=>true},{id:r.fw.id});
 await p.evaluate(()=>{const s=S.staff.find(s=>s.name==='Test Newhire');ACT.st_off({dataset:{id:s.id}})});
 await p.evaluate(({id})=>ACT.br_off({dataset:{id}}),{id:r.fw.id});
 assert.equal(await p.evaluate(()=>BRANCHES.length),2);assert.equal(await p.evaluate(()=>BRANCHES_ALL.length),3);
 // preset
 await p.evaluate(()=>{window.confirm=()=>true;const n=S.services.length;ACT.bizpreset({dataset:{k:'barber'}});window.__d=S.services.length-n});
 assert.ok(await p.evaluate(()=>window.__d>=1&&S.settings.bizType==='barber'));
 console.log('setup tests OK',errs.join('|')||'no page errors');assert.equal(errs.length,0);await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
