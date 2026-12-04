// Accessibility scan (axe-core, WCAG 2.1 A/AA) of every screen, every role, light and dark.
// Setup once: npm i axe-core   Run: node tests/a11y.js
const {chromium}=require('playwright');const path=require('path'),fs=require('fs');
const axePath=process.env.AXE||require.resolve('axe-core/axe.min.js');
(async()=>{
 const b=await chromium.launch();const found={};let screens=0;
 for(const theme of ['light','dark'])for(const role of ['owner','manager','reception','stylist','finance','stock','admin']){
  const p=await b.newPage({viewport:{width:1366,height:900}});await p.addInitScript(t=>{try{localStorage.setItem('bb.theme',t)}catch(e){}},theme);
  await p.goto('file://'+path.resolve(__dirname,'../index.html'));await p.waitForTimeout(400);await p.addScriptTag({path:axePath});
  await p.evaluate(r=>{enterApp(ACCOUNTS.find(a=>a.role===r))},role);
  const views=await p.evaluate(()=>S.perms[ui.role].slice());
  for(const v of views){
   const tabsList=await p.evaluate(v=>{ui.view=v;ui.tab={};renderRail();renderMain();return [...document.querySelectorAll('#main [role=tab]')].map(t=>t.dataset.v)},v);
   for(const t of [null,...tabsList]){
    if(t){await p.evaluate(([v,t])=>{const k=document.querySelector('#main [role=tab][data-v="'+t+'"]').dataset.k;ui.tab[k]=t;renderMain()},[v,t])}
    await p.waitForTimeout(40);const r=await p.evaluate(async()=>{const x=await axe.run('#main',{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa'],resultTypes:['violations']});return x.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,ex:v.nodes[0].target.join(' ')+' | '+v.nodes[0].html.slice(0,110)}))});
    screens++;for(const x of r){const k=x.id+'|'+theme;(found[k]=found[k]||{...x,where:new Set(),count:0}).where.add(role+':'+v+(t?'/'+t:''));found[k].count+=x.n}
   }
  }
  await p.close();
 }
 // front page, light and dark
 for(const scheme of ['light','dark']){const q=await b.newPage({colorScheme:scheme,viewport:{width:1280,height:800}});await q.goto('file://'+path.resolve(__dirname,'../index.html'));await q.waitForSelector('#landing:not([hidden])');await q.addScriptTag({path:axePath});const r=await q.evaluate(()=>axe.run('#landing',{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']}).then(x=>x.violations.map(v=>v.id+':'+v.nodes.length)));console.log('front page ('+scheme+') violations:',r.length?r.join(','):0);if(r.length)process.exitCode=1;await q.close()}
 // top bar + login
 const p=await b.newPage();await p.goto('file://'+path.resolve(__dirname,'../index.html'));await p.waitForTimeout(400);await p.addScriptTag({path:axePath});
 const lg=await p.evaluate(async()=>{showLogin('in');const x=await axe.run('#login',{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']});return x.violations.map(v=>({id:v.id,n:v.nodes.length,ex:v.nodes[0].html.slice(0,100)}))});
 const rows=Object.values(found).sort((a,b)=>b.count-a.count);
 console.log('screens scanned:',screens,'| distinct issues:',rows.length,'| login issues:',lg.length);
 for(const r of rows)console.log(`${r.impact.toUpperCase().padEnd(9)} ${r.id} x${r.count} (${[...r.where].slice(0,3).join(', ')}${r.where.size>3?' +'+(r.where.size-3):''})\n    ${r.help}\n    e.g. ${r.ex}`);
 for(const r of lg)console.log('LOGIN',r.id,r.n,r.ex);
 fs.writeFileSync(path.resolve(__dirname,'a11y-report.json'),JSON.stringify({rows:rows.map(r=>({...r,where:[...r.where]})),login:lg},null,1));
 await b.close();process.exit(rows.some(r=>r.impact==='critical'||r.impact==='serious')||lg.length?1:0);
})();
