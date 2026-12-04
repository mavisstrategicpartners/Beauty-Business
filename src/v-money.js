/* ============ Checkout, invoices & payments ============ */
function getDraft(key){
  if(S.drafts[key])return S.drafts[key];
  let d;
  if(key==='walkin'){const b=effBranch()!=='all'?effBranch():homeBranch();d={key,apptId:null,clientId:'',branch:b,staffId:practitioners(b)[0].id,lines:[],discPct:0,redeemPts:0,tip:0,pays:[],dep:0}}
  else{const a=apptOf(key);d={key,apptId:a.id,clientId:a.clientId,branch:a.branch,staffId:a.staffId,assistId:a.assistId,assistPct:a.assistPct,lines:apptLines(a).map(s=>({kind:'svc',id:s.id,name:s.name,qty:1,price:priceFor(s,a.branch),cat:s.cat})),discPct:0,redeemPts:0,tip:0,pays:[],dep:a.depositPaid?a.depositDue:0}}
  return S.drafts[key]=d;
}
function readyAppts(){
  const b=effBranch();
  return S.appts.filter(a=>a.type!=='block'&&a.date<=TODAY&&['checked_in','in_service','completed'].includes(a.status)&&(b==='all'||a.branch===b)).sort((x,y)=>x.start-y.start);
}
function viewCheckout(){
  const t=tabOf('co','reg'),ap=S.approvals.filter(a=>a.status==='pending').length;
  const items=[['reg','Register'],['inv','Invoices'],['appr',`Approvals${ap?` (${ap})`:''}`],['eod','End of day']];
  return pageH('Checkout, Invoices & Payments',`${brLabel()} · prices include ${S.settings.vatOn?Math.round(S.settings.vatRate*100)+'% VAT':'no VAT'}`,btn('Walk-in sale','walkin',{c:'pri',i:'plus'}))+tabs('co',ui.role==='finance'?items.slice(1):items,ui.role==='finance'&&t==='reg'?'inv':t)+((ui.role==='finance'&&t==='reg')?coInvoices():t==='reg'?coRegister():t==='inv'?coInvoices():t==='appr'?coApprovals():coEod());
}
ACT.walkin=()=>{ui.tab.co='reg';ui.sel.ticket='walkin';go('checkout')};
function coRegister(){
  const q=readyAppts(),key=ui.sel.ticket,walk=S.drafts.walkin;
  const sel=key&&(key==='walkin'||apptOf(key))&&(key==='walkin'||['checked_in','in_service','completed'].includes(apptOf(key).status))?key:null;
  const list=`<div class="stack">${card('Ready to pay',q.length||walk?(walk?`<div class="list-i" style="cursor:pointer" data-a="tk_sel" data-id="walkin"><div class="grow"><b>Walk-in sale</b><span class="xs muted">${walk.lines.length} items</span></div>${pill('Open','acc')}</div>`:'')+q.map(a=>`<div class="list-i ${sel===a.id?'':''}" style="cursor:pointer;${sel===a.id?'background:var(--accent-soft);margin:0 -16px;padding:9px 16px':''}" data-a="tk_sel" data-id="${a.id}">${stAv(staffOf(a.staffId),'sm')}<div class="grow"><b>${esc(clientOf(a.clientId).name)}</b><span class="xs muted">${esc(apptLines(a).map(s=>s.name).join(' + '))}</span></div><div style="text-align:right">${statusPill(a.status)}<div class="xs muted num">${R(apptPrice(a))}</div></div></div>`).join(''):empty('No clients waiting. Complete a service in the calendar or start a walk-in sale.'))}</div>`;
  return `<div class="grid" style="grid-template-columns:minmax(260px,1fr) minmax(0,2fr)">${list}${sel?pos(sel):card('Point of sale',empty('Select a client on the left, or start a walk-in sale.'))}</div>`;
}
ACT.tk_sel=el=>{ui.sel.ticket=el.dataset.id;getDraft(el.dataset.id);renderMain()};
function pos(key){
  const d=getDraft(key),tt=ticketTotals(d),c=d.clientId?clientOf(d.clientId):null,st=c?clientStats(c.id):null;
  const lim=S.settings.discLimit,discOK=pct=>pct<=lim||can('discountBig')||(S.approvedDisc||[]).some(x=>x.clientId===d.clientId&&x.pct>=pct);
  const aller=c&&c.allergy;
  return `<section class="card sticky-pay"><div class="card-h"><div><h3>${c?esc(c.name):'Walk-in sale'}</h3><small>${brOf(d.branch).name} · ${esc(staffOf(d.staffId).name)}${d.apptId?` · ${d.apptId}`:''}</small></div>${d.apptId?'':`<div class="row">${field('',`<select class="select" id="tk-cl" data-a-change="tk_client"><option value="">No client record</option>${opts(S.clients.map(x=>[x.id,x.name]),d.clientId)}</select>`)}${field('',`<select class="select" id="tk-st" data-a-change="tk_staff">${opts(practitioners(d.branch).map(s=>[s.id,s.name]),d.staffId)}</select>`)}</div>`}</div><div class="card-b">
  ${d.lines.map((l,i)=>`<div class="ticket-line"><div><b>${esc(l.name)}</b><div class="xs muted">${l.kind==='retail'?'Retail':l.credit?'Paid with package credit':catOf(l.cat).name}</div></div><b class="num">${l.credit?'Credit':R(l.price*l.qty)}</b><button class="icon-btn" style="width:28px;height:28px" data-a="tk_rm" data-i="${i}" aria-label="Remove">${ico('x')}</button></div>`).join('')||'<div class="muted sm" style="padding:8px 0">Add a service or product to begin.</div>'}
  <div class="row" style="margin:10px 0"><select class="select" style="flex:1;min-width:150px" id="tk-addsvc" data-a-change="tk_addsvc"><option value="">+ Add service…</option>${S.services.filter(s=>s.active&&s.branches.includes(d.branch)).map(s=>`<option value="${s.id}">${esc(s.name)} · ${R(priceFor(s,d.branch))}</option>`).join('')}</select><select class="select" style="flex:1;min-width:150px" id="tk-addret" data-a-change="tk_addret"><option value="">+ Add product…</option>${S.stock.filter(s=>s.type==='retail').map(s=>`<option value="${s.id}" ${(s.qty[d.branch]||0)<=0?'disabled':''}>${esc(s.name)} · ${R(s.price)}${(s.qty[d.branch]||0)<=0?' (out)':''}</option>`).join('')}</select></div>
  ${d.clientId?`<div class="row" style="margin-bottom:10px"><select class="select" style="flex:1;min-width:150px" id="tk-addpkg" data-a-change="tk_addpkg"><option value="">+ Sell package…</option>${S.pkgDefs.filter(p=>p.active).map(p=>`<option value="${p.id}">${esc(p.name)} · ${R(p.price)}</option>`).join('')}</select><select class="select" style="flex:1;min-width:150px" id="tk-addmem" data-a-change="tk_addmem"><option value="">+ Start membership…</option>${S.memDefs.filter(m=>m.active).map(m=>`<option value="${m.id}">${esc(m.name)} · ${R(m.fee)}/mo</option>`).join('')}</select></div>`:''}${posPackagePanel(d)}
  <div class="divider"></div>
  <div class="lbl" style="margin-bottom:6px">Discount</div><div class="chips">${[0,5,10,15,25].map(p=>`<button class="chipsel ${d.discPct===p?'on':''}" data-a="tk_disc" data-p="${p}">${p?p+'%':'None'}${p>lim&&!discOK(p)?' 🔒':''}</button>`).join('')}</div>
  ${d.discPct>lim&&!discOK(d.discPct)?'':''}
  ${st&&st.pts>=100?`<div class="row" style="margin-top:10px"><span class="sm">Loyalty: <b>${st.pts}</b> pts available</span><button class="btn sm" data-a="tk_redeem" data-n="100" ${(d.redeemPts+100)>st.pts?'disabled':''}>Redeem 100 (${R(S.settings.redeemPer100)})</button>${d.redeemPts?`<span class="pill acc">${d.redeemPts} pts used</span><button class="btn sm ghost" data-a="tk_redeem" data-n="-${d.redeemPts}">Clear</button>`:''}</div>`:''}
  <div class="lbl" style="margin:12px 0 6px">Tip for ${esc(staffOf(d.staffId).name.split(' ')[0])}</div><div class="chips">${[0,20,50,100].map(p=>`<button class="chipsel ${d.tip===p?'on':''}" data-a="tk_tip" data-p="${p}">${p?R(p):'No tip'}</button>`).join('')}</div>
  <div class="divider"></div>
  <div class="kv"><span class="muted">Subtotal</span><span class="num">${R2(tt.gross)}</span></div>${tt.disc?`<div class="kv"><span class="muted">Discount</span><span class="num">-${R2(tt.disc)}</span></div>`:''}<div class="kv sm"><span class="muted">of which VAT (${Math.round(S.settings.vatRate*100)}%)</span><span class="num muted">${R2(tt.vat)}</span></div>${tt.dep?`<div class="kv"><span class="muted">Deposit already paid</span><span class="num">-${R2(tt.dep)}</span></div>`:''}${tt.tip?`<div class="kv"><span class="muted">Tip</span><span class="num">${R2(tt.tip)}</span></div>`:''}
  ${d.pays.map((p,i)=>`<div class="kv"><span>${PAYM[p.m]} <button class="btn sm ghost" data-a="tk_rmpay" data-i="${i}">remove</button></span><span class="num">-${R2(p.amt)}</span></div>`).join('')}
  <div class="kv tot"><span>${tt.due<-0.004?'Change due':'Amount due'}</span><span class="num ${tt.due<=0.004?'up':''}">${R2(Math.abs(tt.due))}</span></div>
  ${tt.due>0.004?`<div class="row" style="margin-top:10px"><input type="number" class="input" style="width:110px" id="tk-amt" placeholder="${tt.due.toFixed(2)}" data-f="tkamt" value="${esc(ui.f.tkamt||'')}" min="0" step="0.01" aria-label="Amount"><button class="btn" data-a="tk_pay" data-m="card">${ico('card')}Card</button><button class="btn" data-a="tk_pay" data-m="cash">Cash</button><button class="btn" data-a="tk_pay" data-m="eft">EFT</button></div>`:''}
  ${aller?`<div style="margin-top:10px">${callout(`Allergy on file: ${esc(aller.t)}`,'warn','alert')}</div>`:''}
  ${d.discPct>lim&&!discOK(d.discPct)?`<div style="margin-top:10px">${callout(`Discounts above ${lim}% need manager approval.`,'warn','alert')}<div style="margin-top:8px">${btn('Request approval','tk_reqappr',{c:'sm'})}</div></div>`:''}
  <div class="row" style="margin-top:14px"><button class="btn pri" style="flex:1;justify-content:center;padding:11px" data-a="tk_done" ${!d.lines.length||(d.discPct>lim&&!discOK(d.discPct))?'disabled':''}>${ico('check')}Complete sale</button><button class="btn" data-a="tk_discard">Discard</button></div></div></section>`;
}
ACT.tk_client=el=>{const d=getDraft(ui.sel.ticket);d.clientId=el.value;d.redeemPts=0;renderMain()};
ACT.tk_staff=el=>{getDraft(ui.sel.ticket).staffId=el.value;renderMain()};
ACT.tk_addsvc=el=>{if(!el.value)return;const d=getDraft(ui.sel.ticket),s=svcOf(el.value);d.lines.push({kind:'svc',id:s.id,name:s.name,qty:1,price:priceFor(s,d.branch),cat:s.cat});renderMain()};
ACT.tk_addret=el=>{if(!el.value)return;const d=getDraft(ui.sel.ticket),s=stockOf(el.value),ex=d.lines.find(l=>l.id===s.id);if(ex)ex.qty++;else d.lines.push({kind:'retail',id:s.id,name:s.name,qty:1,price:s.price,cat:'retail'});renderMain()};
ACT.tk_rm=el=>{const d=getDraft(ui.sel.ticket);d.lines.splice(+el.dataset.i,1);d.pays=[];renderMain()};
ACT.tk_disc=el=>{const d=getDraft(ui.sel.ticket);d.discPct=+el.dataset.p;d.pays=[];renderMain()};
ACT.tk_redeem=el=>{const d=getDraft(ui.sel.ticket);d.redeemPts=Math.max(0,d.redeemPts+(+el.dataset.n));d.pays=[];renderMain()};
ACT.tk_tip=el=>{const d=getDraft(ui.sel.ticket);d.tip=+el.dataset.p;d.pays=[];renderMain()};
ACT.tk_rmpay=el=>{getDraft(ui.sel.ticket).pays.splice(+el.dataset.i,1);renderMain()};
ACT.tk_pay=el=>{const d=getDraft(ui.sel.ticket),tt=ticketTotals(d);let a=+ui.f.tkamt||tt.due;if(a<=0)return;
  if(el.dataset.m!=='cash')a=Math.min(a,tt.due);d.pays.push({m:el.dataset.m,amt:r2(a)});ui.f.tkamt='';renderMain()};
