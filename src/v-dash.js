/* ============ Dashboards (role based) ============ */
const rev=(from,to,b)=>r2(sum(invsIn(from,to,b),netOf));
function dayLoad(date,b){
  let avail=0,booked=0;
  for(const st of practitioners(b)){const h=shiftFor(st,date);if(!h)continue;avail+=h[1]-h[0];booked+=sum(S.appts.filter(a=>a.staffId===st.id&&a.date===date&&isLive(a)&&a.type!=='block'),a=>a.dur)}
  return avail?booked/avail:0;
}
const apptRow=(a,o={})=>{const c=clientOf(a.clientId),st=staffOf(a.staffId);
  return `<div class="list-i" style="cursor:pointer" data-a="openappt" data-id="${a.id}"><div style="width:48px;font-weight:700" class="num">${tm(a.start)}</div>${stAv(st,'sm')}<div class="grow"><b>${esc(c?.name||a.title)}${c?.allergy?` <span title="${esc(c.allergy.t)}">${ico('alert').replace('<svg','<svg style="width:13px;height:13px;color:var(--warn);vertical-align:-2px"')}</span>`:''}</b><span class="xs muted">${esc(apptLines(a).map(s=>s.name).join(' + '))} · ${esc(st.name.split(' ')[0])}</span></div>${o.noStatus?'':statusPill(a.status)}${o.extra||''}</div>`};

