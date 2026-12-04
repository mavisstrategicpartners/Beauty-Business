/* ============ operations: deposits, expenses, purchasing, messaging ============ */
function takeDeposit(a,method,date){
  if(a.depositPaid||!a.depositDue)return;
  post(date||TODAY,`Deposit – ${clientOf(a.clientId)?.name||''} (${a.id})`,[{a:payAcct(method),dr:a.depositDue,m:method},{a:'2200',cr:a.depositDue}],'deposit',a.id,a.branch);
  a.depositPaid=true;a.depM=method;
}
function cancelAppt(a,{keepDeposit,noShow,reason}){
  if(a.depositPaid&&a.depositDue){
    if(keepDeposit){post(TODAY,`Deposit retained – ${noShow?'no-show':'late cancellation'} (${a.id})`,[{a:'2200',dr:a.depositDue},{a:'4000',cr:r2(a.depositDue/(1+(S.settings.vatOn?S.settings.vatRate:0)))},{a:'2100',cr:r2(a.depositDue-a.depositDue/(1+(S.settings.vatOn?S.settings.vatRate:0)))}],'deposit',a.id,a.branch);a.depositKept=true}
    else{post(TODAY,`Deposit refunded – cancellation (${a.id})`,[{a:'2200',dr:a.depositDue},{a:payAcct(a.depM||'eft'),cr:a.depositDue,m:a.depM||'eft'}],'deposit',a.id,a.branch)}
    a.depositPaid=false;
  }
  a.status=noShow?'no_show':'cancelled';a.cancelReason=reason||'';
  log(noShow?'Marked no-show':'Cancelled booking',`${clientOf(a.clientId)?.name} · ${lblD(a.date)} ${tm(a.start)}${reason?' · '+reason:''}`);
  // offer to waitlist
}
function addExpense(e){
  const rate=S.settings.vatOn&&e.vat?S.settings.vatRate:0;
  const net=r2(e.amt/(1+rate)),vat=r2(e.amt-net);
  const credit=e.pay==='unpaid'?'2000':e.pay==='cash'?'1010':'1000';
  const j=post(e.date,`${e.payee}${e.note?' – '+e.note:''}`,[{a:e.acct,dr:net},{a:'1300',dr:vat},{a:credit,cr:e.amt,m:credit==='1000'?'eft':undefined}],'expense',e.ref||'',e.branch);
  const rec={id:nextId('EX',4),date:e.date,payee:e.payee,acct:e.acct,amt:e.amt,vat,pay:e.pay,branch:e.branch||'',jid:j.id,note:e.note||''};
  S.expenses.push(rec);
  if(e.pay==='unpaid')S.payables.push({id:nextId('BL',4),payee:e.payee,ref:e.ref||rec.id,date:e.date,due:e.due||addD(e.date,30),amt:e.amt,paid:false,exid:rec.id});
  return rec;
}
function payBill(b,method='eft'){
  post(TODAY,`Supplier payment – ${b.payee} ${b.ref}`,[{a:'2000',dr:b.amt},{a:payAcct(method),cr:b.amt,m:method}],'payment',b.ref,'');
  b.paid=true;b.paidOn=TODAY;log('Bill paid',`${b.payee} ${R2(b.amt)}`);
}
function createPO(branch,supId,lines){
  const po={id:'PO-'+String(nextId('PO',0)&&S.seq.PO).padStart(4,'0'),branch,supId,date:TODAY,status:'draft',lines,total:r2(sum(lines,l=>l.qty*l.cost))};
  S.pos.push(po);return po;
}
function receivePO(po){
  const rate=S.settings.vatOn?S.settings.vatRate:0, net=r2(sum(po.lines,l=>l.qty*l.cost)),vat=r2(net*rate);
  for(const l of po.lines){const it=stockOf(l.stockId);if(it)it.qty[po.branch]=r2((it.qty[po.branch]||0)+l.qty)}
  const sup=S.suppliers.find(s=>s.id===po.supId);
  post(TODAY,`Goods received ${po.id} – ${sup?.name}`,[{a:'1200',dr:net},{a:'1300',dr:vat},{a:'2000',cr:net+vat}],'purchase',po.id,po.branch);
  S.payables.push({id:nextId('BL',4),payee:sup?.name||'Supplier',ref:po.id,date:TODAY,due:addD(TODAY,30),amt:r2(net+vat),paid:false});
  po.status='received';po.receivedOn=TODAY;log('Goods received',`${po.id} · ${R2(net+vat)}`);
}
function adjustStock(it,branch,delta,reason){
  const before=it.qty[branch]||0, after=Math.max(0,r2(before+delta)), real=r2(after-before);
  it.qty[branch]=after;
  const val=r2(Math.abs(real)*it.cost);
  if(val>0&&reason!=='Transfer'){
    if(real<0)post(TODAY,`Stock ${reason.toLowerCase()} – ${it.name}`,[{a:'5000',dr:val},{a:'1200',cr:val}],'stock',it.id,branch);
    else post(TODAY,`Stock ${reason.toLowerCase()} – ${it.name}`,[{a:'1200',dr:val},{a:'5000',cr:val}],'stock',it.id,branch);
  }
  S.stockLog.unshift({date:TODAY,item:it.id,branch,delta:real,reason,by:ROLES[ui.role].who});
  log('Stock adjusted',`${it.name} @ ${brOf(branch).name}: ${real>0?'+':''}${real} (${reason})`);
}
function transferStock(it,from,to,qty){
  qty=Math.min(qty,it.qty[from]||0);if(qty<=0)return 0;
  it.qty[from]=r2(it.qty[from]-qty);it.qty[to]=r2((it.qty[to]||0)+qty);
  S.stockLog.unshift({date:TODAY,item:it.id,branch:from,delta:-qty,reason:'Transfer out → '+brOf(to).name,by:ROLES[ui.role].who});
  S.stockLog.unshift({date:TODAY,item:it.id,branch:to,delta:qty,reason:'Transfer in ← '+brOf(from).name,by:ROLES[ui.role].who});
  log('Stock transfer',`${qty} × ${it.name}: ${brOf(from).name} → ${brOf(to).name}`);return qty;
}
/* ---- messaging with duplicate prevention + consent ---- */
function fillTpl(t,c,a){
  const first=(c?.name||'').split(' ')[0];const svc=a?apptLines(a).map(s=>s.name).join(' + '):'';
  return t.replace(/\{first_name\}/g,first).replace(/\{salon\}/g,S.settings.salon).replace(/\{service\}/g,svc||'your visit').replace(/\{date\}/g,a?lblD(a.date):'').replace(/\{time\}/g,a?tm(a.start):'')
    .replace(/\{branch\}/g,a?brOf(a.branch).name:'').replace(/\{review_link\}/g,S.settings.reviewLink).replace(/\{stylist\}/g,a?(staffOf(a.staffId)?.name.split(' ')[0]||''):'');
}
function queueMsg({kind,client,appt,text,channel,force}){
  const ch=channel||'whatsapp', key=kind+'|'+(appt?appt.id:client.id)+'|'+(kind==='birthday'?TODAY.slice(0,4):'');
  if(!force&&S.msgs.some(m=>m.key===key))return {skipped:'duplicate'};
  const cons=client.consent||{};
  if(!cons.popia)return {skipped:'no consent'};
  if(ch==='whatsapp'&&!cons.whatsapp)return {skipped:'no WhatsApp consent'};
  if(ch==='email'&&!cons.email)return {skipped:'no email consent'};
  const isMk=/^(campaign|birthday|rebook|anniv)/.test(kind); if(isMk&&!cons.marketing)return {skipped:'no marketing consent'};
  const m={id:nextId('M',5),ts:Date.now(),clientId:client.id,channel:ch,kind,key,text,status:'queued',apptId:appt?.id};
  const h=[...m.id].reduce((t,c)=>t+c.charCodeAt(0),0);
  if(typeof __REAL_NOW!=='undefined'){/* server: the outbox/provider reports the real status */}else if(!client.phone||(h%29===0)){m.status='failed';m.err=ch==='whatsapp'?'Number not registered on WhatsApp':'Delivery failed'}else m.status=(h%3===0)?'read':'delivered';
  S.msgs.unshift(m);if(API.on&&!S._seeding)apiDeliver(m,client);return {msg:m};
}
function audience(seg,branch){
  return S.clients.filter(c=>{const st=clientStats(c.id);
    if(branch&&branch!=='all'&&c.branch!==branch)return false;
    if(seg==='all')return true;
    const s=segmentsOf(c,st);
    return seg==='vip'?s.includes('VIP'):seg==='risk'?s.includes('At risk'):seg==='new'?s.includes('New'):seg==='bday'?s.includes('Birthday soon'):seg==='colour'?clientInvoices(c.id).some(i=>i.lines.some(l=>l.cat==='colour')):true});
}
