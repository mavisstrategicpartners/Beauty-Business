// End-to-end: real server + real browser. Run: node tests/e2e-api.js
const {chromium}=require('playwright');const {createApp}=require('../server/server.js');
const assert=require('node:assert/strict');
(async()=>{
 const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,publicDir:require('path').join(__dirname,'../server/public')});await app.bootstrap();const port=await app.listen();const base='http://localhost:'+port;
 const b=await chromium.launch();const out=[];const ok=(n)=>{out.push('PASS '+n);console.log('PASS',n)};
 async function ctx(){const c=await b.newContext({viewport:{width:1440,height:900}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.errs=errs;return p}
 async function login(p,email,pw='Salon#2026'){await p.goto(base);await p.waitForSelector('#landing:not([hidden])');await p.click('#landing [data-a="land_login"]');await p.waitForSelector('#lg-e');await p.fill('#lg-e',email);await p.fill('#lg-p',pw);await p.click('#lf button[type=submit]');}
 // 1. owner signs in against the real backend
 const o=await ctx();await login(o,'naomi@ubuhle.example');await o.waitForFunction(()=>document.body.classList.contains('locked')===false,null,{timeout:8000});
 assert.equal(await o.evaluate(()=>API.on),true);assert.equal(await o.evaluate(()=>ui.role),'owner');assert.ok(await o.evaluate(()=>S.appts.length)>2000);ok('owner signs in via API, data loaded from the server');
 // 2. wrong password + no demo bypass
 const w=await ctx();await login(w,'naomi@ubuhle.example','wrong');await w.waitForSelector('.callout');assert.match(await w.textContent('#login'),/incorrect/i);ok('wrong password refused');
 // 3. an action in the UI is persisted by the server: complete a walk-in sale
 const inv0=await o.evaluate(()=>S.invoices.length);
 await o.evaluate(()=>{ui.sel.ticket='walkin';ui.tab.co='reg';go('checkout')});
 await o.evaluate(()=>{const d=getDraft('walkin');const s=S.services.find(x=>x.id==='sv_blow');d.clientId=S.clients[0].id;d.lines.push({kind:'svc',id:s.id,name:s.name,qty:1,price:priceFor(s,d.branch),cat:s.cat});d.pays=[{m:'card',amt:ticketTotals(d).due}];ACT.tk_final()});
 await o.waitForTimeout(1500);
 const inv1=await o.evaluate(()=>S.invoices.length);assert.equal(inv1,inv0+1);
 const on=await o.evaluate(()=>S.invoices.at(-1).no);
 const o2=await ctx();await login(o2,'naomi@ubuhle.example');await o2.waitForFunction(()=>!document.body.classList.contains('locked'));
 assert.equal(await o2.evaluate(n=>!!S.invoices.find(i=>i.no===n),on),true);ok('sale made in one browser is stored on the server and visible in another');
 // 4. server-allocated invoice numbers never collide between two devices
 const mk=(p)=>p.evaluate(()=>{ui.sel.ticket='walkin';const d=getDraft('walkin');const s=S.services.find(x=>x.id==='sv_cutg');d.lines.push({kind:'svc',id:s.id,name:s.name,qty:1,price:priceFor(s,d.branch),cat:s.cat});d.pays=[{m:'cash',amt:ticketTotals(d).due}];ACT.tk_final();return S.invoices.at(-1).no});
 const [n1,n2]=[await mk(o),await mk(o2)];assert.notEqual(n1,n2);ok('two devices get different invoice numbers ('+n1+', '+n2+')');
 await o.waitForTimeout(1500);await o2.waitForTimeout(1500);
 // 5. books balance on the server copy
 const tb=await o.evaluate(async()=>{const r=await (await fetch('/api/state',{headers:{Authorization:'Bearer '+API.token}})).json();let d=0,c=0;for(const j of r.state.journals)for(const l of j.lines){d+=l.dr;c+=l.cr}return [Math.round(d*100),Math.round(c*100)]});assert.equal(tb[0],tb[1]);ok('server ledger balances (Dr = Cr)');
 // 6. reception cannot see ledger or payroll and is limited to own branch
 const rc=await ctx();await login(rc,'nomsa@ubuhle.example');await rc.waitForFunction(()=>!document.body.classList.contains('locked'));
 const rr=await rc.evaluate(()=>({j:S.journals.length,p:Object.keys(S.payruns).length,br:[...new Set(S.appts.map(a=>a.branch))]}));assert.equal(rr.j,0);assert.equal(rr.p,0);assert.deepEqual(rr.br,['rb']);ok('reception: no ledger/payroll data, only own-branch bookings');
 // 7. reception can't call restricted endpoints directly
 const hit=await rc.evaluate(async()=>{const t=API.token;const h={Authorization:'Bearer '+t,'Content-Type':'application/json'};return [(await fetch('/api/users',{headers:h})).status,(await fetch('/api/admin/overview',{headers:h})).status,(await fetch('/api/export',{headers:h})).status,(await fetch('/api/state',{method:'PUT',headers:h,body:JSON.stringify({patches:{settings:{merge:{salon:'Hacked'}}}})})).status]});
 assert.deepEqual(hit,[403,403,403,403]);ok('reception blocked from users, admin, export and settings writes (403)');
 // 8. server refuses an unbalanced journal even if the browser is tampered with
 const bad=await o.evaluate(async()=>{const h={Authorization:'Bearer '+API.token,'Content-Type':'application/json'};const r=await fetch('/api/state',{method:'PUT',headers:h,body:JSON.stringify({patches:{journals:{up:[{id:'JX1',date:'2026-11-17',memo:'bad',src:'manual',lines:[{a:'1000',dr:100,cr:0},{a:'4000',dr:0,cr:90}]}],del:[]}}})});return [r.status,(await r.json()).errors[0].code]});
 assert.deepEqual(bad,[409,'journal_unbalanced']);ok('unbalanced journal rejected by the server (409)');
 // 9. server refuses a double booking
 const clash=await o.evaluate(async()=>{const a=S.appts.find(x=>x.status==='booked'&&x.type==='appt'&&x.date>=TODAY);const h={Authorization:'Bearer '+API.token,'Content-Type':'application/json'};
   const dup={...a,id:'A99999'};const r=await fetch('/api/state',{method:'PUT',headers:h,body:JSON.stringify({patches:{appts:{up:[dup],del:[]}}})});return [r.status,(await r.json()).errors[0].code]});
 assert.deepEqual(clash,[409,'booking_conflict']);ok('double booking rejected by the server');
 // 10. posted journals/invoices immutable
 const imm=await o.evaluate(async()=>{const j={...S.journals[0],memo:'edited'};const h={Authorization:'Bearer '+API.token,'Content-Type':'application/json'};const r=await fetch('/api/state',{method:'PUT',headers:h,body:JSON.stringify({patches:{journals:{up:[j],del:[]}}})});return [r.status,(await r.json()).errors[0].code]});
 assert.deepEqual(imm,[409,'journal_immutable']);ok('posted journals cannot be edited');
 // 11. admin console
 const ad=await ctx();await login(ad,'platform@beautybusiness.example');await ad.waitForFunction(()=>!document.body.classList.contains('locked'));await ad.waitForSelector('.kpi');
 assert.match(await ad.textContent('#main'),/Monthly recurring revenue/);ok('platform admin console loads real data');
 const adm1=await ad.evaluate(async()=>{const h={Authorization:'Bearer '+API.token};return (await fetch('/api/state',{headers:h})).status});assert.equal(adm1,403);ok('platform admin cannot read a salon\'s records (403)');
 // 12. owner user management + audit chain
 const ur=await o.evaluate(async()=>{const h={Authorization:'Bearer '+API.token,'Content-Type':'application/json'};const r=await fetch('/api/audit/verify',{headers:h});return r.json()});assert.equal(ur.ok,true);assert.ok(ur.checked>3);ok('audit chain verifies ('+ur.checked+' entries)');
 for(const p of [o,o2,rc,ad,w])assert.deepEqual(p.errs,[],'page errors: '+p.errs.join('|'));ok('no browser errors in any session');
 await b.close();await app.close();console.log('\n'+out.length+' checks passed');
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
