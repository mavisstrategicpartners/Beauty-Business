const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));await p.waitForTimeout(600);
 const r=await p.evaluate(()=>{
  const out={};
  const tb=trialBalance();out.tb=[tb.dr,tb.cr,tb.dr===tb.cr];
  const A=sum(ACCTS.filter(a=>a[2]==='asset'),a=>balance(a[0])),L=sum(ACCTS.filter(a=>a[2]==='liab'),a=>balance(a[0])),np=sumType(['rev'])-sumType(['cos','exp']),E=balance('3000')+np;
  out.bs=[r2(A),r2(L+E)];
  out.counts={appts:S.appts.length,inv:S.invoices.length,jr:S.journals.length,clients:S.clients.length};
  out.neg=ACCTS.filter(a=>['2200','2400','2100','1200','1100'].includes(a[0])).map(a=>a[0]+':'+balance(a[0]));
  // double booking
  const a0=S.appts.find(a=>a.date>TODAY&&a.type==='appt'&&isLive(a));
  const dup=createAppt({branch:a0.branch,date:a0.date,start:a0.start,staffId:a0.staffId,clientId:S.clients[30].id,lines:[{svcId:apptLines(a0)[0].id}]});
  out.doubleBook=dup.error?dup.error.kind+': '+dup.error.msg:'ALLOWED!';
  const sk=createAppt({branch:'rb',date:addD(TODAY,3),start:600,staffId:'st4',clientId:S.clients[30].id,lines:[{svcId:'sv_full'}]});out.skill=sk.error?.kind;
  const cl=createAppt({branch:'rb',date:addD(TODAY,1),start:300,staffId:'st1',clientId:S.clients[30].id,lines:[{svcId:'sv_cutl'}]});out.hours=cl.error?.kind;
  const lv=createAppt({branch:'rb',date:TODAY,start:700,staffId:'st5',clientId:S.clients[30].id,lines:[{svcId:'sv_lift'}]});out.leave=lv.error?.kind;
  // sunday
  let sun=TODAY;while(dow(sun)!==0)sun=addD(sun,1);out.sunday=createAppt({branch:'rb',date:sun,start:600,staffId:'st1',clientId:S.clients[30].id,lines:[{svcId:'sv_cutl'}]}).error?.kind;
  // checkout flow
  const q=S.appts.find(a=>a.date===TODAY&&a.status==='completed');
  if(q){const d=getDraft(q.id);d.pays=[{m:'card',amt:ticketTotals(d).due}];const stock0=JSON.stringify(S.stock.map(s=>s.qty));ui.sel.ticket=q.id;
    const inv=createInvoice(d);q.status='paid';out.inv=[inv.no,inv.total,inv.vat,inv.net,inv.status];out.stockChanged=stock0!==JSON.stringify(S.stock.map(s=>s.qty));
    const tb2=trialBalance();out.tbAfter=tb2.dr===tb2.cr;
    refundInvoice(inv,100,'card','test');const tb3=trialBalance();out.tbRefund=tb3.dr===tb3.cr;}
  else out.inv='no completed appt today';
  // payroll
  const pm=addM(monthOf(TODAY),-1);const rows=payroll(pm);out.payrollPosted=!!S.payruns[pm];out.payrollTotal=r2(sum(rows,x=>x.gross));
  const cur=payroll(monthOf(TODAY));postPayroll(monthOf(TODAY));const tb4=trialBalance();out.tbPayroll=tb4.dr===tb4.cr;
  out.alerts=alerts().map(a=>a.cnt+' '+a.text);
  out.dash={rev:rev(TODAY,TODAY,'all'),mtd:rev(TODAY.slice(0,8)+'01',TODAY,'all')};
  out.todayStatus=[...new Set(apptsOn(TODAY,'all').map(a=>a.status))];
  // dedupe
  const r1=runAutos(),r2_=runAutos();out.autos=[r1,r2_];
  // stock recon bank
  out.bank=S.statements.filter(l=>!l.rec).length;
  return out;
 });
 console.log(JSON.stringify(r,null,1));console.log(errs.join('\n')||'no page errors');
 await b.close();
})();
