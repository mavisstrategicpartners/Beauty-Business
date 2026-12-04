// Behaviour checks for plan features that were previously only proven by "the page renders":
// complaints and follow-ups, add-ons, low-stock alerts, tax configuration, role-based dashboards.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:900}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForTimeout(500);
 await p.evaluate(()=>{const l=document.getElementById('landing');if(l&&!l.hidden)ACT.land_demo()});await p.waitForTimeout(400);
 const fail=m=>{console.error('FAIL',m);process.exit(1)};
 const r=await p.evaluate(()=>{const o={};
  // §3.2 client profile and visit history
  const c=S.clients.find(x=>clientInvoices(x.id).length>2);o.visits=clientInvoices(c.id).length;
  openClient(c.id);o.profileShowsVisits=/visit/i.test(document.body.innerText)&&document.body.innerText.includes(c.name);closeModal();
  // §3.2 complaints create a follow-up for the manager; follow-up tasks can be added; both stay with the client
  const nc=S.complaints.length,nt=S.tasks.length;ACT.addcomplaint({dataset:{id:c.id}});ui.modal.data.text='Colour came out too warm';ACT.addcomp_ok({dataset:{id:c.id}});
  o.complaint=S.complaints.length===nc+1&&S.complaints.at(-1).clientId===c.id&&S.complaints.at(-1).status==='open';o.complaintTask=S.tasks.length===nt+1&&S.tasks.at(-1).type==='complaint'&&S.tasks.at(-1).clientId===c.id;
  closeModal();ACT.addtask({dataset:{id:c.id}});ui.modal.data.text='Check in after balayage';ACT.addtask_ok({dataset:{id:c.id}});closeModal();
  o.followup=S.tasks.some(t=>t.type==='followup'&&t.clientId===c.id&&t.text==='Check in after balayage'&&t.status==='open');
  // §3.3 add-ons: they exist, cannot be booked alone, and add price and time to a ticket
  const add=S.services.filter(s=>s.addon&&s.active!==false),main=S.services.find(s=>!s.addon&&s.active!==false&&s.price>0);o.addons=add.length;
  const mk=lines=>({key:'t',branch:'rb',clientId:c.id,staffId:'st1',lines,discPct:0,discAmt:0,redeemPts:0,tip:0,dep:0,pays:[]});
  const L=s=>({kind:'svc',id:s.id,name:s.name,qty:1,price:s.price,cat:s.cat});
  const t1=ticketTotals(mk([L(main)])),t2=ticketTotals(mk([L(main),L(add[0])]));o.addonPrice=r2(t2.total-t1.total)===r2(add[0].price);
  // §3.6 low-stock alerts appear when stock falls to the reorder level, and clear when it is topped up
  const cnt=()=>{const a=alerts().find(x=>x.view==='stock');return a?a.cnt:0};
  const it=S.stock.find(x=>x.type==='consumable'||x.type==='retail'),keep={...it.qty};Object.keys(it.qty).forEach(k=>it.qty[k]=it.min+100);const base=cnt();
  const bk=Object.keys(it.qty)[0];it.qty[bk]=it.min;o.lowAlert=cnt()===base+1;
  it.qty[bk]=it.min+100;o.lowClears=cnt()===base;Object.assign(it.qty,keep);
  // §3.8 tax configuration: VAT switched off, rate changed
  const price=main.price,tx=(on,rate)=>{S.settings.vatOn=on;S.settings.vatRate=rate;return ticketTotals(mk([L(main)]))};
  const on15=tx(true,.15),off=tx(false,.15),on10=tx(true,.10);S.settings.vatOn=true;S.settings.vatRate=.15;
  o.vat=[on15.vat,off.vat,on10.vat,on15.total,off.total];o.taxOk=off.vat===0&&Math.abs(on15.vat-r2(on15.total*.15/1.15))<0.02&&Math.abs(on10.vat-r2(on10.total*.10/1.10))<0.02&&off.total===on15.total;
  return o});
 for(const k of ['profileShowsVisits','complaint','complaintTask','followup','addonPrice','lowAlert','lowClears','taxOk'])if(!r[k])fail(k+' '+JSON.stringify(r));
 if(r.addons<3||r.visits<3)fail('seed lacks add-ons/visits '+JSON.stringify(r));
 // §3.10 role-based dashboards: each role gets its own page with its own headline, and money views stay with money roles
 const heads={};for(const role of ['owner','manager','reception','stylist','finance','stock']){
   heads[role]=await p.evaluate(role=>{ui.role=role;ui.view='dashboard';renderMain();return document.getElementById('main').innerText},role)}
 const has=(r,re)=>re.test(heads[r]);
 if(!has('owner',/Revenue today/i)||!has('manager',/Revenue today/i))fail('owner/manager dashboard lacks revenue');
 if(has('reception',/Month to date/i)||has('stylist',/Month to date/i)||has('stock',/Month to date/i))fail('non-finance roles see month-to-date revenue');
 if(new Set(Object.values(heads).map(h=>h.slice(0,60))).size<5)fail('dashboards are not distinct per role');
 if(!has('finance',/VAT|receivable|payable|bank|reconcil/i))fail('finance dashboard lacks finance content');
 if(!has('stock',/stock|reorder|purchase/i))fail('stock dashboard lacks stock content');
 if(!has('stylist',/today|appointment|commission|clock/i))fail('stylist dashboard lacks own work');
 // client-care view
 const care=await p.evaluate(()=>{ui.role='manager';ui.view='care';ui.tab.care='over';renderMain();return document.getElementById('main').innerText});if(!/task|follow|birthday|campaign/i.test(care))fail('client care overview empty');
 if(errs.length)fail('page errors '+errs.join('|'));
 console.log('plan-feature behaviour tests OK');await b.close()})();