ACT.tk_discard=()=>{delete S.drafts[ui.sel.ticket];ui.sel.ticket=null;renderMain()};
ACT.tk_reqappr=()=>{const d=getDraft(ui.sel.ticket),c=clientOf(d.clientId);
  S.approvals.push({id:'AP'+(S.approvals.length+1),type:'discount',clientId:d.clientId,pct:d.discPct,text:`${d.discPct}% discount for ${c?c.name:'walk-in'} (${d.lines.map(l=>l.name).join(', ').slice(0,60)})`,by:me().who,at:Date.now(),status:'pending'});
  log('Approval requested',`${d.discPct}% discount`);toast('Sent to the manager for approval');rerender()};
ACT.tk_done=()=>{
  const d=getDraft(ui.sel.ticket),tt=ticketTotals(d);
  if(tt.due>0.004){if(!d.clientId){toast('Take full payment, or pick a client to leave a balance on account.','bad');return}
    openModal({size:'sm',titleText:'Balance',title:()=>`<h2>Leave balance on account?</h2>`,body:()=>callout(`${R2(tt.due)} will be recorded as owed by ${esc(clientOf(d.clientId).name)} and shows under receivables.`,'warn','alert'),foot:()=>`<button class="btn" data-a="close">Go back</button><button class="btn pri" data-a="tk_final">Complete with balance</button>`});return}
  ACT.tk_final();
};
ACT.tk_final=()=>{
  const d=getDraft(ui.sel.ticket);let tt=ticketTotals(d),change=0;
  if(tt.due<-0.004){const cash=d.pays.filter(p=>p.m==='cash').pop();if(cash&&cash.amt>=-tt.due){cash.amt=r2(cash.amt+tt.due);change=-tt.due}else{toast('Payments exceed the total. Remove or reduce a payment.','bad');return}}
  d.tipTo=d.staffId;const inv=createInvoice(d);inv.tipTo=d.staffId;
  if(d.apptId){const a=apptOf(d.apptId);a.status='paid';a.invId=inv.id}
  delete S.drafts[d.key];ui.sel.ticket=null;closeModal();
  log('Sale completed',`${inv.no} ${R2(inv.total)} · ${clientOf(inv.clientId)?.name||'Walk-in'}`);
  const pts=Math.floor(inv.total*S.settings.ptPerR);toast(`${inv.no} paid.${change?` Change ${R2(change)}.`:''}${inv.clientId?` +${pts} points.`:''}`);
  rerender();openInvoice(inv.id);
};
function receiptText(i){
  const c=clientOf(i.clientId);
  return `${S.settings.salon} · ${brOf(i.branch).name}\nTax invoice ${i.no} · ${lblD(i.date)}\nVAT no. ${S.settings.vatNo}\nClient: ${c?c.name:'Walk-in'}\n`+i.lines.map(l=>`${l.name}${l.qty>1?' ×'+l.qty:''}  ${R2(l.total)}`).join('\n')+`\n${i.disc?`Discount -${R2(i.disc)}\n`:''}Total ${R2(i.total)} (incl. VAT ${R2(i.vat)})\n`+(i.dep?`Deposit paid ${R2(i.dep)}\n`:'')+i.pays.map(p=>`${PAYM[p.m]} ${R2(p.amt)}`).join('\n')+(i.bal?`\nBalance due ${R2(i.bal)}`:'')+`\nThank you!`;
}
ACT.openinv=el=>{if(ui.modal&&ui.modal.side)closeModal();openInvoice(el.dataset.id)};
function openInvoice(id){
  openModal({titleText:'Invoice',data:{id},title:()=>{const i=invOf(id);return `<h2>${i.no}</h2><div class="row" style="margin-top:4px">${pill(i.status==='paid'?'Paid':'Balance due',i.status==='paid'?'good':'warn')}${i.refunds.length?pill('Refunded '+R2(sum(i.refunds,r=>r.amt)),'bad'):''}<span class="muted sm">${lblLong(i.date)}</span></div>`},
   body:()=>{const i=invOf(id),c=clientOf(i.clientId);
    return `<div class="stack"><div class="row"><div class="grow" style="flex:1"><b>${c?`<a href="#" data-a="openclient" data-id="${c.id}">${esc(c.name)}</a>`:'Walk-in client'}</b><div class="xs muted">${brOf(i.branch).name} · served by ${esc(staffOf(i.staffId)?.name||'')}${i.assistId?` with ${esc(staffOf(i.assistId).name.split(' ')[0])}`:''}</div></div></div>
    <div class="card" style="box-shadow:none"><div class="card-b">${i.lines.map(l=>`<div class="kv"><span>${esc(l.name)}${l.qty>1?' ×'+l.qty:''}</span><b class="num">${R2(l.total)}</b></div>`).join('')}${i.disc?`<div class="kv muted"><span>Discount</span><span class="num">-${R2(i.disc)}</span></div>`:''}<div class="kv tot"><span>Total</span><span class="num">${R2(i.total)}</span></div><div class="kv sm muted"><span>Excl. VAT ${R2(i.net)} · VAT ${R2(i.vat)}</span><span></span></div></div></div>
    <div><div class="lbl" style="margin-bottom:4px">Payments</div>${i.dep?`<div class="kv sm"><span>Deposit applied</span><span class="num">${R2(i.dep)}</span></div>`:''}${i.pays.map(p=>`<div class="kv sm"><span>${PAYM[p.m]}${p.late?' (received later)':''}</span><span class="num">${R2(p.amt)}</span></div>`).join('')}${i.tip?`<div class="kv sm muted"><span>of which tip</span><span class="num">${R2(i.tip)}</span></div>`:''}${i.bal?`<div class="kv"><b>Balance due</b><b class="down num">${R2(i.bal)}</b></div>`:''}${i.refunds.map(r=>`<div class="kv sm"><span class="down">Refund (${PAYM[r.method]}) · ${esc(r.reason)}</span><span class="num down">-${R2(r.amt)}</span></div>`).join('')}</div>
    ${can('postJournal')||can('seeMoney')?`<div class="xs muted">Ledger journal ${i.jid} posted automatically.</div>`:''}</div>`},
   foot:()=>{const i=invOf(id),left=r2(i.total-sum(i.refunds,r=>r.amt));return `${btn('Copy receipt','copyrcpt',{d:{id},i:'copy'})}${btn('Send via WhatsApp','sendrcpt',{d:{id}})}${i.bal>0?btn('Receive payment','recvpay',{c:'good',d:{id}}):''}${left>0&&i.status==='paid'?btn(can('refund')?'Refund':'Request refund','refund',{c:'bad',d:{id}}):''}`}});
}
ACT.copyrcpt=el=>copyText(receiptText(invOf(el.dataset.id)),'Receipt copied');
ACT.sendrcpt=el=>{const i=invOf(el.dataset.id),c=clientOf(i.clientId);if(!c){toast('No client on this sale','bad');return}const r=queueMsg({kind:'receipt',client:c,text:receiptText(i),force:true});toast(r.msg?(r.msg.status==='failed'?'Failed: '+r.msg.err:'Receipt sent on WhatsApp'):'Not sent: '+r.skipped,r.msg&&r.msg.status!=='failed'?'':'bad');rerender()};
ACT.recvpay=el=>{const i=invOf(el.dataset.id);openModal({size:'sm',titleText:'Receive payment',data:{m:'eft',amt:String(i.bal)},title:()=>`<h2>Receive payment</h2><small class="muted">${i.no} · ${R2(i.bal)} outstanding</small>`,body:()=>{const d=ui.modal.data;return `<div class="stack">${field('Amount',`<input type="number" class="input" id="rp-a" data-m="amt" value="${d.amt}" max="${i.bal}" step="0.01">`)}${field('Method',`<select class="select" id="rp-m" data-m="m">${opts([['eft','EFT'],['card','Card'],['cash','Cash']],d.m)}</select>`)}</div>`},foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="recv_ok" data-id="${i.id}">Record payment</button>`})};
ACT.recv_ok=el=>{const i=invOf(el.dataset.id),d=ui.modal.data;receiveOnAccount(i,+d.amt,d.m);log('Payment on account',`${i.no} ${R2(+d.amt)}`);toast('Payment recorded');openInvoice(i.id);rerender()};
ACT.refund=el=>{const i=invOf(el.dataset.id),left=r2(i.total-sum(i.refunds,r=>r.amt));openModal({size:'sm',titleText:'Refund',data:{amt:String(left),m:i.pays[0]?.m||'card',why:''},
  title:()=>`<h2>${can('refund')?'Refund':'Request refund'}</h2><small class="muted">${i.no} · up to ${R2(left)}</small>`,
  body:()=>{const d=ui.modal.data;return `<div class="stack">${can('refund')?'':callout('You can request this refund. A manager or owner must approve before money goes back.','warn','info')}${field('Amount',`<input type="number" class="input" id="rf-a" data-m="amt" value="${d.amt}" max="${left}" step="0.01">`)}${field('Refund to',`<select class="select" id="rf-m" data-m="m">${opts([['card','Card'],['eft','EFT'],['cash','Cash']],d.m)}</select>`)}${field('Reason (required)',`<input class="input" id="rf-w" data-m="why" value="${esc(d.why)}" placeholder="e.g. Unhappy with colour result">`)}</div>`},
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn bad" data-a="refund_ok" data-id="${i.id}">${can('refund')?'Issue refund':'Send for approval'}</button>`})};
ACT.refund_ok=el=>{const i=invOf(el.dataset.id),d=ui.modal.data,amt=Math.min(+d.amt||0,r2(i.total-sum(i.refunds,r=>r.amt)));if(!d.why.trim()||amt<=0){toast('Enter an amount and a reason','bad');return}
  if(can('refund')){refundInvoice(i,amt,d.m,d.why.trim());toast(`Refunded ${R2(amt)}`);openInvoice(i.id);rerender()}
  else{S.approvals.push({id:'AP'+(S.approvals.length+1),type:'refund',invId:i.id,amt,text:`Refund ${R2(amt)} on ${i.no}: ${d.why.trim()}`,by:me().who,at:Date.now(),status:'pending'});log('Refund requested',`${i.no} ${R2(amt)}`);closeModal();toast('Refund sent for approval');rerender()}};
