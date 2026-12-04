// Drill-down reporting: every figure opens the records behind it and the total equals the figure clicked.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:900}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForTimeout(500);
 await p.evaluate(()=>{const l=document.getElementById('landing');if(l&&!l.hidden)ACT.land_demo()});await p.waitForTimeout(400);
 const fail=m=>{console.error('FAIL',m);process.exit(1)};
 // 1. totals reconcile with the report's own figures over several periods and branches
 const rec=await p.evaluate(()=>{const out=[];const t=TODAY;
  for(const days of [7,30,90])for(const br of ['all','rb',...(BRANCHES[1]?[BRANCHES[1].id]:[])]){
   const from=addD(t,-(days-1)),inv=invsIn(from,t,br),d=(kind,key='')=>drillRows({kind,key,from,to:t,b:br});
   const R1=r2(sum(inv,netOf)),cat=byCat(from,t,br),checks=[];
   checks.push(['rev',d('rev').total,R1]);checks.push(['visits',d('visits').total,inv.length]);
   checks.push(['avg',d('avg').avg,inv.length?r2(sum(inv,i=>i.total)/inv.length):null]);
   for(const c of CATS)if(cat[c.id])checks.push(['cat '+c.id,d('cat',c.id).total,r2(cat[c.id])]);
   for(const s of practitioners(br)){const si=inv.filter(i=>i.staffId===s.id);checks.push(['staff '+s.id,d('staff',s.id).total,r2(sum(si,netOf))])}
   const pm={cash:0,card:0,eft:0};inv.forEach(i=>i.pays.forEach(x=>{if(pm[x.m]!=null)pm[x.m]+=x.amt}));for(const m in pm)checks.push(['pay '+m,d('pay',m).total,r2(pm[m])]);
   const svc={};inv.forEach(i=>i.lines.filter(l=>l.kind==='svc').forEach(l=>{svc[l.name]=(svc[l.name]||0)+lrev(l)}));for(const [n,v] of Object.entries(svc).slice(0,6))checks.push(['svc '+n,d('svc',n).total,r2(v)]);
   const uc=uniq(inv.map(i=>i.clientId).filter(Boolean)).filter(c=>clientInvoices(c).some(i=>i.date<from)).length;checks.push(['ret',d('ret').count,uc]);
   for(const [k,a,e] of checks)out.push({days,br,k,a,e,ok:Math.abs((a??0)-(e??0))<0.011});}
  return out});
 const bad=rec.filter(r=>!r.ok);if(bad.length)fail('totals differ from the report: '+JSON.stringify(bad.slice(0,5)));
 if(rec.length<60)fail('too few checks ran: '+rec.length);
 // 2. through the real interface: click the Revenue tile, see the modal, the total equals the tile
 await p.evaluate(()=>{ui.role='owner';ui.view='reports';ui.f.rr='30';renderMain()});await p.waitForTimeout(200);
 const tile=await p.$eval('#main .kpi[data-a=drill] .v',e=>e.textContent.trim());
 await p.click('#main .kpi[data-a=drill]');await p.waitForTimeout(250);
 const m=await p.$eval('.modal,[role=dialog]',e=>e.innerText);
 const tot=null;
 if(!/Revenue/i.test(m)||!/Total \(\d+ invoice/i.test(m))fail('modal content: '+m.slice(0,200));
 if(!m.replace(/\s/g,'').includes(tile.replace(/\s/g,'')))fail(`tile ${tile} not found in modal total`);
 // the first invoice opens
 await p.click('[role=dialog] tbody .linkbtn');await p.waitForTimeout(250);if(!(await p.evaluate(()=>/Invoice|Receipt|Paid/i.test(document.body.innerText))))fail('invoice did not open');
 await p.keyboard.press('Escape');await p.waitForTimeout(150);
 // 3. keyboard: tile activates with Enter; category, practitioner and payment links work
 await p.evaluate(()=>{ui.view='reports';renderMain()});await p.waitForTimeout(150);
 await p.focus('#main .kpi[data-a=drill]');await p.keyboard.press('Enter');await p.waitForTimeout(250);if(!(await p.$('[role=dialog]')))fail('Enter did not open the drill-down');
 if(process.env.AXE){await p.evaluate(require('fs').readFileSync(process.env.AXE,'utf8'));const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa'],rules:{'html-has-lang':{enabled:false}}})).violations.map(x=>x.id+':'+x.nodes.length));if(v.length)fail('accessibility: '+v.join(','))}
 await p.keyboard.press('Escape');await p.waitForTimeout(150);
 for(const sel of ['#main .card .linkbtn[data-kind=cat]','#main table .linkbtn[data-kind=staff]','#main .linkbtn[data-kind=pay]','#main .linkbtn[data-kind=svc]']){
   const ok=await p.evaluate(s=>{const e=document.querySelector(s);if(!e)return 'missing';e.click();const r=!!document.querySelector('[role=dialog]');closeModal();return r?'ok':'no dialog'},sel);if(ok!=='ok')fail(sel+': '+ok)}
 // 4. dashboard tiles
 await p.evaluate(()=>{ui.view='dashboard';renderMain()});await p.waitForTimeout(200);
 const n=await p.$$eval('#main .kpi[data-a=drill]',e=>e.length);if(n<2)fail('dashboard tiles not drillable: '+n);
 if(errs.length)fail('page errors '+errs.join('|'));
 console.log(`drill-down tests OK (${rec.length} reconciliations)`);await b.close()})();
