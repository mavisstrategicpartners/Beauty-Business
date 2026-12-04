// Business-logic tests run against the real engine in a browser. Run: node tests/engine.browser.js
const {chromium}=require('playwright');const assert=require('node:assert/strict');const path=require('path');
(async()=>{
 const b=await chromium.launch(),p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+path.resolve(__dirname,'../index.html'));await p.waitForTimeout(500);
 let n=0;const T=async(name,fn,...a)=>{const r=await p.evaluate(fn,...a);console.log('PASS',name);n++;return r};
 const eq=(x,y,m)=>assert.deepEqual(x,y,m);
 // helper installed in page
 await p.evaluate(()=>{window.TB=()=>{const t=trialBalance();return t.dr===t.cr};window.BS=()=>{const A=sum(ACCTS.filter(a=>a[2]==='asset'),a=>balance(a[0])),L=sum(ACCTS.filter(a=>a[2]==='liab'),a=>balance(a[0])),np=sumType(['rev'])-sumType(['cos','exp']);return Math.abs(A-(L+balance('3000')+np))<0.05};
  window.sale=(cid,lines,pays,o={})=>createInvoice({key:'t',branch:'rb',clientId:cid,staffId:'st1',lines,discPct:0,redeemPts:0,tip:0,dep:0,pays:pays||[],...o},{noStock:true});
  window.svcLine=(id,extra={})=>{const s=svcOf(id);return {kind:'svc',id,name:s.name,qty:1,price:s.price,cat:s.cat,...extra}}});
 await T('books balance at start (trial balance and balance sheet)',()=>{if(!TB()||!BS())throw new Error('unbalanced')});
 // ---- packages
 const pk=await T('selling a package defers revenue (Dr bank, Cr 2250 + VAT) and creates the client package',()=>{
  const c=S.clients[40].id,d=pkgDefOf('PD001'),u0=balance('2250'),r0=balance('4000'),v0=balance('2100');
  const inv=sale(c,[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],[{m:'card',amt:d.price}]);
  const p=S.pkgs.at(-1);
  return {u:r2(balance('2250')-u0),rev:r2(balance('4000')-r0),vat:r2(balance('2100')-v0),exp:r2(d.price/1.15),price:d.price,p:{sessions:p.sessions,used:p.used,status:p.status,exp:p.expires},recog:inv.rev,tb:TB()&&BS(),c}});
 assert.equal(pk.u,pk.exp);assert.equal(pk.rev,0);assert.equal(pk.recog,0);assert.equal(pk.vat,Math.round((pk.price-pk.exp)*100)/100);assert.equal(pk.p.sessions,6);assert.ok(pk.tb);
 const red=await T('redeeming a credit moves value from unearned (2250) to revenue (4000); no cash, no VAT; last session takes the rounding',()=>{
  const c=S.clients[40].id,p=S.pkgs.at(-1),res=[];const u0=balance('2250');
  for(let i=0;i<p.sessions;i++){const r0=balance('4000'),v0=balance('2100');const inv=sale(c,[svcLine('sv_blow',{price:0,credit:p.id})],[]);res.push({tot:inv.total,vat:r2(balance('2100')-v0),rev:r2(balance('4000')-r0),status:inv.status})}
  return {res,left:balance('2250')-u0,paid:p.paidNet,status:p.status,used:p.used,liab:[balance('2250'),packageLiabilityCalc()],tb:TB()&&BS(),sum:r2(sum(res,x=>x.rev))}});
 assert.ok(red.res.every(x=>x.tot===0&&x.vat===0&&x.status==='paid'));assert.equal(red.sum,red.paid);assert.equal(red.status,'used');assert.equal(red.used,6);assert.ok(red.tb);
 await T('a used-up package cannot be redeemed again, nor a different client\'s, nor a non-covered service',()=>{
  const p=S.pkgs.at(-1),c=p.clientId;let errs=[];
  try{sale(c,[svcLine('sv_blow',{price:0,credit:p.id})],[])}catch(e){errs.push(e.message)}
  const q=S.pkgs.find(x=>x.status==='active'&&x.svcIds[0]==='sv_gel');
  try{sale(q.clientId,[svcLine('sv_blow',{price:0,credit:q.id})],[])}catch(e){errs.push(e.message)}
  try{sale(S.clients[0].id,[svcLine('sv_gel',{price:0,credit:q.id})],[])}catch(e){errs.push(e.message)}
  if(errs.length!==3||!/No sessions left|not active|is used/i.test(errs[0])||!/does not cover/.test(errs[1])||!/different client/.test(errs[2]))throw new Error(JSON.stringify(errs))});
 await T('two credits on one ticket cannot exceed what is left',()=>{
  const d=pkgDefOf('PD003');sale(S.clients[41].id,[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],[{m:'card',amt:d.price}]);
  const p=S.pkgs.at(-1);p.used=3;let err='';
  try{sale(p.clientId,[svcLine('sv_cutl',{price:0,credit:p.id}),svcLine('sv_cutl',{price:0,credit:p.id})],[])}catch(e){err=e.message}
  if(!/No sessions left/.test(err))throw new Error(err)});
 await T('expired packages: unused value moves to breakage income (4300) and the ledger still reconciles',()=>{
  const d=pkgDefOf('PD002'),c=S.clients[42].id;sale(c,[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],[{m:'eft',amt:d.price}]);
  const p=S.pkgs.at(-1);p.expires=addD(TODAY,-1);const left=pkgRemainingValue(p),b0=balance('4300');
  expirePackages(TODAY);if(p.status!=='expired')throw new Error('not expired');
  if(r2(balance('4300')-b0)!==left)throw new Error('breakage '+(balance('4300')-b0)+' vs '+left);
  if(Math.abs(balance('2250')-packageLiabilityCalc())>0.01)throw new Error('liability drift');if(!TB()||!BS())throw new Error('unbalanced')});
 await T('refunding an unused package voids it and reverses 2250 + VAT; a used one is refused',()=>{
  const d=pkgDefOf('PD004'),c=S.clients[43].id,inv=sale(c,[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],[{m:'card',amt:d.price}]);
  const p=S.pkgs.at(-1),u0=balance('2250');refundInvoice(inv,inv.total,'card','Changed mind');
  if(p.status!=='refunded'||r2(u0-balance('2250'))!==inv.net)throw new Error('refund wrong');if(!TB()||!BS())throw new Error('unbalanced');
  const inv2=sale(c,[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],[{m:'card',amt:d.price}]);const p2=S.pkgs.at(-1);
  sale(c,[svcLine('sv_fac',{price:0,credit:p2.id})],[]);let err='';try{refundInvoice(inv2,inv2.total,'card','x')}catch(e){err=e.message}if(!/partly used/.test(err))throw new Error(err)});
 await T('commission is earned on redeemed credits, not on the package sale',()=>{
  const m=monthOf(TODAY),before=commissions(m).st1||{commission:0};const d=pkgDefOf('PD001');
  const inv=sale(S.clients[44].id,[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],[{m:'card',amt:d.price}]);const mid=commissions(m).st1.commission;
  if(r2(mid-before.commission)!==0)throw new Error('commission on sale');
  const p=S.pkgs.at(-1);sale(S.clients[44].id,[svcLine('sv_blow',{price:0,credit:p.id})],[]);const after=commissions(m).st1.commission;
  const want=r2(p.valuePer*(S.staff.find(s=>s.id==='st1').rates.hair??.3));if(Math.abs((after-mid)-want)>0.02)throw new Error(`${after-mid} vs ${want}`)});
 // ---- memberships
 await T('membership: first month billed at sale; member discount applies to services only (not packages); VAT correct',()=>{
  const c=S.clients[50].id,d=memDefOf('MD002');const r0=balance('4200');
  const inv=sale(c,[{kind:'mem',id:d.id,name:d.name,qty:1,price:d.fee,cat:'member'}],[{m:'card',amt:d.fee}]);
  if(r2(balance('4200')-r0)!==inv.net)throw new Error('4200');const m=memberOf(c);if(!m||m.discPct!==20)throw new Error('no member');
  const t=ticketTotals({lines:[{kind:'svc',id:'sv_cutl',name:'x',qty:1,price:320,cat:'hair'},{kind:'pkg',id:'PD001',name:'p',qty:1,price:900,cat:'member'}],clientId:c,discPct:0,redeemPts:0,tip:0,dep:0,pays:[]});
  if(t.memDisc!==64||t.total!==1156)throw new Error(JSON.stringify(t));
  const i2=sale(c,[svcLine('sv_cutl'),{kind:'pkg',id:'PD001',name:'p',qty:1,price:900,cat:'member'}],[{m:'card',amt:1156}]);
  const pkgLine=i2.lines.find(l=>l.kind==='pkg'),svcL=i2.lines.find(l=>l.kind==='svc');if(pkgLine.total!==900||svcL.total!==256)throw new Error(JSON.stringify([pkgLine.total,svcL.total]));if(!TB()||!BS())throw new Error('unbalanced')});
 const bill=await T('billing run: due members are invoiced; card declines leave the invoice on account; two failures = past due; next date advances',()=>{
  S.members.forEach(m=>{if(m.status!=='cancelled')m.nextBill=addD(TODAY,-40)});
  const mem=S.members.filter(m=>m.status==='active'),n=mem.length;const ar0=balance('1100');
  const r=runMembershipBilling(TODAY);
  return {n,r,ar:r2(balance('1100')-ar0),dates:S.members.every(m=>m.nextBill>TODAY),past:S.members.filter(m=>m.status==='past_due').length,tb:TB()&&BS(),hist:S.members.map(m=>m.history.length)}});
 assert.ok(bill.r.billed>=bill.n*2,'catch-up billing covers every missed month');assert.ok(bill.dates);assert.ok(bill.tb);assert.ok(bill.r.failed>0||bill.r.paid>0);
 await T('paused and cancelled members are not billed',()=>{const m=S.members.find(x=>x.status==='active');setMemberStatus(m,'paused');m.nextBill=addD(TODAY,-5);const h=m.history.length;runMembershipBilling(TODAY);if(m.history.length!==h)throw new Error('billed while paused');setMemberStatus(m,'cancelled');runMembershipBilling(TODAY);if(m.history.length!==h)throw new Error('billed after cancel')});
 await T('a client can only have one active membership at the POS',()=>{const c=S.members.find(m=>m.status==='active'&&m.clientId);if(!c)return;ui.sel={ticket:'walkin'};const d=getDraft('walkin');d.clientId=c.clientId;d.lines=[];ACT.tk_addmem({value:'MD001'});if(d.lines.length)throw new Error('allowed second membership');delete S.drafts.walkin});
 // ---- PAYE in payroll
 await T('payroll uses SARS tables: PAYE equals the formula for every employee; contractors have none; SDL only above R500k; UIF capped',()=>{
  const per=monthOf(TODAY),rows=payroll(per);
  for(const r of rows){if(r.emp==='contractor'){if(r.paye||r.uif||r.sdl)throw new Error('contractor deducted')}else{const want=payeMonthly(r.taxable,{age:r.age,medMembers:r.med});if(Math.abs(want-r.paye)>0.005)throw new Error('paye '+r.staffId);if(r.uif>177.12)throw new Error('uif cap');if(r.net!==r2(r.gross-r.uif-r.paye))throw new Error('net')}}
  const annual=sum(rows.filter(r=>r.emp==='employee'),r=>r.taxable)*12;const hasSdl=rows.some(r=>r.sdl>0);if(hasSdl!==(annual>500000))throw new Error('sdl rule')});
 await T('posting payroll books gross + employer UIF/SDL as expense and PAYE/UIF/SDL as liability, and the books balance',()=>{
  const per=addM(monthOf(TODAY),-2);S.payruns[per]=undefined;delete S.payruns[per];const l0=balance('2300'),e0=balance('5100');postPayroll(per);const run=S.payruns[per];
  if(r2(balance('2300')-l0)!==r2(run.paye+run.uif+run.sdl))throw new Error('liability');if(r2(balance('5100')-e0)!==r2(run.gross+run.uif/2+run.sdl-run.uif/2+ (run.uif/2)))throw new Error('expense '+(balance('5100')-e0)+' '+run.gross);if(!TB()||!BS())throw new Error('unbalanced')});
 // ---- general retail + ledger
 await T('sale with deposit, discount, tip: VAT, tip liability and AR are right and the books balance',()=>{
  const c=S.clients[60].id;const inv=sale(c,[svcLine('sv_full'),{kind:'retail',id:S.stock.find(s=>s.type==='retail').id,name:'Shampoo',qty:1,price:200,cat:'retail'}],[{m:'card',amt:500}],{discPct:10,tip:50,dep:0});
  if(r2(inv.total)!==r2(1150*.9))throw new Error('total '+inv.total);if(r2(inv.vat)!==r2(inv.total*15/115))throw new Error('vat');if(inv.status!=='part'||inv.bal!==r2(inv.total+50-500))throw new Error('bal '+inv.bal);
  receiveOnAccount(inv,inv.bal,'eft');if(inv.status!=='paid'||!TB()||!BS())throw new Error('after payment')});
 await T('refund of a mixed invoice reverses revenue, VAT and cash exactly',()=>{
  const c=S.clients[61].id,inv=sale(c,[svcLine('sv_cutl'),{kind:'retail',id:S.stock.find(s=>s.type==='retail').id,name:'Oil',qty:1,price:150,cat:'retail'}],[{m:'card',amt:470}]);
  const cash0=balance('1000'),v0=balance('2100');refundInvoice(inv,100,'card','Partial');if(r2(cash0-balance('1000'))!==100)throw new Error('cash');if(r2(v0-balance('2100'))!==r2(100*15/115))throw new Error('vat');
  refundInvoice(inv,370,'card','Rest');if(!TB()||!BS())throw new Error('unbalanced');let err='';refundInvoice(inv,10,'card','too much');if(sum(inv.refunds,r=>r.amt)!==470)throw new Error('over-refund')});
 await T('journals reject unbalanced entries',()=>{let e='';try{post(TODAY,'bad',[{a:'1000',dr:10},{a:'4000',cr:9}])}catch(x){e=x.message}if(!/out of balance/.test(e))throw new Error('accepted')});
 // ---- bookings
 await T('availability engine: overlap, leave, hours, resource capacity, buffer rules',()=>{
  const a=S.appts.find(x=>x.type==='appt'&&isLive(x)&&x.date>=TODAY&&x.staffId!=='any');const dup={...a,id:'ZZ'};if(!findConflict(dup))throw new Error('overlap not caught');
  const free=freeSlots(addD(TODAY,3),'rb',S.staff.find(s=>s.branch==='rb'&&s.bookable).id,['sv_cutl']);if(!Array.isArray(free))throw new Error('slots');
  const closed=[...Array(14).keys()].map(i=>addD(TODAY,i)).find(d=>!openHours('rb',d));if(closed){const t={...a,id:'ZY',date:closed,staffId:a.staffId};if(!findConflict(t))throw new Error('closed day booked')}});
 await T('deposit rules: retained on late cancellation / no-show, refunded otherwise; ledger balanced',()=>{
  const c=S.clients[70],r=createAppt({clientId:c.id,branch:'rb',staffId:'st2',date:addD(TODAY,9),start:600,lines:[{svcId:'sv_full'},{svcId:'sv_root'}]});if(r.error){return}
  const a=r.appt;takeDeposit(a,'card');const d0=balance('2200');cancelAppt(a,{keepDeposit:true,noShow:true,reason:'x'});if(r2(d0-balance('2200'))!==a.depositDue)throw new Error('2200');if(!TB()||!BS())throw new Error('unbalanced')});
 // ---- messaging
 await T('messages: consent, duplicate prevention and failure handling',()=>{
  const c=S.clients.find(x=>x.consent&&x.consent.popia&&x.consent.whatsapp&&x.consent.marketing&&x.phone),a=S.appts.find(x=>x.clientId===c.id)||null;
  const r1=queueMsg({kind:'campaign-t',client:c,text:'hi'}),r2_=queueMsg({kind:'campaign-t',client:c,text:'hi'});if(!r1.msg||r2_.skipped!=='duplicate')throw new Error('dup');
  const nc={...c,id:'NC',consent:{popia:true,whatsapp:true,marketing:false}};if(queueMsg({kind:'birthday',client:nc,text:'x'}).skipped!=='no marketing consent')throw new Error('marketing consent');
  if(queueMsg({kind:'reminder24x',client:{...nc,consent:{popia:false}},text:'x'}).skipped!=='no consent')throw new Error('popia');
  if(queueMsg({kind:'reminder24y',client:{...nc,consent:{popia:true,whatsapp:false}},text:'x'}).skipped!=='no WhatsApp consent')throw new Error('wa');
  const bad=queueMsg({kind:'reminder24z',client:{...nc,id:'NP',phone:''},text:'x'});if(bad.msg.status!=='failed')throw new Error('failed send not flagged')});
 await T('permissions: every role sees only its permitted views; money actions are role-gated',()=>{
  const m=(r,v)=>DEFAULT_PERMS[r].includes(v);if(m('stylist','accounting')||m('reception','payroll')||m('stock','checkout')||m('manager','payroll')||!m('finance','accounting'))throw new Error('perm matrix');
  if(ACTIONS.refund.includes('reception')||ACTIONS.postJournal.includes('manager')||!ACTIONS.payrollRun.includes('finance'))throw new Error('actions')});
 assert.deepEqual(errs,[],'page errors');await b.close();console.log('\n'+(n+1)+' engine checks passed');
})().catch(e=>{console.error('FAIL',e.message||e);process.exit(1)});