function coInvoices(){
  const q=(ui.f.invq||'').toLowerCase(),sf=ui.f.invs||'all',b=effBranch();
  let l=S.invoices.filter(i=>(b==='all'||i.branch===b)&&(!q||i.no.toLowerCase().includes(q)||(clientOf(i.clientId)?.name||'walk-in').toLowerCase().includes(q)));
  if(sf==='due')l=l.filter(i=>i.bal>0);if(sf==='refunded')l=l.filter(i=>i.refunds.length);
  l=l.sort((a,b)=>b.date.localeCompare(a.date)||b.time-a.time).slice(0,80);
  return `<div class="row" style="margin-bottom:12px"><div class="search" style="max-width:300px">${ico('search')}<input class="input" style="padding-left:34px" id="invq" type="search" placeholder="Invoice number or client" data-f="invq" value="${esc(ui.f.invq||'')}"></div>${seg('invs',[['all','All'],['due','Balance due'],['refunded','Refunded']],sf)}</div>`+
   card('',l.length?`<div class="tbl-wrap"><table><thead><tr><th>Invoice</th><th>Date</th><th>Client</th><th>Served by</th><th>Paid with</th><th class="num">Total</th><th></th></tr></thead><tbody>${l.map(i=>`<tr class="click" data-a="openinv" data-id="${i.id}"><td><b>${i.no}</b></td><td>${lblD(i.date)}</td><td>${esc(clientOf(i.clientId)?.name||'Walk-in')}</td><td>${esc(staffOf(i.staffId)?.name.split(' ')[0]||'')}</td><td>${uniq(i.pays.map(p=>PAYM[p.m])).join(' + ')||'–'}</td><td class="num">${R(i.total)}</td><td>${i.bal?pill('Due '+R(i.bal),'warn'):i.refunds.length?pill('Refunded','bad'):pill('Paid','good')}</td></tr>`).join('')}</tbody></table></div>`:empty('No invoices match.'),{flush:1});
}
function coApprovals(){
  const p=S.approvals.filter(a=>a.status==='pending'),h=S.approvals.filter(a=>a.status!=='pending').slice(-8).reverse();
  return `<div class="grid g2">${card('Waiting',p.length?p.map(a=>`<div class="list-i"><span class="pill ${a.type==='refund'?'bad':'warn'}">${a.type}</span><div class="grow"><b style="white-space:normal">${esc(a.text)}</b><span class="xs muted">Requested by ${esc(a.by)}</span></div>${can('approve')?`<button class="btn sm good" data-a="approve" data-id="${a.id}">Approve</button><button class="btn sm" data-a="decline" data-id="${a.id}">Decline</button>`:pill('Awaiting manager')}</div>`).join(''):empty('Nothing waiting.'),{sub:'Refunds and discounts above '+S.settings.discLimit+'% need a manager or owner'})}${card('Recently decided',h.map(a=>`<div class="list-i"><div class="grow"><b style="white-space:normal">${esc(a.text)}</b><span class="xs muted">${esc(a.by2||'')}</span></div>${pill(a.status,a.status==='approved'?'good':'bad')}</div>`).join('')||empty('No history yet.'))}</div>`;
}
function coEod(){
  const b=effBranch(),inv=invsIn(TODAY,TODAY,b),m={cash:0,card:0,eft:0};
  inv.forEach(i=>i.pays.forEach(p=>{if(m[p.m]!=null)m[p.m]+=p.amt}));
  const dep=sum(S.journals.filter(j=>j.date===TODAY&&j.src==='deposit'&&(b==='all'||j.branch===b)),j=>sum(j.lines.filter(l=>l.a!=='2200'&&l.dr),l=>l.dr));
  const counted=ui.f.cash,var_=counted!==undefined&&counted!==''?r2(+counted-m.cash):null,closed=S.eod&&S.eod[TODAY+b];
  return `<div class="grid g-2-1">${card(`Takings · ${lblD(TODAY)}`,`<div class="kv"><span>Cash</span><b class="num">${R2(m.cash)}</b></div><div class="kv"><span>Card</span><b class="num">${R2(m.card)}</b></div><div class="kv"><span>EFT</span><b class="num">${R2(m.eft)}</b></div><div class="kv tot"><span>Total takings</span><span class="num">${R2(m.cash+m.card+m.eft)}</span></div><div class="divider"></div><div class="kv sm"><span class="muted">Sales (excl. VAT)</span><span class="num">${R2(sum(inv,i=>i.net))}</span></div><div class="kv sm"><span class="muted">VAT collected</span><span class="num">${R2(sum(inv,i=>i.vat))}</span></div><div class="kv sm"><span class="muted">Tips to pay out</span><span class="num">${R2(sum(inv,i=>i.tip))}</span></div><div class="kv sm"><span class="muted">Deposits taken today</span><span class="num">${R2(dep)}</span></div><div class="kv sm"><span class="muted">Invoices</span><span>${inv.length}</span></div>`)}
  ${card('Count the till',`<p class="sm muted" style="margin-bottom:10px">Expected cash from today's sales: <b>${R2(m.cash)}</b></p>${field('Cash counted (R)',`<input type="number" class="input" id="cashcount" data-f="cash" step="0.01" value="${esc(ui.f.cash??'')}">`)}${var_!=null?`<div style="margin-top:10px">${callout(var_===0?'Till balances.':`Till is ${var_>0?'over':'short'} by ${R2(Math.abs(var_))}. Record the reason before closing.`,var_===0?'good':'warn',var_===0?'check':'alert')}</div>`:''}<div style="margin-top:12px">${closed?pill('Day closed','good'):btn('Close the day','eod_close',{c:'pri',dis:var_==null})}</div>`)}</div>`;
}
ACT.eod_close=()=>{const b=effBranch();S.eod=S.eod||{};S.eod[TODAY+b]=1;log('Day closed',`${brLabel()} · cash variance ${R2(+ui.f.cash-sum(invsIn(TODAY,TODAY,b).flatMap(i=>i.pays.filter(p=>p.m==='cash')),p=>p.amt))}`);toast('Day closed and logged');renderMain()};

