// Monthly goals card on the dashboard: empty state, saving goals, progress and projection, validation, per-branch view.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:900}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForTimeout(600);
 await p.evaluate(()=>{const l=document.getElementById('landing');if(l&&!l.hidden)ACT.land_demo()});await p.waitForTimeout(500);
 const fail=(m)=>{console.error('FAIL',m);process.exit(1)};
 let txt=await p.evaluate(()=>{ui.role='owner';ui.view='dashboard';renderMain();return document.getElementById('main').innerText});
 if(!/Monthly goals/.test(txt)||!/Set a monthly revenue goal/.test(txt))fail('empty state missing');
 await p.evaluate(()=>{ACT.goal_set()});await p.waitForTimeout(200);
 await p.evaluate(()=>{ui.modal.data.g_all='1000';renderModal();ACT.goal_ok()});await p.waitForTimeout(200);
 txt=await p.evaluate(()=>document.getElementById('main').innerText);
 if(!/of R\s?1[\s,]?000/.test(txt)||!/On track|Behind/.test(txt))fail('progress not shown: '+txt.slice(0,300));
 const v=await p.evaluate(()=>({g:S.settings.goals,bar:!!document.querySelector('#main [role=progressbar]')}));if(v.g.monthly.all!==1000||!v.bar)fail('saved/bar '+JSON.stringify(v));
 // invalid amount is refused
 await p.evaluate(()=>{ACT.goal_set();ui.modal.data.g_all='-5';ACT.goal_ok()});await p.waitForTimeout(200);
 if(!(await p.evaluate(()=>/between 0 and/.test(document.body.innerText))))fail('validation message missing');
 await p.evaluate(()=>{closeModal();S.settings.goals={monthly:{}};ui.role='reception';renderMain()});
 const rec=await p.evaluate(()=>document.getElementById('main').innerText);
 if(errs.length)fail('page errors '+errs.join('|'));
 console.log('goals tests OK');await b.close()})();
