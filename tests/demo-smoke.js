const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.evaluate(()=>enterApp(ACCOUNTS[0]));await p.waitForTimeout(500);
 const roles=['owner','manager','reception','stylist','finance','stock','admin'];
 for(const r of roles){
  await p.selectOption('#role-sw',r);await p.waitForTimeout(150);
  const views=await p.$$eval('.nav a',as=>as.map(a=>a.dataset.v));
  for(const v of views){await p.evaluate(v=>go(v),v);await p.waitForTimeout(60);
    const bad=await p.$eval('#main',m=>m.innerText.includes('Something went wrong')?m.innerText.slice(0,400):'');
    if(bad)errs.push(`RENDER ${r}/${v}: ${bad}`);
    // tabs
    const tabs=await p.$$eval('#main .tabs button',bs=>bs.map(x=>x.dataset.v+'|'+x.dataset.k));
    for(const t of tabs){const [id,k]=t.split('|');await p.evaluate(([k,id])=>{ui.tab[k]=id;renderMain()},[k,id]);
      const bad2=await p.$eval('#main',m=>m.innerText.includes('Something went wrong')?m.innerText.slice(0,500):'');if(bad2)errs.push(`RENDER ${r}/${v}/${id}: ${bad2}`)}
    await p.evaluate(()=>{ui.tab={};renderMain()});
  }
 }
 console.log(errs.length?errs.join('\n'):'NO ERRORS');
 await b.close();
})();