/* ============ Stock & purchasing ============ */
function viewStock(){
  const t=tabOf('sk','inv');
  return pageH('Stock & Purchasing',`${brLabel()} · usage is linked to services, retail sales deduct automatically`,`${btn('New purchase order','newpo',{c:'pri',i:'plus'})}`)+tabs('sk',[['inv','Inventory'],['po',`Purchase orders (${S.pos.filter(p=>p.status!=='received').length} open)`],['use','Usage & cover'],['sup','Suppliers'],['mov','Movements']],t)+(t==='inv'?stInv():t==='po'?stPO():t==='use'?stUse():t==='sup'?stSup():stMov());
}
const qtyOf=(it,b)=>b==='all'?sum(Object.values(it.qty)):(it.qty[b]||0);
function stInv(){
  const b=effBranch(),f=ui.f.skt||'all',q=(ui.f.skq||'').toLowerCase();
  let l=S.stock.filter(it=>(f==='all'||it.type===f)&&(!q||it.name.toLowerCase().includes(q)));
  const val=sum(S.stock,it=>qtyOf(it,b)*it.cost),low=S.stock.filter(it=>stockStatus(it,b)==='low').length,out=S.stock.filter(it=>stockStatus(it,b)==='out').length;
  return `<div class="grid g4" style="margin-bottom:14px">${kpi('Stock value (cost)',R(val))}${kpi('Retail value',R(sum(S.stock.filter(i=>i.type==='retail'),it=>qtyOf(it,b)*it.price)))}${kpi('Low',String(low),'<span class="muted">at or below level</span>')}${kpi('Out of stock',String(out),`<span class="${out?'down':'muted'}">${out?'order now':'none'}</span>`)}</div>
  <div class="row" style="margin-bottom:12px"><div class="search" style="max-width:260px">${ico('search')}<input class="input" style="padding-left:34px" id="skq" type="search" placeholder="Search stock" data-f="skq" value="${esc(ui.f.skq||'')}"></div>${seg('skt',[['all','All'],['consumable','Consumables'],['retail','Retail']],f)}</div>`+
  card('',`<div class="tbl-wrap"><table><thead><tr><th>Item</th><th>Type</th>${b==='all'?BRANCHES.map(x=>`<th class="num">${x.name}</th>`).join(''):'<th class="num">On hand</th>'}<th class="num">Reorder at</th><th>Level</th><th class="num">Cost</th><th></th></tr></thead><tbody>${l.map(it=>{const s=stockStatus(it,b),q=qtyOf(it,b);return `<tr><td><b>${esc(it.name)}</b><div class="xs muted">${esc(S.suppliers.find(x=>x.id===it.sup).name)}</div></td><td>${pill(it.type==='retail'?'Retail':'Consumable',it.type==='retail'?'acc':'')}</td>${b==='all'?BRANCHES.map(x=>`<td class="num ${stockStatus(it,x.id)!=='ok'?'down':''}">${it.qty[x.id]}</td>`).join(''):`<td class="num ${s!=='ok'?'down':''}">${q} <span class="xs muted">${it.unit}</span></td>`}<td class="num">${it.min}</td><td style="min-width:90px"><div class="bar ${s==='out'?'bad':s==='low'?'warn':'good'}"><i style="width:${clamp(q/(it.par*(b==='all'?2:1))*100,3,100)}%"></i></div></td><td class="num">${R2(it.cost)}</td><td class="right" style="white-space:nowrap">${can('stockAdjust')?`<button class="btn sm" data-a="adjstock" data-id="${it.id}">Count / adjust</button> <button class="btn sm ghost" data-a="xfer" data-id="${it.id}">Transfer</button>`:''}</td></tr>`}).join('')}</tbody></table></div>`,{flush:1});
}
ACT.adjstock=el=>{const it=stockOf(el.dataset.id),b=effBranch()!=='all'?effBranch():homeBranch();openModal({size:'sm',titleText:'Adjust stock',data:{b,mode:'count',n:String(it.qty[b]||0),why:''},
  title:()=>`<h2>${esc(it.name)}</h2><small class="muted">Adjustments post to the ledger at cost</small>`,
  body:()=>{const d=ui.modal.data,cur=it.qty[d.b]||0;return `<div class="stack">${field('Branch',`<select class="select" id="as-b" data-m="b" ${effBranch()!=='all'?'disabled':''}>${opts(BRANCHES.map(x=>[x.id,x.name]),d.b)}</select>`)}${field('Type',`<select class="select" id="as-m" data-m="mode">${opts([['count','Stock count (set to)'],['waste','Wastage'],['damage','Damaged / expired'],['found','Found / add']],d.mode)}</select>`)}${field(d.mode==='count'?`Counted quantity (system says ${cur})`:'Quantity',`<input type="number" step="0.01" class="input" id="as-n" data-m="n" value="${d.n}">`)}${field('Note',`<input class="input" id="as-w" data-m="why" value="${esc(d.why)}">`)}${d.mode==='count'?`<div class="sm ${(+d.n-cur)?'':'muted'}">Variance: <b>${(+d.n-cur)>0?'+':''}${r2(+d.n-cur)}</b> (${R2(Math.abs(+d.n-cur)*it.cost)})</div>`:''}</div>`},
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="as_ok" data-id="${it.id}">Save adjustment</button>`})};
ACT.as_ok=el=>{const it=stockOf(el.dataset.id),d=ui.modal.data,cur=it.qty[d.b]||0,n=+d.n||0;
  const delta=d.mode==='count'?n-cur:d.mode==='found'?n:-n;if(!delta){toast('No change to save','bad');return}
  adjustStock(it,d.b,delta,{count:'Count variance',waste:'Wastage',damage:'Damaged stock',found:'Found stock'}[d.mode]+(d.why?' – '+d.why:''));closeModal();toast('Stock updated');rerender()};
ACT.xfer=el=>{const it=stockOf(el.dataset.id),from=effBranch()!=='all'?effBranch():homeBranch(),other=BRANCHES.find(x=>x.id!==from);if(!other){toast('Add a second branch before transferring stock','bad');return}
  openModal({size:'sm',titleText:'Transfer',data:{from,to:other.id,n:'1'},title:()=>`<h2>Transfer ${esc(it.name)}</h2>`,body:()=>{const d=ui.modal.data;return `<div class="stack">${field('From',`<select class="select" id="xf-f" data-m="from">${opts(BRANCHES.map(x=>[x.id,`${x.name} (${it.qty[x.id]||0} on hand)`]),d.from)}</select>`)}${field('To',`<select class="select" id="xf-t" data-m="to">${opts(BRANCHES.filter(x=>x.id!==d.from).map(x=>[x.id,x.name]),d.to)}</select>`)}${field('Quantity',`<input type="number" step="0.01" class="input" id="xf-n" data-m="n" value="${d.n}">`)}</div>`},onchange:(k)=>{const d=ui.modal.data;if(k==='from'&&d.to===d.from)d.to=(BRANCHES.find(x=>x.id!==d.from)||{}).id}
  ,foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="xf_ok" data-id="${it.id}">Transfer</button>`})};
