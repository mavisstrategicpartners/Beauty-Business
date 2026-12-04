'use strict';
/* Two-way text: a client replies to a reminder ("1" to confirm, "2" to reschedule) and the booking updates itself.
   The SMS/WhatsApp provider is pointed at POST /api/webhooks/inbound (header x-webhook-key) with {slug, from, text, id?, channel?}.
   Safe by design: a reply can confirm a booking, cancel one that has no deposit, or flag one for staff. Money is never moved here. */
const Store=require('./store'),Audit=require('./audit'),INT=require('./integrations'),B=require('./booking');
const zaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg'}).format(new Date());
const WORDS={confirm:['YES','Y','CONFIRM','OK','1'],change:['2','CHANGE','RESCHEDULE','MOVE'],cancel:['NO','N','CANCEL']};
const kindOf=(t)=>{const w=String(t||'').trim().split(/\s+/)[0].toUpperCase().replace(/[^A-Z0-9]/g,'');return Object.keys(WORDS).find(k=>WORDS[k].includes(w))||null};
async function handle(db,{slug,from,text,id,channel}){
  const t=db.prepare("SELECT * FROM tenants WHERE slug=? AND status IN ('active','trial','past_due')").get(String(slug||'').toLowerCase());
  if(!t)throw B.fail(404,'Unknown business');
  const phone=B.normPhone(from);if(!B.phoneOk(phone))throw B.fail(400,'A valid sender number is required');
  const S=Store.loadAll(db,t.id),c=S.clients.find(x=>B.normPhone(x.phone)===phone);
  if(!c)return {ok:true,matched:false};                                   // unknown sender: say nothing, reveal nothing
  const today=zaToday(),salon=S.settings.salon||t.name;
  const a=S.appts.filter(x=>x.clientId===c.id&&x.date>=today&&['booked','confirmed'].includes(x.status)).sort((p,q)=>(p.date+String(p.start).padStart(4,'0')).localeCompare(q.date+String(q.start).padStart(4,'0')))[0];
  const k=kindOf(text);let reply,action='none';
  const when=a?`${a.date} at ${String(Math.floor(a.start/60)).padStart(2,'0')}:${String(a.start%60).padStart(2,'0')}`:'';
  if(!a)reply=`Hi, we could not find an upcoming booking for this number. Please call ${salon}.`;
  else if(!k)reply=`${salon}: reply 1 to confirm your booking on ${when}, or 2 if you need to change it.`;
  else if(k==='confirm'){action=a.status==='confirmed'?'already':'confirmed';a.status='confirmed';a.clientReply={kind:'confirm',at:Date.now()};reply=`Thank you, your booking on ${when} is confirmed. See you at ${salon}!`}
  else if(k==='change'){action='change_requested';a.clientReply={kind:'change',at:Date.now()};reply=`No problem. ${salon} will contact you shortly to find a new time for ${when}.`}
  else{ // cancel
    if(a.depositPaid){action='cancel_requested';a.clientReply={kind:'cancel',at:Date.now()};reply=`We have noted that you cannot make ${when}. ${salon} will contact you about your deposit.`}
    else{action='cancelled';a.status='cancelled';a.cancelReason='Client replied to cancel';a.clientReply={kind:'cancel',at:Date.now()};reply=`Your booking on ${when} has been cancelled. We hope to see you soon at ${salon}.`}
  }
  db.tx(()=>{
    if(a&&action!=='none'&&action!=='already'||(a&&action==='already')){Store.writeKeys(db,t.id,S,['appts'])}
    if(a&&k)Audit.append(db,t.id,{who:'Client reply',role:'client',action:'Client text reply',detail:`${a.id} · ${action} · ${c.name}`});
    INT.enqueue(db,t.id,{channel:channel==='whatsapp'?'whatsapp':'sms',to:'+'+phone.replace(/^\+/,''),body:reply,idem:'reply:'+(id||(Date.now()+':'+phone))});
  });
  await INT.pump(db,t.id);
  return {ok:true,matched:true,action,appt:a&&a.id};
}
module.exports={handle,kindOf};
