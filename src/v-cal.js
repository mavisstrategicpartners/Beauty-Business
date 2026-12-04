/* ============ Bookings & Calendar ============ */
const HH=56, PXM=HH/60;
const weekStart=d=>{const x=dow(d);return addD(d,x===0?-6:1-x)};
function calStaff(){
  const b=effBranch();let l=practitioners(b);
  if(ui.role==='stylist')l=l.filter(s=>s.id===myStaff().id);
  return l;
}
function viewCalendar(){
  const t=tabOf('cal','cal');
  const right=`${btn('Block time','newblock',{i:'clock'})}${btn('New booking','newbook',{c:'pri',i:'plus'})}`;
  return pageH('Bookings & Calendar',`${brLabel()} · double-booking is blocked automatically`,right)+
   tabs('cal',[['cal','Calendar'],['wait',`Waiting list (${S.waitlist.filter(w=>w.status==='waiting').length})`],...(ui.role==='stylist'?[]:[['online','Online booking page']])],t)+
   (t==='cal'?calBody():t==='wait'?waitBody():onlineBody());
}
function calToolbar(){
  const wk=ui.calMode==='week';
  return `<div class="row" style="margin-bottom:12px"><div class="row nw"><button class="icon-btn" data-a="calnav" data-d="-1" aria-label="Previous">${ico('left')}</button><button class="btn" data-a="caltoday">Today</button><button class="icon-btn" data-a="calnav" data-d="1" aria-label="Next">${ico('right')}</button></div>
  <h2 style="font-size:18px;min-width:170px">${wk?`${shortD(weekStart(ui.date))} – ${shortD(addD(weekStart(ui.date),5))}`:lblLong(ui.date)}</h2>
  <input type="date" class="input" id="cal-date" style="width:auto" value="${ui.date}" data-a-change="caldate" aria-label="Pick date"><span class="sp"></span>
  <div class="legend hide-m"><span><i style="background:var(--warn)"></i>Checked in</span><span><i style="background:var(--accent)"></i>In service</span><span><i style="background:var(--good)"></i>Paid</span></div>
  ${seg('calMode_',[['day','Day'],['week','Week']],ui.calMode)}</div>`;
}
ACT.seg=el=>{const k=el.dataset.k;if(k==='calMode_'){ui.calMode=el.dataset.v;renderMain();return}ui.f[k]=el.dataset.v;renderMain()};
ACT.calnav=el=>{ui.date=addD(ui.date,(+el.dataset.d)*(ui.calMode==='week'?7:1));renderMain()};
ACT.caltoday=()=>{ui.date=TODAY;renderMain()};
ACT.caldate=el=>{if(el.value){ui.date=el.value;renderMain()}};
function calBody(){
  if(ui.calMode==='week')return calToolbar()+weekBody();
  const date=ui.date,cols=calStaff(),h=(GRID_END-GRID_START)*PXM;
  if(!cols.length)return calToolbar()+empty('No practitioners to show.');
  const closedAll=!BRANCHES.some(b=>openHours(b.id,date));
  let hours='';for(let m=GRID_START;m<GRID_END;m+=60)hours+=`<div>${tm(m)}</div>`;
  const head=cols.map(s=>{const sh=shiftFor(s,date),u=sh?Math.round(sum(S.appts.filter(a=>a.staffId===s.id&&a.date===date&&isLive(a)&&a.type!=='block'),a=>a.dur)/(sh[1]-sh[0])*100):0;
    return `<div class="cal-head">${stAv(s,'sm')}<div style="min-width:0"><b style="display:block;font-size:12.5px;white-space:nowrap">${esc(s.name.split(' ')[0])}</b><span class="xs muted" style="white-space:nowrap">${esc(s.title)}${sh?` · ${u}%`:''}</span></div></div>`}).join('');
  const body=cols.map(s=>{
    const sh=shiftFor(s,date),lv=onLeave(s.id,date),as=S.appts.filter(a=>a.staffId===s.id&&a.date===date&&(a.status!=='cancelled'));
    const hrs=openHours(s.branch,date);
    let inner='';
    if(!sh)inner+=`<div class="xs muted center" style="padding:14px 6px">${lv?'On leave · '+esc(lv.type):closedAll?'Closed':'Not rostered'}</div>`;
    else if(hrs){ if(hrs[0]>GRID_START)inner+=`<div class="cal-col off" style="position:absolute;left:0;right:0;top:0;height:${(hrs[0]-GRID_START)*PXM}px"></div>`;
      if(hrs[1]<GRID_END)inner+=`<div class="cal-col off" style="position:absolute;left:0;right:0;top:${(hrs[1]-GRID_START)*PXM}px;height:${(GRID_END-hrs[1])*PXM}px"></div>`}
    inner+=as.map(a=>{
      const top=(a.start-GRID_START)*PXM,ht=Math.max(20,a.dur*PXM-2),c=clientOf(a.clientId),dr=a.status==='paid'||a.status==='completed'?'':'draggable="true"';
      if(a.type==='block')return `<div class="appt block s-block" style="top:${top}px;height:${ht}px;--c:var(--faint)" data-a="openappt" data-id="${a.id}" ${dr}><b>${esc(a.title)}</b><span>${tm(a.start)}–${tm(apptEnd(a))}</span></div>`;
      const svcs=apptLines(a).map(x=>x.name).join(' + ');
      const flags=(c?.allergy?'⚠ ':'')+(a.depositDue&&!a.depositPaid&&a.status==='booked'?'₽ ':'')+(a.clientReply&&a.clientReply.kind==='change'?'↻ ':a.clientReply&&a.clientReply.kind==='cancel'&&a.status!=='cancelled'?'✕ ':'');
      return `<div class="appt s-${a.status}" style="top:${top}px;height:${ht}px;--c:${s.color}" data-a="openappt" data-id="${a.id}" ${dr} title="${esc(c?.name)} · ${esc(svcs)}"><i class="st"></i><b>${flags}${esc(c?.name||'')}</b>${ht>34?`<span>${tm(a.start)} · ${esc(svcs)}</span>`:''}${ht>56&&a.src?`<span class="xs">${a.src}${a.depositDue?(a.depositPaid?' · deposit paid':' · deposit due'):''}</span>`:''}</div>`}).join('');
    if(date===TODAY&&CLOCK>=GRID_START&&CLOCK<=GRID_END&&sh)inner+=`<div class="nowline" style="top:${(CLOCK-GRID_START)*PXM}px"></div>`;
    return `<div class="cal-col ${sh?'':'off'}" style="height:${h}px" data-a="colclick" data-staff="${s.id}" data-col>${inner}</div>`;
  }).join('');
  return calToolbar()+`<div class="cal"><div class="cal-in" style="--hh:${HH}px;grid-template-columns:54px repeat(${cols.length},minmax(150px,1fr))"><div class="cal-head cal-time" style="min-width:0;border-bottom:1px solid var(--line)"></div>${head}<div class="cal-time" style="height:${h}px">${hours}</div>${body}</div></div>
  <p class="xs muted" style="margin-top:8px">Click an empty slot to book. Drag an appointment to move it; conflicts are rejected with a reason. Dashed edge = awaiting confirmation. ⚠ allergy on file. ₽ deposit not yet received.</p>`;
}
function weekBody(){
  const ws=weekStart(ui.date),b=effBranch();
  const days=[...Array(6)].map((_,i)=>addD(ws,i));
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">${days.map(d=>{
    const as=apptsOn(d,b).filter(a=>isLive(a)&&a.type!=='block'&&(ui.role!=='stylist'||a.staffId===myStaff().id)).sort((a,b)=>a.start-b.start),load=Math.round(dayLoad(d,b)*100);
    return `<section class="card" style="${d===TODAY?'border-color:var(--accent)':''}"><div class="card-h" style="cursor:pointer" data-a="calday" data-d="${d}"><div><h3>${lblD(d)}${d===TODAY?' · today':''}</h3><small>${as.length} bookings · ${load}% booked</small></div></div><div class="card-b"><div class="bar ${load>85?'warn':''}" style="margin-bottom:8px"><i style="width:${load}%"></i></div>${as.slice(0,12).map(a=>`<div class="row nw xs" style="padding:3px 0;cursor:pointer;gap:6px" data-a="openappt" data-id="${a.id}"><i style="width:8px;height:8px;border-radius:9px;background:${staffOf(a.staffId).color};flex:none"></i><b class="num">${tm(a.start)}</b><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(clientOf(a.clientId).name)}</span></div>`).join('')||'<div class="xs muted">No bookings</div>'}${as.length>12?`<div class="xs muted">+${as.length-12} more</div>`:''}</div></section>`}).join('')}</div>`;
}
ACT.calday=el=>{ui.date=el.dataset.d;ui.calMode='day';renderMain()};
ACT.colclick=(el,e)=>{
  if(e.target!==el)return;
  const st=staffOf(el.dataset.staff),y=e.clientY-el.getBoundingClientRect().top,t=GRID_START+Math.floor(y/PXM/15)*15;
  if(!shiftFor(st,ui.date)){toast(`${st.name} is not working on ${lblD(ui.date)}`,'bad');return}
  openBooking({staffId:st.id,start:t,date:ui.date,branch:st.branch});
};
/* drag & drop reschedule */
let _drag=null;
document.addEventListener('dragstart',e=>{const el=e.target.closest&&e.target.closest('.appt[draggable="true"]');if(!el)return;_drag=el.dataset.id;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',_drag)}catch(x){}});
document.addEventListener('dragover',e=>{const c=e.target.closest&&e.target.closest('.cal-col[data-col]');if(c&&_drag){e.preventDefault();c.classList.add('dragover')}});
document.addEventListener('dragleave',e=>{const c=e.target.closest&&e.target.closest('.cal-col[data-col]');if(c)c.classList.remove('dragover')});
document.addEventListener('drop',e=>{
  const c=e.target.closest&&e.target.closest('.cal-col[data-col]');if(!c||!_drag)return;e.preventDefault();c.classList.remove('dragover');
  const a=apptOf(_drag);_drag=null;if(!a)return;
  const y=e.clientY-c.getBoundingClientRect().top,start=GRID_START+Math.round((y/PXM-0)/15)*15,sid=c.dataset.staff;
  const r=moveAppt(a,ui.date,start,sid);
  if(r.error){toast(r.error.msg,'bad');return}
  log('Booking moved',`${clientOf(a.clientId)?.name||a.title} → ${lblD(a.date)} ${tm(start)} with ${staffOf(sid).name}`);toast(`Moved to ${tm(start)} with ${staffOf(sid).name.split(' ')[0]}`);rerender();
});
document.addEventListener('dragend',()=>{_drag=null;$$('.dragover').forEach(x=>x.classList.remove('dragover'))});

/* ---- appointment drawer ---- */
function openAppt(id){
  openModal({side:1,data:{id},titleText:'Appointment',
    title:()=>{const a=apptOf(id);if(a.type==='block')return `<h2>${esc(a.title)}</h2><small class="muted">Blocked time</small>`;const c=clientOf(a.clientId);return `<h2>${esc(c.name)}</h2><div class="row" style="margin-top:4px">${statusPill(a.status)}<span class="muted sm">${a.id} · ${esc(a.src||'')}</span></div>`},
    body:()=>{const a=apptOf(id);if(!a)return '';const st=staffOf(a.staffId);
      if(a.type==='block')return `<div class="kv"><span class="muted">When</span><b>${lblD(a.date)} · ${tm(a.start)}–${tm(apptEnd(a))}</b></div><div class="kv"><span class="muted">Who</span><b>${esc(st.name)}</b></div>`;
      const c=clientOf(a.clientId),cs=clientStats(c.id),tot=apptPrice(a);
      const aller=c.allergy&&apptLines(a).some(s=>c.allergy.cats.includes(s.cat));
      return `${aller?callout(`<b>Allergy alert:</b> ${esc(c.allergy.t)}`,'warn','alert')+'<div style="height:10px"></div>':''}
      <div class="stack">
      <div class="row nw">${stAv(st)}<div class="grow" style="flex:1"><b>${lblLong(a.date)}</b><div class="muted sm">${tm(a.start)}–${tm(apptEnd(a))} · ${a.dur} min · ${esc(st.name)} · ${brOf(a.branch).name}</div></div></div>
      <div class="card" style="box-shadow:none"><div class="card-b">${apptLines(a).map(s=>`<div class="kv"><span>${esc(s.name)} <span class="muted xs">${s.dur} min</span></span><b class="num">${R(priceFor(s,a.branch))}</b></div>`).join('')}<div class="kv tot"><span>Total</span><span class="num">${R(tot)}</span></div></div></div>
      ${a.depositDue?`<div class="callout ${a.depositPaid?'good':'warn'}">${ico(a.depositPaid?'check':'alert')}<div><b>Deposit ${R(a.depositDue)}</b> ${a.depositPaid?'received ('+PAYM[a.depM||'card']+'). It will be credited at checkout.':'not yet received. Booking is held until paid.'}</div></div>`:''}
      ${a.assistId?`<div class="callout">${ico('users')}<div>Shared service: ${esc(staffOf(a.assistId).name)} assists and earns ${a.assistPct}% of the commission.</div></div>`:''}
      <div class="kv"><span class="muted">Client</span><span><a href="#" data-a="openclient" data-id="${c.id}">${esc(c.name)}</a> · ${esc(c.phone||'no phone')}</span></div>
      <div class="kv"><span class="muted">History</span><span>${cs.visits} visits · ${R(cs.spend)} · ${cs.tier}${cs.noshow?` · <span class="down">${cs.noshow} no-show${cs.noshow>1?'s':''}</span>`:''}</span></div>
      ${a.notes?`<div class="kv"><span class="muted">Notes</span><span style="text-align:right">${esc(a.notes)}</span></div>`:''}
      ${c.pref?`<div class="kv"><span class="muted">Preference</span><span>${esc(c.pref)}</span></div>`:''}
      ${a.invId?`<div class="kv"><span class="muted">Invoice</span><a href="#" data-a="openinv" data-id="${a.invId}">${a.invId}</a></div>`:''}</div>`},
    foot:()=>{const a=apptOf(id);if(!a)return '';
      if(a.type==='block')return `<button class="btn bad" data-a="delblock" data-id="${id}">Remove block</button>`;
      const b=[];
      if(a.depositDue&&!a.depositPaid&&isLive(a)&&a.status!=='paid')b.push(btn('Take deposit','takedep',{d:{id}}));
      if(a.status==='booked')b.push(btn('Confirm','confirmappt',{c:'pri',d:{id}}));
      if(a.status==='confirmed')b.push(btn('Check in','checkin',{c:'pri',d:{id}}));
      if(a.status==='checked_in')b.push(btn('Start service','startsvc',{c:'pri',d:{id}}));
      if(a.status==='in_service')b.push(btn('Complete service','finishsvc',{c:'pri',d:{id}}));
      if(a.status==='completed')b.push(btn('Take payment','paynow',{c:'pri',d:{id}}));
      if(['booked','confirmed','checked_in'].includes(a.status)){b.unshift(btn('Reschedule','resched',{d:{id}}));b.unshift(btn('Cancel','cancelappt',{c:'bad',d:{id}}));if(a.date<=TODAY)b.unshift(btn('No-show','noshow',{c:'bad',d:{id}}))}
      return b.join('')}});
}
ACT.openappt=el=>openAppt(el.dataset.id);
ACT.delblock=el=>{const i=S.appts.findIndex(a=>a.id===el.dataset.id);S.appts.splice(i,1);closeModal();toast('Block removed');rerender()};
function setStatus(a,s,msg){a.status=s;log('Booking '+STATUS[s].l.toLowerCase(),`${clientOf(a.clientId)?.name} · ${tm(a.start)}`);if(msg)toast(msg);rerender()}
ACT.confirmappt=el=>{const a=apptOf(el.dataset.id),c=clientOf(a.clientId);a.status='confirmed';
  const r=queueMsg({kind:'confirm',client:c,appt:a,text:`Hi ${c.name.split(' ')[0]}, your ${apptLines(a)[0].name} at ${S.settings.salon} on ${lblD(a.date)} at ${tm(a.start)} is confirmed.`});
  log('Booking confirmed',`${c.name} · ${lblD(a.date)} ${tm(a.start)}`);
  toast(r.msg?`Confirmed. WhatsApp ${r.msg.status==='failed'?'failed: '+r.msg.err:'sent to '+c.name.split(' ')[0]}`:`Confirmed. No message sent (${r.skipped})`,r.msg&&r.msg.status==='failed'?'bad':'');rerender()};
ACT.confirmall=()=>{const l=apptsOn(addD(TODAY,1),effBranch()!=='all'?effBranch():homeBranch()).filter(a=>a.status==='booked');let ok=0,sk=0;l.forEach(a=>{a.status='confirmed';const c=clientOf(a.clientId);const r=queueMsg({kind:'confirm',client:c,appt:a,text:`Hi ${c.name.split(' ')[0]}, your booking on ${lblD(a.date)} at ${tm(a.start)} is confirmed.`});r.msg?ok++:sk++});log('Bulk confirm',`${l.length} bookings for tomorrow`);toast(`${l.length} confirmed · ${ok} messages sent${sk?` · ${sk} skipped (no consent)`:''}`);rerender()};
ACT.checkin=el=>{const a=apptOf(el.dataset.id);if(a.depositDue&&!a.depositPaid){toast('Deposit is still outstanding. Take it first or waive it.','bad');openAppt(a.id);return}setStatus(a,'checked_in',`${clientOf(a.clientId).name.split(' ')[0]} checked in`)};
ACT.startsvc=el=>setStatus(apptOf(el.dataset.id),'in_service','Service started');
ACT.finishsvc=el=>{const a=apptOf(el.dataset.id);setStatus(a,'completed','Service complete. Ready for payment.')};
ACT.paynow=el=>{closeModal();ui.tab.co='reg';ui.sel.ticket=el.dataset.id;go('checkout')};
ACT.takedep=el=>{const a=apptOf(el.dataset.id);openModal({size:'sm',titleText:'Take deposit',data:{m:'card'},title:()=>`<h2>Take deposit</h2><small class="muted">${R(a.depositDue)} for ${esc(clientOf(a.clientId).name)}</small>`,
  body:()=>{const d=ui.modal.data;return `${field('Payment method',`<select class="select" data-m="m">${opts([['card','Card'],['eft','EFT'],['cash','Cash']],d.m)}</select>`)}<p class="sm muted" style="margin-top:10px">The deposit is held as a customer liability and credited against the final invoice.</p>`},
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="takedep_ok" data-id="${a.id}">Record ${R(a.depositDue)}</button>`})};
ACT.takedep_ok=el=>{const a=apptOf(el.dataset.id);takeDeposit(a,ui.modal.data.m);log('Deposit received',`${R(a.depositDue)} · ${clientOf(a.clientId).name}`);toast('Deposit recorded');openAppt(a.id);rerender()};
ACT.noshow=el=>{const a=apptOf(el.dataset.id);cancelAppt(a,{noShow:true,keepDeposit:S.settings.noShowKeep});toast('Marked as no-show'+(a.depositKept?'. Deposit retained.':''));rerender()};
ACT.cancelappt=el=>{const a=apptOf(el.dataset.id);const late=diffD(a.date,TODAY)*1440+(a.start-CLOCK)<S.settings.cancelHours*60;
  openModal({size:'sm',titleText:'Cancel booking',data:{reason:'Client request',keep:late&&S.settings.noShowKeep},
   title:()=>`<h2>Cancel booking</h2><small class="muted">${esc(clientOf(a.clientId).name)} · ${lblD(a.date)} ${tm(a.start)}</small>`,
   body:()=>{const d=ui.modal.data;return `<div class="stack">${late?callout(`This is inside the ${S.settings.cancelHours}-hour cancellation window.`,'warn','alert'):''}${field('Reason',`<select class="select" data-m="reason">${opts(['Client request','Client unwell','Stylist unavailable','Salon closed','Duplicate booking'].map(x=>[x,x]),d.reason)}</select>`)}${a.depositPaid?`<label class="row"><input type="checkbox" class="perm" data-m="keep" ${d.keep?'checked':''}> Keep the ${R(a.depositDue)} deposit (late cancellation)</label>`:''}</div>`},
   foot:()=>`<button class="btn" data-a="close">Keep booking</button><button class="btn bad" data-a="cancel_ok" data-id="${a.id}">Cancel booking</button>`})};