ACT.xf_ok=el=>{const it=stockOf(el.dataset.id),d=ui.modal.data,q=transferStock(it,d.from,d.to,+d.n||0);if(!q){toast('Nothing to transfer','bad');return}closeModal();toast(`Moved ${q} ${it.unit}`);rerender()};
function stPO(){
  const l=[...S.pos].reverse();
  return card('',l.length?`<div class="tbl-wrap"><table><thead><tr><th>Order</th><th>Supplier</th><th>Branch</th><th>Date</th><th>Items</th><th class="num">Total (excl. VAT)</th><th>Status</th><th></th></tr></thead><tbody>${l.map(p=>`<tr><td><b>${p.id}</b></td><td>${esc(S.suppliers.find(s=>s.id===p.supId).name)}</td><td>${brOf(p.branch).name}</td><td>${lblD(p.date)}</td><td class="sm">${p.lines.map(x=>`${x.qty}× ${esc(stockOf(x.stockId).name)}`).join(', ')}</td><td class="num">${R2(sum(p.lines,x=>x.qty*x.cost))}</td><td>${pill(p.status==='received'?'Received':p.status==='sent'?'Sent':'Draft',p.status==='received'?'good':p.status==='sent'?'info':'')}</td><td class="right" style="white-space:nowrap">${p.status==='draft'?`<button class="btn sm" data-a="sendpo" data-id="${p.id}">Mark sent</button>`:''}${p.status==='sent'?`<button class="btn sm pri" data-a="receivepo" data-id="${p.id}">Receive goods</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:empty('No purchase orders yet.'),{flush:1,sub:'Receiving goods adds stock, posts inventory and VAT input, and creates a supplier bill.'});
}
ACT.sendpo=el=>{const p=S.pos.find(x=>x.id===el.dataset.id);p.status='sent';log('PO sent',p.id);toast(p.id+' marked as sent');rerender()};
ACT.receivepo=el=>{const p=S.pos.find(x=>x.id===el.dataset.id);receivePO(p);toast(`${p.id} received. Stock and supplier bill updated.`);rerender()};
function suggestLines(b,sup){return S.stock.filter(it=>(!sup||it.sup===sup)&&stockStatus(it,b)!=='ok').map(it=>({stockId:it.id,qty:Math.max(1,Math.ceil(it.par-(it.qty[b]||0))),cost:it.cost}))}
ACT.newpo=()=>{const b=effBranch()!=='all'?effBranch():homeBranch();openModal({titleText:'New purchase order',data:{b,sup:'s1',q:{}},
  onchange:(k,d)=>{if(k==='b'||k==='sup')d.q={};if(k.startsWith('q_'))d.q[k.slice(2)]=d[k]},
  title:()=>`<h2>New purchase order</h2><small class="muted">Quantities are suggested from reorder levels</small>`,
  body:()=>{const d=ui.modal.data,lines=suggestLines(d.b,d.sup),extra=S.stock.filter(it=>it.sup===d.sup&&!lines.some(l=>l.stockId===it.id));
    return `<div class="fgrid">${field('Supplier',`<select class="select" id="po-s" data-m="sup">${opts(S.suppliers.map(s=>[s.id,s.name]),d.sup)}</select>`)}${field('Deliver to',`<select class="select" id="po-b" data-m="b">${opts(BRANCHES.map(x=>[x.id,x.name]),d.b)}</select>`)}</div><div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Item</th><th class="num">On hand</th><th class="num">Order qty</th><th class="num">Unit cost</th></tr></thead><tbody>${[...lines,...extra.map(it=>({stockId:it.id,qty:0,cost:it.cost}))].map(l=>{const it=stockOf(l.stockId),v=d.q[l.stockId]??l.qty;return `<tr><td>${esc(it.name)}</td><td class="num">${it.qty[d.b]||0}</td><td class="num"><input type="number" min="0" class="input" style="width:80px;text-align:right" id="po-q-${l.stockId}" value="${v}" data-m="q_${l.stockId}"></td><td class="num">${R2(l.cost)}</td></tr>`}).join('')}</tbody></table></div><p class="sm muted" style="margin-top:8px">Total excl. VAT: <b>${R2(sum([...lines,...extra.map(it=>({stockId:it.id,qty:0,cost:it.cost}))],l=>(+(d.q[l.stockId]??l.qty)||0)*l.cost))}</b></p>`},
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="po_ok">Create order</button>`})};
ACT.po_ok=()=>{const d=ui.modal.data,base=suggestLines(d.b,d.sup),all=S.stock.filter(it=>it.sup===d.sup).map(it=>({stockId:it.id,qty:+(d.q[it.id]??base.find(x=>x.stockId===it.id)?.qty??0)||0,cost:it.cost})).filter(l=>l.qty>0);
  if(!all.length){toast('Add at least one quantity','bad');return}const p=createPO(d.b,d.sup,all);log('PO created',`${p.id} ${R2(p.total)}`);closeModal();ui.tab.sk='po';toast(p.id+' created as draft');if(ui.view!=='stock')go('stock');else rerender()};