function viewDashboard(){
  const r=ui.role;
  if(r==='reception')return dashReception();
  if(r==='stylist')return dashStylist();
  if(r==='finance')return dashFinance();
  if(r==='stock')return dashStock();
  return dashOwner();
}
function dashHeader(extra){
  return pageH(`${greeting()}, ${me().who.split(' ')[0]}`,`${lblLong(TODAY)} · ${brLabel()} · viewing as ${me().name}`,extra);
}
function approvalsCard(){
  const ap=S.approvals.filter(a=>a.status==='pending');
  return card('Waiting for your approval',ap.length?ap.map(a=>`<div class="list-i"><span class="pill ${a.type==='refund'?'bad':'warn'}">${a.type}</span><div class="grow"><b style="white-space:normal">${esc(a.text)}</b><span class="xs muted">${esc(a.by)} · ${new Date(a.at).getHours()>0?Math.max(1,Math.round((Date.now()-a.at)/36e5))+'h ago':''}</span></div>${can('approve')?`<button class="btn sm good" data-a="approve" data-id="${a.id}">Approve</button><button class="btn sm" data-a="decline" data-id="${a.id}">Decline</button>`:''}</div>`).join(''):empty('Nothing waiting. Refunds and big discounts will show up here.'));
}
function dashOwner(){
  const b=effBranch(),t=TODAY,d30=addD(t,-29);
  const rT=rev(t,t,b), rLW=r2(sum(invsIn(addD(t,-7),addD(t,-7),b).filter(i=>i.time<=CLOCK),netOf));
  const ms=t.slice(0,8)+'01',pmS=addM(monthOf(t),-1)+'-01',pmE=addD(pmS,diffD(t,ms));
  const mtd=rev(ms,t,b),pmtd=rev(pmS,pmE,b);
  const today=apptsOn(t,b).filter(a=>isLive(a)&&a.type!=='block').sort((a,b)=>a.start-b.start);
  const done=today.filter(a=>a.status==='paid'||a.status==='completed').length;
  const inv30=invsIn(d30,t,b),avg=inv30.length?sum(inv30,i=>i.total)/inv30.length:0;
  const past30=S.appts.filter(a=>a.date>=d30&&a.date<=t&&a.type!=='block'&&a.status!=='cancelled'&&(b==='all'||a.branch===b));
  const nsr=past30.length?past30.filter(a=>a.status==='no_show').length/past30.length:0;
  const newC=S.clients.filter(c=>c.joined&&c.joined>=d30&&(b==='all'||c.branch===b)).length;
  const attach=inv30.length?inv30.filter(i=>i.lines.some(l=>l.kind==='retail')).length/inv30.length:0;
  const days=[...Array(14)].map((_,i)=>addD(t,-13+i)), cur=byDay(days[0],t,b), prevD=[...Array(14)].map((_,i)=>addD(t,-27+i)), prv=byDay(prevD[0],prevD[13],b);
  const top=practitioners(b).map(s=>({l:s.name,v:r2(sum(invsIn(addD(t,-6),t,b).filter(i=>i.staffId===s.id),netOf)),c:s.color})).sort((a,b)=>b.v-a.v).slice(0,6);
  const mix=byCat(d30,t,b);const mixItems=CATS.map(c=>({l:c.name,v:r2(mix[c.id]||0),c:c.color})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  const al=alerts().filter(a=>allowed(a.view));
  return `${dashHeader(`${btn('New booking','newbook',{c:'pri',i:'plus'})}${btn('Walk-in sale','walkin',{i:'receipt'})}`)}
  <div class="grid g4" style="margin-bottom:14px">
    ${kpi('Revenue today (excl. VAT)',R(rT),delta(rT,rLW),'vs same time last week',drillAttr('rev','',t,t,b))}
    ${kpi('Appointments today',`${today.length}`,`<span class="muted">${done} complete · ${today.filter(a=>a.status==='confirmed'||a.status==='booked').length} to come</span>`)}
    ${kpi('Chair utilisation today',Math.round(dayLoad(t,b)*100)+'%',`<div class="bar" style="width:100%"><i style="width:${Math.round(dayLoad(t,b)*100)}%"></i></div>`)}
    ${kpi('Month to date',R(mtd),delta(mtd,pmtd),'vs last month',drillAttr('rev','',ms,t,b))}
  </div>
  <div style="margin-bottom:14px">${goalsCard(b,t)}</div>
  <div class="grid g-2-1" style="margin-bottom:14px">
    ${card('Revenue, last 14 days',`<div class="legend" style="margin-bottom:6px"><span><i style="background:var(--accent)"></i>This period</span><span><i style="background:var(--faint)"></i>Previous 14 days</span></div>`+lineChart({labels:days.map(shortD),series:[{name:'',color:'var(--accent)',values:days.map(d=>cur[d])},{name:'',color:'var(--faint)',dash:1,values:prevD.map(d=>prv[d])}],tickEvery:2}).replace(/stroke="var\(--faint\)"/g,'stroke="var(--faint)"'),{sub:'Net of VAT, refunds removed'})}
    ${card('Needs attention',al.length?al.slice(0,6).map(a=>`<div class="list-i"><span class="pill ${a.sev}">${a.cnt}</span><div class="grow">${a.text}</div><button class="btn sm ghost" data-a="alertgo" data-v="${a.view}">Open</button></div>`).join(''):empty('All clear.'))}
  </div>
  <div class="grid g4" style="margin-bottom:14px">
    ${kpi('Average ticket (30 days)',R(avg),`<span class="muted">${inv30.length} sales</span>`)}
    ${kpi('New clients (30 days)',String(newC),'<span class="muted">first visit in last 30 days</span>')}
    ${kpi('No-show rate (30 days)',(nsr*100).toFixed(1)+'%',`<span class="${nsr>.06?'down':'up'}">${nsr>.06?'above':'within'} 6% target</span>`)}
    ${kpi('Retail attach rate',(attach*100).toFixed(0)+'%',`<span class="muted">sales with a product</span>`)}
  </div>
  <div class="grid g-3-2" style="margin-bottom:14px">
    ${card("Today's schedule",today.length?today.slice(0,9).map(a=>apptRow(a)).join('')+(today.length>9?`<div class="center" style="padding-top:8px"><button class="btn sm" data-a="nav" data-v="calendar">See all ${today.length}</button></div>`:''):empty('No appointments today.'),{right:`<button class="btn sm" data-a="nav" data-v="calendar">Open calendar</button>`})}
    <div class="stack">
      ${can('approve')?approvalsCard():''}
      ${card('Top earners this week',hbars(top,R),{sub:'Net revenue by practitioner'})}
    </div>
  </div>
  <div class="grid g2">
    ${card('Revenue mix, 30 days',`<div class="row" style="gap:24px;align-items:center">${donut(mixItems)}<div class="stack" style="gap:6px;flex:1;min-width:160px">${mixItems.map(m=>`<div class="row nw sm"><i style="width:10px;height:10px;border-radius:3px;background:${m.c}"></i><span class="grow" style="flex:1">${m.l}</span><b class="num">${Math.round(m.v/sum(mixItems,x=>x.v)*100)}%</b></div>`).join('')}</div></div>`)}
    ${card('Branch comparison, this week',BRANCHES.map(br=>{const v=rev(addD(t,-6),t,br.id),ap=S.appts.filter(a=>a.branch===br.id&&a.date>=addD(t,-6)&&a.date<=t&&a.status==='paid').length;return `<div class="list-i"><div class="grow"><b>${br.name}</b><span class="xs muted">${ap} completed visits · ${Math.round(sum(practitioners(br.id),s=>utilisation(s.id,addD(t,-6),t))/Math.max(1,practitioners(br.id).length)*100)}% utilisation</span></div><b class="num">${R(v)}</b></div>`}).join(''))}
  </div>`;
}
function dashReception(){
  const b=effBranch()!=='all'?effBranch():homeBranch(),t=TODAY,today=apptsOn(t,b).filter(a=>a.type!=='block'&&isLive(a)).sort((a,b)=>a.start-b.start);
  const grp=(sts)=>today.filter(a=>sts.includes(a.status));
  const tomorrow=apptsOn(addD(t,1),b).filter(a=>a.status==='booked');
  const ready=grp(['completed']);
  const row=(a,btnHTML)=>apptRow(a,{noStatus:1,extra:btnHTML});
  return `${dashHeader(`${btn('New booking','newbook',{c:'pri',i:'plus'})}${btn('Walk-in sale','walkin',{i:'receipt'})}`)}
  <div class="grid g4" style="margin-bottom:14px">
    ${kpi('Booked today',String(today.length),`<span class="muted">${today.filter(a=>a.status==='paid').length} paid</span>`)}
    ${kpi('Checked in',String(grp(['checked_in']).length),'<span class="muted">waiting for stylist</span>')}
    ${kpi('In service',String(grp(['in_service']).length),'<span class="muted">chairs busy</span>')}
    ${kpi('Ready to pay',String(ready.length),`<span class="${ready.length?'down':'muted'}">${ready.length?'take payment':'none waiting'}</span>`)}
  </div>
  <div class="grid g-2-1">
    <div class="stack">
      ${card('Ready for payment',ready.length?ready.map(a=>row(a,`<button class="btn sm pri" data-a="paynow" data-id="${a.id}">Take payment</button>`)).join(''):empty('Nobody waiting at the till.'))}
      ${card('Arriving next',grp(['confirmed','booked']).slice(0,6).map(a=>row(a,`<button class="btn sm" data-a="checkin" data-id="${a.id}">Check in</button>`)).join('')||empty('No more arrivals today.'))}
      ${card('Checked in and in service',grp(['checked_in','in_service']).map(a=>row(a,statusPill(a.status))).join('')||empty('Nobody in the salon yet.'))}
    </div>
    <div class="stack">
      ${card('Confirm tomorrow',tomorrow.length?tomorrow.slice(0,6).map(a=>`<div class="list-i"><div class="grow"><b>${esc(clientOf(a.clientId).name)}</b><span class="xs muted">${tm(a.start)} · ${esc(apptLines(a)[0].name)}</span></div><button class="btn sm" data-a="confirmappt" data-id="${a.id}">Confirm</button></div>`).join('')+`<div style="padding-top:10px">${btn('Confirm all '+tomorrow.length,'confirmall',{c:'sm pri'})}</div>`:empty('Tomorrow is fully confirmed.'),{sub:'Sends a WhatsApp where the client has opted in'})}
      ${card('Waiting list',S.waitlist.filter(w=>w.status==='waiting'&&(!w.branch||w.branch===b)).map(w=>`<div class="list-i"><div class="grow"><b>${esc(clientOf(w.clientId).name)}</b><span class="xs muted">${esc(svcOf(w.svcId).name)} · ${lblD(w.date)}</span></div><button class="btn sm" data-a="wlbook" data-id="${w.id}">Find slot</button></div>`).join('')||empty('Waiting list is empty.'))}
    </div>
  </div>`;
}
function dashStylist(){
  const st=myStaff(),t=TODAY,mine=S.appts.filter(a=>a.staffId===st.id&&a.date===t&&isLive(a)).sort((a,b)=>a.start-b.start);
  const per=monthOf(t),com=commissions(per)[st.id]||{commission:0,tips:0,sales:0,services:0};
  const att=S.attendance.find(x=>x.staffId===st.id&&x.date===t);
  const next=mine.find(a=>a.start>=CLOCK-30&&a.status!=='paid');
  const wk=[...Array(7)].map((_,i)=>addD(t,-6+i)).map(d=>r2(sum(invsIn(d,d,'all').filter(i=>i.staffId===st.id),netOf)));
  return `${dashHeader(att?(att.out?pill('Clocked out '+tm(att.out),'good'):btn('Clock out','clock',{d:{dir:'out'},i:'clock'})):btn('Clock in','clock',{c:'pri',d:{dir:'in'},i:'clock'}))}
  <div class="grid g4" style="margin-bottom:14px">
    ${kpi('Clients today',String(mine.filter(a=>a.type!=='block').length),`<span class="muted">${mine.filter(a=>a.status==='paid').length} done</span>`)}
    ${kpi('Commission this month',R(com.commission),`<span class="muted">${com.services} services</span>`)}
    ${kpi('Tips this month',R(com.tips),'<span class="muted">paid out in full</span>')}
    ${kpi('Utilisation, last 7 days',Math.round(utilisation(st.id,addD(t,-6),t)*100)+'%',spark(wk))}
  </div>
  <div class="grid g-2-1">
    ${card('My day',mine.length?mine.map(a=>{const c=clientOf(a.clientId);return apptRow(a)+(c?.allergy&&a.status!=='paid'?`<div style="padding:0 0 8px 58px">${callout(`<b>Allergy:</b> ${esc(c.allergy.t)}`,'warn','alert')}</div>`:'')}).join(''):empty('No clients booked today.'))}
    <div class="stack">
      ${card('Next client',next?`${apptRow(next,{noStatus:1})}<div class="row" style="margin-top:10px">${next.status==='checked_in'?btn('Start service','startsvc',{c:'pri',d:{id:next.id}}):''}${next.status==='in_service'?btn('Complete service','finishsvc',{c:'pri',d:{id:next.id}}):''}${btn('Client notes','openclient',{d:{id:next.clientId}})}</div>`:empty('No more clients today.'))}
      ${card('Earnings are private to you',`<p class="sm muted">You see your own commission and tips only. Salon revenue, other staff pay and accounting are hidden for this role.</p>`)}
    </div>
  </div>`;
}
function dashFinance(){
  const t=TODAY,ms=t.slice(0,8)+'01';
  const cash=balance('1000')+balance('1010'),ar=balance('1100'),ap=balance('2000'),vat=balance('2100')-balance('1300');
  const rv=sumType(['rev'],{from:ms,to:t}),ex=sumType(['cos','exp'],{from:ms,to:t});
  const due=S.payables.filter(p=>!p.paid).sort((a,b)=>a.due.localeCompare(b.due));
  const days=[...Array(14)].map((_,i)=>addD(t,-13+i)),cur=byDay(days[0],t,'all');
  return `${dashHeader(btn('Add expense','addexpense',{c:'pri',i:'plus'}))}
  <div class="grid g4" style="margin-bottom:14px">
    ${kpi('Cash and bank',R(cash),`<span class="muted">bank ${Rk(balance('1000'))} · till ${Rk(balance('1010'))}</span>`)}
    ${kpi('Owed to us',R(ar),`<span class="muted">${S.invoices.filter(i=>i.bal>0).length} open invoices</span>`)}
    ${kpi('We owe suppliers',R(ap),`<span class="${due.some(p=>p.due<t)?'down':'muted'}">${due.filter(p=>p.due<t).length} overdue</span>`)}
    ${kpi('VAT payable (to date)',R(vat),'<span class="muted">output less input</span>')}
  </div>
  <div class="grid g-2-1" style="margin-bottom:14px">
    ${card('Net profit this month',`<div class="row" style="gap:28px"><div><div class="muted sm">Revenue</div><div class="kpi"><span class="v">${R(rv)}</span></div></div><div><div class="muted sm">Costs</div><div class="kpi"><span class="v">${R(ex)}</span></div></div><div><div class="muted sm">Net profit</div><div class="kpi"><span class="v ${rv-ex>=0?'up':'down'}">${R(rv-ex)}</span></div></div></div>`+lineChart({labels:days.map(shortD),series:[{name:'',color:'var(--accent)',values:days.map(d=>cur[d])}],h:170,tickEvery:3}),{sub:'Includes payroll once it is posted at month end'})}
    ${card('Bills to pay',due.map(p=>`<div class="list-i"><div class="grow"><b>${esc(p.payee)}</b><span class="xs muted">${p.ref} · due ${lblD(p.due)}</span></div>${p.due<t?pill('Overdue','bad'):''}<b class="num">${R(p.amt)}</b></div>`).join('')||empty('No unpaid bills.'),{right:`<button class="btn sm" data-a="nav" data-v="accounting">Accounting</button>`})}
  </div>
  <div class="grid g2">
    ${card('Books check',`<div class="row"><span class="pill ${trialBalance().dr===trialBalance().cr?'good':'bad'}">${trialBalance().dr===trialBalance().cr?'Balanced':'Out of balance'}</span><span class="muted sm">Debits ${R2(trialBalance().dr)} = credits ${R2(trialBalance().cr)}</span></div><p class="sm muted" style="margin-top:8px">${S.journals.length} journals posted. Every sale, refund, purchase and payroll run posts a balanced double-entry journal automatically.</p>`)}
    ${card('Bank lines to reconcile',`<div class="kpi" style="padding:0"><span class="v">${S.statements.filter(l=>!l.rec).length}</span></div><p class="sm muted">${R2(Math.abs(sum(S.statements.filter(l=>!l.rec),l=>l.amt)))} net waiting to be matched.</p><div style="margin-top:10px">${btn('Open reconciliation','recgo',{c:'sm'})}</div>`)}
  </div>`;
}
function dashStock(){
  const low=[];for(const it of S.stock)for(const br of BRANCHES){const s=stockStatus(it,br.id);if(s!=='ok')low.push({it,br,s,q:it.qty[br.id]||0})}
  low.sort((a,b)=>(a.s==='out'?0:1)-(b.s==='out'?0:1));
  const val=sum(S.stock,it=>sum(Object.values(it.qty))*it.cost);
  const open=S.pos.filter(p=>p.status!=='received');
  return `${dashHeader(btn('New purchase order','newpo',{c:'pri',i:'plus'}))}
  <div class="grid g4" style="margin-bottom:14px">
    ${kpi('Stock value (at cost)',R(val),'<span class="muted">both branches</span>')}
    ${kpi('Out of stock',String(low.filter(l=>l.s==='out').length),'<span class="down">needs ordering</span>')}
    ${kpi('Below reorder level',String(low.filter(l=>l.s==='low').length),'<span class="muted">items</span>')}
    ${kpi('Open orders',String(open.length),`<span class="muted">${R(sum(open,p=>p.total))}</span>`)}
  </div>
  <div class="grid g-2-1">
    ${card('Reorder list',low.length?`<div class="tbl-wrap"><table><thead><tr><th>Item</th><th>Branch</th><th class="num">On hand</th><th class="num">Level</th><th></th></tr></thead><tbody>${low.map(l=>`<tr><td><b>${esc(l.it.name)}</b></td><td>${l.br.name}</td><td class="num">${l.q}</td><td class="num">${l.it.min}</td><td>${pill(l.s==='out'?'Out':'Low',l.s==='out'?'bad':'warn')}</td></tr>`).join('')}</tbody></table></div>`:empty('Everything is above its reorder level.'),{flush:1,right:`<button class="btn sm pri" data-a="autopo">Create orders for all</button>`})}
    ${card('Orders on the way',open.map(p=>`<div class="list-i"><div class="grow"><b>${p.id} · ${esc(S.suppliers.find(s=>s.id===p.supId).name)}</b><span class="xs muted">${brOf(p.branch).name} · ${p.lines.length} lines</span></div>${pill(p.status==='sent'?'Sent':'Draft',p.status==='sent'?'info':'')}${p.status==='sent'?`<button class="btn sm" data-a="receivepo" data-id="${p.id}">Receive</button>`:''}</div>`).join('')||empty('No open orders.'))}
  </div>`;
}
ACT.approve=el=>{const a=S.approvals.find(x=>x.id===el.dataset.id);if(!a||!can('approve'))return;
  if(a.type==='refund'){const inv=a.invId&&invOf(a.invId);if(inv){const m=inv.pays[0]?.m||'card';refundInvoice(inv,a.amt,m,'Approved: '+a.text)}}
  if(a.type==='discount'){S.approvedDisc=S.approvedDisc||[];S.approvedDisc.push({clientId:a.clientId,pct:a.pct})}
  a.status='approved';a.by2=me().who;log('Approval granted',a.text);toast('Approved');rerender()};
ACT.decline=el=>{const a=S.approvals.find(x=>x.id===el.dataset.id);a.status='declined';log('Approval declined',a.text);toast('Declined');rerender()};