ACT.cancel_ok=el=>{const a=apptOf(el.dataset.id),d=ui.modal.data;cancelAppt(a,{keepDeposit:d.keep,reason:d.reason});closeModal();
  const w=S.waitlist.find(w=>w.status==='waiting'&&staffOf(a.staffId).skills.includes(svcOf(w.svcId).skill)&&(!w.branch||w.branch===a.branch));
  toast(w?`Cancelled. ${clientOf(w.clientId).name} is on the waiting list for this kind of slot.`:'Booking cancelled');rerender()};
ACT.resched=el=>{const a=apptOf(el.dataset.id);openModal({size:'sm',titleText:'Reschedule',data:{date:a.date,start:String(a.start),staffId:a.staffId},
  title:()=>`<h2>Reschedule</h2><small class="muted">${esc(clientOf(a.clientId).name)}</small>`,
  body:()=>{const d=ui.modal.data,st=practitioners(a.branch).filter(s=>apptLines(a).every(l=>l.addon||s.skills.includes(l.skill)));
    const test={...a,date:d.date,start:+d.start,staffId:d.staffId},c=findConflict(test,a.id),hr=openHours(a.branch,d.date)||[GRID_START,GRID_END];
    let to='';for(let t=hr[0];t+a.dur<=hr[1];t+=15){const busy=findConflict({...a,date:d.date,start:t,staffId:d.staffId},a.id);to+=`<option value="${t}" ${+d.start===t?'selected':''}>${tm(t)}${busy?' · unavailable':''}</option>`}
    const nx=c?nextAvailable(a.branch,d.staffId,a.lines.map(l=>l.svcId),d.date):null;
    return `<div class="stack">${field('Date',`<input type="date" class="input" data-m="date" id="rs-date" value="${d.date}">`)}${field('Practitioner',`<select class="select" id="rs-staff" data-m="staffId">${opts(st.map(s=>[s.id,s.name]),d.staffId)}</select>`)}${field('Time',`<select class="select" id="rs-time" data-m="start">${to}</select>`)}
    ${c?callout(c.msg,'bad','alert')+(nx?`<button class="btn sm" data-a="rs_use" data-date="${nx.date}" data-t="${nx.t}" data-s="${nx.staffId}">Use next free: ${lblD(nx.date)} ${tm(nx.t)}</button>`:''):callout('Slot is free.','good','check')}</div>`},
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="rs_ok" data-id="${a.id}">Move booking</button>`})};
ACT.rs_use=el=>{const d=ui.modal.data;d.date=el.dataset.date;d.start=el.dataset.t;d.staffId=el.dataset.s;renderModal()};
ACT.rs_ok=el=>{const a=apptOf(el.dataset.id),d=ui.modal.data,r=moveAppt(a,d.date,+d.start,d.staffId);if(r.error){toast(r.error.msg,'bad');return}
  log('Booking rescheduled',`${clientOf(a.clientId).name} → ${lblD(a.date)} ${tm(a.start)}`);closeModal();toast('Booking moved. Client will be notified.');if(a.status==='confirmed')a.status='booked';ui.date=a.date;rerender()};

/* ---- new booking ---- */
ACT.newbook=()=>openBooking({});
function openBooking(pre){
  const lb=effBranch()!=='all'?effBranch():null;
  const branch=pre.branch||lb||homeBranch();
  const d={clientId:pre.clientId||'',newName:'',newPhone:'',popia:true,date:pre.date||(ui.date<TODAY?TODAY:ui.date),branch,staffId:pre.staffId||'',start:String(pre.start||600),svcIds:pre.svcIds||[],assistId:'',notes:'',depNow:false,depM:'card',src:'phone'};
  if(ui.role==='stylist'){d.staffId=myStaff().id;d.branch=myStaff().branch}
  openModal({size:'lg',titleText:'New booking',data:d,
   onchange:(k,d)=>{if(k==='branch'){if(!practitioners(d.branch).some(s=>s.id===d.staffId))d.staffId='';d.svcIds=d.svcIds.filter(id=>svcOf(id).branches.includes(d.branch))}
     if(k==='staffId'&&d.staffId){const st=staffOf(d.staffId);d.svcIds=d.svcIds.filter(id=>svcOf(id).addon||st.skills.includes(svcOf(id).skill))}},
   title:()=>`<h2>New booking</h2><small class="muted">Availability is checked live against staff, rooms and chairs</small>`,
   body:bookingBody,foot:()=>{const d=ui.modal.data,c=bkConflict(d),ok=!c&&d.svcIds.length&&d.staffId&&(d.clientId&&d.clientId!=='new'||(d.clientId==='new'&&d.newName.trim()));
     return `<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="bk_ok" ${ok?'':'disabled'}>Create booking</button>`}});
}
function bkTest(d){const lines=d.svcIds.map(id=>({svcId:id}));const dur=sum(d.svcIds,id=>svcOf(id).dur)||30;return {type:'appt',branch:d.branch,date:d.date,start:+d.start,dur,staffId:d.staffId,clientId:d.clientId&&d.clientId!=='new'?d.clientId:null,lines,status:'booked'}}
function bkConflict(d){if(!d.staffId)return null;if(!d.svcIds.length)return null;return findConflict(bkTest(d))}
function bookingBody(){
  const d=ui.modal.data,lb=effBranch()!=='all'?effBranch():null,t=bkTest(d),c=bkConflict(d);
  const svcs=S.services.filter(s=>s.active&&s.branches.includes(d.branch)&&(!d.staffId||s.addon||staffOf(d.staffId).skills.includes(s.skill)));
  const tot=sum(d.svcIds,id=>priceFor(svcOf(id),d.branch)),dep=depositFor(tot),dur=sum(d.svcIds,id=>svcOf(id).dur);
  const cl=d.clientId&&d.clientId!=='new'?clientOf(d.clientId):null;
  const aller=cl&&cl.allergy&&d.svcIds.some(id=>cl.allergy.cats.includes(svcOf(id).cat));
  const hr=openHours(d.branch,d.date)||[GRID_START,GRID_END];let to='';
  for(let m=hr[0];m<hr[1];m+=15){const busy=d.staffId&&d.svcIds.length?findConflict({...t,start:m}):null;to+=`<option value="${m}" ${+d.start===m?'selected':''}>${tm(m)}${busy?' · busy':''}</option>`}
  const nx=c&&d.svcIds.length?nextAvailable(d.branch,d.staffId,d.svcIds,d.date):null;
  const sorted=[...S.clients].sort((a,b)=>a.name.localeCompare(b.name));
  const byCat=CATS.filter(x=>x.id!=='retail'&&x.id!=='member').map(ct=>({ct,l:svcs.filter(s=>s.cat===ct.id)})).filter(x=>x.l.length);
  return `<div class="grid g-3-2" style="gap:20px"><div class="stack">
    <div class="fgrid">
     ${field('Client',`<select class="select" id="bk-client" data-m="clientId"><option value="">Choose a client…</option>${opts([['new','＋ New client'],...sorted.map(c=>[c.id,c.name])],d.clientId)}</select>`,'full')}
     ${d.clientId==='new'?`${field('Full name',`<input class="input" id="bk-nn" data-m="newName" value="${esc(d.newName)}" placeholder="e.g. Zinhle Mokoena">`)}${field('Mobile',`<input class="input" id="bk-np" data-m="newPhone" value="${esc(d.newPhone)}" placeholder="+27 82 000 0000">`)}<label class="row full" style="grid-column:1/-1"><input type="checkbox" class="perm" data-m="popia" ${d.popia?'checked':''}> Client consents to their details being stored (POPIA)</label>`:''}
     ${aller?`<div class="full" style="grid-column:1/-1">${callout(`<b>Allergy on file:</b> ${esc(cl.allergy.t)}`,'warn','alert')}</div>`:''}
     ${field('Branch',`<select class="select" id="bk-br" data-m="branch" ${lb?'disabled':''}>${opts(BRANCHES.map(b=>[b.id,b.name]),d.branch)}</select>`)}
     ${field('Practitioner',`<select class="select" id="bk-st" data-m="staffId" ${ui.role==='stylist'?'disabled':''}><option value="">Choose…</option>${opts(practitioners(d.branch).map(s=>[s.id,`${s.name} · ${s.title}`]),d.staffId)}</select>`)}
     ${field('Date',`<input type="date" class="input" id="bk-date" data-m="date" value="${d.date}" min="${TODAY}">`)}
     ${field('Start time',`<select class="select" id="bk-time" data-m="start">${to}</select>`)}
    </div>
    <div><div class="lbl" style="margin-bottom:6px">Services</div>${byCat.map(x=>`<div style="margin-bottom:8px"><div class="xs muted" style="margin-bottom:4px">${x.ct.name}</div><div class="chips">${x.l.map(s=>`<button type="button" class="chipsel ${d.svcIds.includes(s.id)?'on':''}" data-a="bksvc" data-id="${s.id}">${esc(s.name.replace(' (add-on)',''))}${s.addon?' +':''} · ${R(priceFor(s,d.branch))}</button>`).join('')}</div></div>`).join('')||'<div class="muted sm">No services match this practitioner.</div>'}</div>
    <div class="fgrid">${field('Assistant (shared service, optional)',`<select class="select" id="bk-as" data-m="assistId"><option value="">None</option>${opts(practitioners(d.branch).filter(s=>s.id!==d.staffId).map(s=>[s.id,s.name]),d.assistId)}</select>`)}${field('Source',`<select class="select" id="bk-src" data-m="src">${opts([['phone','Phone'],['whatsapp','WhatsApp'],['walkin','Walk-in'],['online','Online']],d.src)}</select>`)}
    ${field('Notes',`<textarea class="textarea" id="bk-notes" data-m="notes" placeholder="Reference photos, preferences, formula notes…">${esc(d.notes)}</textarea>`,'full')}</div>
  </div>
  <div class="stack"><div class="card" style="box-shadow:none"><div class="card-h"><h3>Summary</h3></div><div class="card-b">
    ${d.svcIds.map(id=>`<div class="kv"><span>${esc(svcOf(id).name.replace(' (add-on)',''))}</span><b class="num">${R(priceFor(svcOf(id),d.branch))}</b></div>`).join('')||'<div class="muted sm">Pick at least one service.</div>'}
    <div class="kv tot"><span>Total</span><span class="num">${R(tot)}</span></div><div class="kv muted sm"><span>Duration</span><span>${dur?dur+' min':'–'}${d.svcIds.length&&d.staffId?` · ends ${tm(+d.start+dur)}`:''}</span></div>
    ${dep?`<div class="divider"></div><div class="kv"><span>Deposit (${Math.round(S.settings.depositPct*100)}%)</span><b class="num">${R(dep)}</b></div><label class="row sm"><input type="checkbox" class="perm" data-m="depNow" ${d.depNow?'checked':''}> Received now</label>${d.depNow?`<select class="select" style="margin-top:6px" data-m="depM" id="bk-dm">${opts([['card','Card'],['eft','EFT'],['cash','Cash']],d.depM)}</select>`:''}`:''}
  </div></div>
  ${!d.staffId||!d.svcIds.length?callout('Choose a practitioner and at least one service to check availability.'):c?callout(`<b>Cannot book this slot.</b> ${esc(c.msg)}`,'bad','alert')+(nx?`<button class="btn sm" data-a="bk_use" data-date="${nx.date}" data-t="${nx.t}" data-s="${nx.staffId}">Next free: ${lblD(nx.date)} ${tm(nx.t)}</button>`:''):callout('Slot is free. Practitioner, chair and room are available.','good','check')}
  </div></div>`;
}
ACT.bksvc=el=>{const d=ui.modal.data,id=el.dataset.id;d.svcIds=d.svcIds.includes(id)?d.svcIds.filter(x=>x!==id):[...d.svcIds,id];renderModal()};
ACT.bk_use=el=>{const d=ui.modal.data;d.date=el.dataset.date;d.start=el.dataset.t;d.staffId=el.dataset.s;renderModal()};
ACT.bk_ok=()=>{
  const d=ui.modal.data;let cid=d.clientId;
  const c=bkConflict(d);if(c){toast(c.msg,'bad');return}
  if(cid==='new'){const n={id:'C'+pad(S.clients.length+1)+'0',name:d.newName.trim(),phone:d.newPhone.trim(),email:'',bday:'',joined:TODAY,allergy:null,branch:d.branch,src:'Phone',w:1,pref:'',consent:{popia:d.popia,whatsapp:d.popia,email:false,sms:false,marketing:false},ptsAdj:0};S.clients.push(n);cid=n.id;log('Client created',n.name)}
  const r=createAppt({branch:d.branch,date:d.date,start:+d.start,staffId:d.staffId,clientId:cid,lines:d.svcIds.map(id=>({svcId:id})),src:d.src,notes:d.notes,assistId:d.assistId||null,assistPct:d.assistId?20:0});
  if(r.error){toast(r.error.msg,'bad');return}
  if(d.depNow&&r.appt.depositDue)takeDeposit(r.appt,d.depM);
  log('Booking created',`${clientOf(cid).name} · ${lblD(d.date)} ${tm(+d.start)} · ${apptLines(r.appt).map(s=>s.name).join(' + ')}`);
  if(ui.modal.waitId){const w=S.waitlist.find(x=>x.id===ui.modal.waitId);if(w)w.status='booked'}
  closeModal();ui.date=d.date;ui.calMode='day';toast(`Booked ${clientOf(cid).name.split(' ')[0]} for ${lblD(d.date)} at ${tm(+d.start)}`);if(ui.view!=='calendar'&&allowed('calendar'))go('calendar');else rerender();
};
ACT.newblock=()=>{const st=calStaff()[0];openModal({size:'sm',titleText:'Block time',data:{staffId:st.id,date:ui.date,start:'780',dur:'30',title:'Lunch'},
  title:()=>`<h2>Block time</h2><small class="muted">Breaks, training or admin. Clients cannot book over it.</small>`,
  body:()=>{const d=ui.modal.data;return `<div class="fgrid">${field('Practitioner',`<select class="select" id="bl-st" data-m="staffId">${opts(calStaff().map(s=>[s.id,s.name]),d.staffId)}</select>`,'full')}${field('Date',`<input type="date" class="input" id="bl-d" data-m="date" value="${d.date}">`)}${field('Start',`<input type="time" class="input" id="bl-s" data-m="start_t" value="${tm(+d.start)}" step="900">`)}${field('Duration (min)',`<input type="number" class="input" id="bl-du" data-m="dur" value="${d.dur}" min="15" step="15">`)}${field('Label',`<input class="input" id="bl-t" data-m="title" value="${esc(d.title)}">`)}</div>`},
  onchange:(k,d)=>{if(k==='start_t'){const [h,m]=d.start_t.split(':').map(Number);d.start=String(h*60+m)}},
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="bl_ok">Block time</button>`})};
ACT.bl_ok=()=>{const d=ui.modal.data;const r=createAppt({type:'block',branch:staffOf(d.staffId).branch,date:d.date,start:+d.start,dur:+d.dur,staffId:d.staffId,title:d.title||'Blocked',lines:[],status:'confirmed',clientId:null});
  if(r.error){toast(r.error.msg,'bad');return}closeModal();toast('Time blocked');rerender()};