ACT.autopo=()=>{let n=0;for(const b of BRANCHES)for(const s of S.suppliers){const l=suggestLines(b.id,s.id);if(l.length&&!S.pos.some(p=>p.status==='draft'&&p.branch===b.id&&p.supId===s.id)){createPO(b.id,s.id,l);n++}}toast(n?`${n} draft order${n>1?'s':''} created`:'Everything low already has a draft order');ui.tab.sk='po';go('stock')};
function stUse(){
  const b=effBranch(),from=addD(TODAY,-29),use={};
  for(const i of invsIn(from,TODAY,b))for(const l of i.lines){const us=l.kind==='retail'?[[l.id,l.qty]]:(svcOf(l.id)?.uses||[]).map(([s,q])=>[s,q*l.qty]);us.forEach(([s,q])=>use[s]=(use[s]||0)+q)}
  const rows=S.stock.map(it=>({it,u:use[it.id]||0,q:qtyOf(it,b)})).filter(r=>r.u>0).map(r=>({...r,daily:r.u/30,cover:r.q/(r.u/30)})).sort((a,b)=>a.cover-b.cover);
  return card('Expected usage vs stock on hand',`<div class="tbl-wrap"><table><thead><tr><th>Item</th><th class="num">Used (30 days)</th><th class="num">On hand</th><th class="num">Days of cover</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td><b>${esc(r.it.name)}</b></td><td class="num">${r2(r.u)} ${r.it.unit}</td><td class="num">${r.q}</td><td class="num"><b class="${r.cover<7?'down':r.cover<14?'':'up'}">${Math.round(r.cover)}</b></td><td style="min-width:120px"><div class="bar ${r.cover<7?'bad':r.cover<14?'warn':'good'}"><i style="width:${clamp(r.cover/45*100,4,100)}%"></i></div></td></tr>`).join('')}</tbody></table></div>`,{flush:1,sub:'Calculated from the products each service uses and retail sold. Compare against counts to find shrinkage.'});
}
function stSup(){
  return `<div class="grid g3">${S.suppliers.map(s=>{const owed=sum(S.payables.filter(p=>!p.paid&&p.payee===s.name),p=>p.amt);return card(esc(s.name),`<div class="kv sm"><span class="muted">Email</span><span>${esc(s.contact)}</span></div><div class="kv sm"><span class="muted">Phone</span><span>${esc(s.phone)}</span></div><div class="kv sm"><span class="muted">Terms</span><span>${s.terms}</span></div><div class="kv"><span class="muted">We owe</span><b class="${owed?'down':''}">${R2(owed)}</b></div><div class="kv sm"><span class="muted">Items supplied</span><span>${S.stock.filter(i=>i.sup===s.id).length}</span></div>`)}).join('')}</div>`;
}
function stMov(){
  const l=S.stockLog.slice(0,60);
  return card('Stock movements',l.length?`<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Item</th><th>Branch</th><th class="num">Change</th><th>Reason</th><th>By</th></tr></thead><tbody>${l.map(m=>`<tr><td>${lblD(m.date)}</td><td>${esc(stockOf(m.item).name)}</td><td>${brOf(m.branch).name}</td><td class="num ${m.delta<0?'down':'up'}">${m.delta>0?'+':''}${m.delta}</td><td>${esc(m.reason)}</td><td>${esc(m.by)}</td></tr>`).join('')}</tbody></table></div>`:empty('No manual movements yet. Counts, wastage and transfers appear here, and every one has a name on it.'),{flush:1});
}