ACT.clock=el=>{const st=ui.role==='stylist'?myStaff():staffOf(el.dataset.staff);const dir=el.dataset.dir;let rec=S.attendance.find(x=>x.staffId===st.id&&x.date===TODAY);
  if(dir==='in'&&!rec){const h=shiftFor(st,TODAY)||[480,1080];S.attendance.push({id:'AT'+S.attendance.length,staffId:st.id,date:TODAY,in:CLOCK,out:null,status:CLOCK>h[0]+10?'late':'ok'});toast(`${st.name.split(' ')[0]} clocked in at ${tm(CLOCK)}`)}
  if(dir==='out'&&rec){rec.out=CLOCK;toast(`Clocked out at ${tm(CLOCK)}`)}log('Attendance',`${st.name} clocked ${dir} ${tm(CLOCK)}`);rerender()};

/* ---- waiting list ---- */
function waitBody(){
  const l=S.waitlist.filter(w=>w.status==='waiting'&&(effBranch()==='all'||!w.branch||w.branch===effBranch()));
  return card('Waiting list',l.length?`<div class="tbl-wrap"><table><thead><tr><th>Client</th><th>Wants</th><th>Preferred</th><th>Note</th><th>Next opening</th><th></th></tr></thead><tbody>${l.map(w=>{const br=w.branch||(w.staffId&&w.staffId!=='any'?staffOf(w.staffId).branch:homeBranch());const nx=nextAvailable(br,w.staffId,[w.svcId],w.date<TODAY?TODAY:w.date);
    return `<tr><td><b>${esc(clientOf(w.clientId).name)}</b></td><td>${esc(svcOf(w.svcId).name)}</td><td>${lblD(w.date)} · ${w.staffId==='any'?'Any stylist':esc(staffOf(w.staffId).name)}</td><td class="muted">${esc(w.note)}</td><td>${nx?`${pill(lblD(nx.date)+' '+tm(nx.t),'good')}`:pill('None in 3 weeks','warn')}</td><td class="right"><button class="btn sm pri" data-a="wlbook" data-id="${w.id}">Book</button> <button class="btn sm ghost" data-a="wlrm" data-id="${w.id}">Remove</button></td></tr>`}).join('')}</tbody></table></div>`:empty('Nobody on the waiting list.'),{flush:1,sub:'When a booking is cancelled, matching clients are suggested'});
}
ACT.wlbook=el=>{const w=S.waitlist.find(x=>x.id===el.dataset.id),br=w.branch||(w.staffId!=='any'?staffOf(w.staffId).branch:'rb'),nx=nextAvailable(br,w.staffId,[w.svcId],w.date<TODAY?TODAY:w.date);
  openBooking({clientId:w.clientId,svcIds:[w.svcId],branch:br,staffId:nx?nx.staffId:(w.staffId!=='any'?w.staffId:''),date:nx?nx.date:w.date,start:nx?nx.t:600});
  ui.modal.waitId=w.id;};
ACT.wlrm=el=>{S.waitlist.find(x=>x.id===el.dataset.id).status='removed';toast('Removed from waiting list');renderMain()};

/* ---- online booking page (client facing preview) ---- */
function onlineBody(){
  const o=ui.ob,br=o.branch||homeBranch(),steps=['Service','Stylist','Time','Details'];
  let inner='';
  if(o.done){const a=apptOf(o.done);inner=`<div class="center" style="padding:18px 0"><div style="width:54px;height:54px;border-radius:99px;background:var(--good-soft);color:var(--good);display:grid;place-items:center;margin:0 auto 10px">${ico('check').replace('<svg','<svg width="28" height="28"')}</div><h2>You're booked!</h2><p class="muted" style="margin:6px 0 14px">${lblLong(a.date)} at ${tm(a.start)} with ${esc(staffOf(a.staffId).name.split(' ')[0])}</p>${a.depositDue&&!a.depositPaid?`<p class="sm">A deposit of <b>${R(a.depositDue)}</b> secures this booking.</p><div style="margin-top:10px">${btn('Pay deposit (demo)','ob_pay',{c:'pri',d:{id:a.id}})}</div>`:`<p class="sm muted">A WhatsApp confirmation will be sent.</p>`}<div style="margin-top:14px">${btn('Make another booking','ob_reset')}</div></div>`}
  else if(o.step===0){
    const svcs=S.services.filter(s=>s.active&&!s.addon&&s.branches.includes(br));
    inner=`${field('Branch',`<select class="select" id="ob-br" data-a-change="ob_branch">${opts(BRANCHES.map(b=>[b.id,b.name+' – '+b.address]),br)}</select>`)}<div style="height:10px"></div>`+CATS.filter(c=>svcs.some(s=>s.cat===c.id)).map(c=>`<div class="lbl" style="margin:10px 0 6px">${c.name}</div><div class="stack" style="gap:6px">${svcs.filter(s=>s.cat===c.id).map(s=>`<div class="opt ${o.svcIds?.includes(s.id)?'on':''}" data-a="ob_svc" data-id="${s.id}"><div style="flex:1"><b>${esc(s.name)}</b><div class="xs muted">${s.dur} min</div></div><b class="num">${R(priceFor(s,br))}</b></div>`).join('')}</div>`).join('');
  }else if(o.step===1){
    const elig=practitioners(br).filter(s=>o.svcIds.every(id=>svcOf(id).addon||s.skills.includes(svcOf(id).skill)));
    inner=`<div class="stack" style="gap:6px"><div class="opt ${o.staffId==='any'?'on':''}" data-a="ob_staff" data-id="any">${av('Any','var(--accent)')}<div><b>Any available stylist</b><div class="xs muted">Earliest availability</div></div></div>${elig.map(s=>`<div class="opt ${o.staffId===s.id?'on':''}" data-a="ob_staff" data-id="${s.id}">${stAv(s)}<div><b>${esc(s.name)}</b><div class="xs muted">${esc(s.title)}</div></div></div>`).join('')}</div>`;
  }else if(o.step===2){
    const days=[...Array(7)].map((_,i)=>addD(TODAY,i)).filter(d=>openHours(br,d));
    const slots=freeSlots(o.date||days[0],br,o.staffId,o.svcIds);
    inner=`<div class="chips" style="margin-bottom:12px">${days.map(d=>`<button class="chipsel ${(o.date||days[0])===d?'on':''}" data-a="ob_date" data-d="${d}">${lblD(d)}</button>`).join('')}</div>${slots.length?`<div class="slots">${slots.map(s=>`<button class="slot ${o.time===s.t&&o.slotStaff===s.staffId?'on':''}" data-a="ob_time" data-t="${s.t}" data-s="${s.staffId}">${tm(s.t)}</button>`).join('')}</div>`:empty('No availability this day. Try another date.')}`;
  }else{
    const tot=sum(o.svcIds,id=>priceFor(svcOf(id),br)),dep=depositFor(tot);
    inner=`<div class="fgrid">${field('Your name',`<input class="input" id="ob-n" data-ob="name" value="${esc(o.name||'')}" placeholder="Full name">`,'full')}${field('Mobile number',`<input class="input" id="ob-p" data-ob="phone" value="${esc(o.phone||'')}" placeholder="+27 …" inputmode="tel">`,'full')}</div><label class="row sm" style="margin:10px 0"><input type="checkbox" class="perm" data-ob="consent" ${o.consent?'checked':''}> I agree to my details being stored to manage my booking (POPIA)</label>
    <div class="card" style="box-shadow:none"><div class="card-b">${o.svcIds.map(id=>`<div class="kv"><span>${esc(svcOf(id).name)}</span><b class="num">${R(priceFor(svcOf(id),br))}</b></div>`).join('')}<div class="kv"><span class="muted">${lblD(o.date)} at ${tm(o.time)}</span><span class="muted">${esc(staffOf(o.slotStaff).name.split(' ')[0])}</span></div><div class="kv tot"><span>Total</span><span class="num">${R(tot)}</span></div>${dep?`<div class="callout warn" style="margin-top:8px">${ico('info')}<div>A ${R(dep)} deposit is required to secure this booking.</div></div>`:''}</div></div>`;
  }
  const canNext=o.step===0?o.svcIds?.length:o.step===1?!!o.staffId:o.step===2?o.time!=null:o.name&&o.phone&&o.consent;
  return `<div class="grid g-2-1"><div class="card" style="max-width:460px;width:100%;margin:0 auto"><div class="card-h"><div><h3>${esc(S.settings.salon)}</h3><small>Book online · ${o.done?'Done':`Step ${o.step+1} of 4: ${steps[o.step]}`}</small></div></div><div class="card-b">${o.done?'':`<div class="stepper">${steps.map((_,i)=>`<i class="${i<=o.step?'on':''}"></i>`).join('')}</div>`}${inner}${o.done?'':`<div class="row" style="margin-top:16px;justify-content:space-between">${o.step>0?btn('Back','ob_back'):'<span></span>'}${btn(o.step===3?'Confirm booking':'Continue','ob_next',{c:'pri',dis:!canNext})}</div>`}</div></div>
  <div class="stack">${card('How it works',`<p class="sm muted">This is the page clients use to book themselves. It uses the same availability engine as the calendar, so online bookings can never double-book a stylist, chair or room.</p><ul class="sm muted" style="padding-left:18px;margin:10px 0 0;line-height:1.7"><li>Shows only services offered at the chosen branch</li><li>Only offers stylists with the right skill</li><li>Applies your deposit rule automatically</li><li>Online bookings arrive as “Awaiting confirmation”</li></ul>`)}${card('Try it',`<p class="sm muted">Pick a service, choose a time and confirm. The booking will appear in the calendar immediately.</p>`)}</div></div>`;
}
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.ob!==undefined){ui.ob[el.dataset.ob]=el.type==='checkbox'?el.checked:el.value;if(el.type==='checkbox'||el.dataset.ob==='consent')renderMain();else{const b=$('[data-a="ob_next"]');if(b)b.disabled=!(ui.ob.name&&ui.ob.phone&&ui.ob.consent)}}});
ACT.ob_branch=el=>{ui.ob={step:0,branch:el.value,svcIds:[]};renderMain()};
ACT.ob_svc=el=>{const o=ui.ob;o.svcIds=o.svcIds||[];const id=el.dataset.id;o.svcIds=o.svcIds.includes(id)?o.svcIds.filter(x=>x!==id):[...o.svcIds,id];renderMain()};
ACT.ob_staff=el=>{ui.ob.staffId=el.dataset.id;renderMain()};
ACT.ob_date=el=>{ui.ob.date=el.dataset.d;ui.ob.time=null;renderMain()};
ACT.ob_time=el=>{ui.ob.time=+el.dataset.t;ui.ob.slotStaff=el.dataset.s;renderMain()};
ACT.ob_back=()=>{ui.ob.step--;renderMain()};
ACT.ob_reset=()=>{ui.ob={step:0,branch:ui.ob.branch,svcIds:[]};renderMain()};
ACT.ob_next=()=>{const o=ui.ob;
  if(o.step===2&&!o.date)o.date=addD(TODAY,0);
  if(o.step<3){o.step++;if(o.step===2&&!o.date){const d=[...Array(7)].map((_,i)=>addD(TODAY,i)).find(d=>openHours(o.branch||homeBranch(),d));o.date=d}renderMain();return}
  const br=o.branch||homeBranch();let c=S.clients.find(x=>x.phone.replace(/\s/g,'')===o.phone.replace(/\s/g,''));
  if(!c){c={id:'C'+pad(S.clients.length+1)+'0',name:o.name,phone:o.phone,email:'',bday:'',joined:TODAY,allergy:null,branch:br,src:'Online',w:1,pref:'',consent:{popia:true,whatsapp:true,email:false,sms:false,marketing:false},ptsAdj:0};S.clients.push(c)}
  const r=createAppt({branch:br,date:o.date,start:o.time,staffId:o.slotStaff,clientId:c.id,lines:o.svcIds.map(id=>({svcId:id})),src:'online',status:'booked'});
  if(r.error){toast(r.error.msg,'bad');o.step=2;o.time=null;renderMain();return}
  log('Online booking',`${c.name} · ${lblD(o.date)} ${tm(o.time)}`);o.done=r.appt.id;renderMain();toast('Online booking received');renderRail()};
ACT.ob_pay=el=>{const a=apptOf(el.dataset.id);takeDeposit(a,'card');a.status='confirmed';toast('Deposit paid. Booking confirmed.');renderMain()};
