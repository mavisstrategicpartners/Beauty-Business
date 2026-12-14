'use strict';
/* Outbound integrations behind one adapter interface. Every adapter here is a SIMULATOR so the whole flow
   (idempotent queue, retries with back-off, delivery receipts, failure handling) works end to end.
   To go live, replace the body of `send()` in an adapter with the provider's API call; nothing else changes. */
const crypto=require('node:crypto');
const {rid}=require('./db');
const MAX_ATTEMPTS=4,BACKOFF=[0,60e3,5*60e3,30*60e3];
const hashN=(s)=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h};
/* Per-database settings: simulate (dev/demo only) and the monthly message allowance of a business's plan. */
const CTX=new WeakMap();
const configure=(db,o)=>CTX.set(db,o);
const ctxOf=(db)=>CTX.get(db)||{simulate:true};
/* In production a channel with no provider credentials FAILS visibly (message goes to 'dead', an alert is raised)
   instead of pretending to send. */
const NOT_CONNECTED=(what)=>({ok:false,permanent:true,err:`${what} is not connected on this platform yet`});
const e164=(n)=>{let d=String(n||'').replace(/[^\d+]/g,'');if(d.startsWith('+'))d=d.slice(1);if(d.startsWith('00'))d=d.slice(2);if(/^0\d{9}$/.test(d))d='27'+d.slice(1);return /^\d{9,15}$/.test(d)?d:null};
const tname=(db,t)=>{const r=db.prepare('SELECT name FROM tenants WHERE id=?').get(t);return r&&r.name||'BeautyBusiness'};
const waParam=(x,max)=>String(x||'').replace(/[\r\n\t]+/g,' ').replace(/ {5,}/g,'    ').trim().slice(0,max);   // WhatsApp refuses newlines, tabs and long runs of spaces in a template variable
// provider answers: server errors and rate limits are retried, everything else is permanent
async function httpSend(url,init,pick){
  let r;try{r=await fetch(url,{...init,signal:AbortSignal.timeout(10000)})}catch(e){return {ok:false,err:'Provider unreachable: '+e.message}}
  let j={};try{j=await r.json()}catch{}
  if(r.ok){const id=pick(j);return id?{ok:true,providerId:id}:{ok:false,err:'Provider gave no message id'}}
  const msg=(j.error&&(j.error.message||j.error))||j.message||('HTTP '+r.status);
  return {ok:false,permanent:!(r.status>=500||r.status===429),err:String(msg).slice(0,200),status:r.status,code:j.error&&j.error.code};
}
/* WhatsApp Cloud API (Meta), ONE platform sender for every business. Business-started messages must use an approved
   template. One generic utility template is used with two variables: the salon's name and the message text, e.g.
   "Message from {{1}}: {{2}}  Reply STOP to stop." */
/* A business can connect its OWN WhatsApp Business number (Meta Cloud API). Then its messages leave from that number, use its own approved
   template, are billed to it by Meta, and do not count against the platform's monthly allowance. ctx.waOwn(tenant) returns its credentials or null. */
const waCfg=()=>({token:process.env.WHATSAPP_TOKEN||'',phone:process.env.WHATSAPP_PHONE_ID||'',template:process.env.WHATSAPP_TEMPLATE||'bb_message',lang:process.env.WHATSAPP_LANG||'en',ver:process.env.WHATSAPP_API_VERSION||'v21.0'});
const ADAPTERS={
  whatsapp:{name:'WhatsApp Business',async send(m,x={}){
    const to=e164(m.to_addr);if(!to)return {ok:false,permanent:true,err:'Invalid phone number'};
    const own=x.db&&ctxOf(x.db).waOwn?ctxOf(x.db).waOwn(m.tenant_id):null;
    if(own&&own.broken)return {ok:false,permanent:true,err:'Your WhatsApp connection needs attention ('+own.reason+'). Reconnect it in Settings → Integrations. This message was not sent from any other number.'};
    if(own){const body={messaging_product:'whatsapp',to,type:'template',template:{name:own.template,language:{code:own.lang},components:[{type:'body',parameters:[{type:'text',text:waParam(tname(x.db,m.tenant_id),60)},{type:'text',text:waParam(m.body,900)}]}]}};
      const r=await httpSend(`https://graph.facebook.com/${waCfg().ver}/${own.phoneId}/messages`,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+own.token},body:JSON.stringify(body)},j=>j.messages&&j.messages[0]&&j.messages[0].id);
      // an expired or revoked token (HTTP 401, Meta code 190) means the connection is broken: flag it so the owner and the platform see it
      if(!r.ok&&(r.status===401||r.code===190)&&ctxOf(x.db).waFail)ctxOf(x.db).waFail(m.tenant_id,r.err);
      return {...r,via:'own'}}
    const c=waCfg();
    if(!c.token||!c.phone){
      if(!x.simulate)return NOT_CONNECTED('WhatsApp');
      if(hashN(m.id)%23===0)return {ok:false,err:'Provider timeout'};
      return {ok:true,providerId:'wamid.'+crypto.randomBytes(8).toString('hex')}}
    const body={messaging_product:'whatsapp',to,type:'template',template:{name:c.template,language:{code:c.lang},components:[{type:'body',parameters:[{type:'text',text:waParam(tname(x.db,m.tenant_id),60)},{type:'text',text:waParam(m.body,900)}]}]}};
    return httpSend(`https://graph.facebook.com/${c.ver}/${c.phone}/messages`,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+c.token},body:JSON.stringify(body)},j=>j.messages&&j.messages[0]&&j.messages[0].id);
  }},
  /* Email through a transactional provider's HTTP API (Resend). Needed for password resets and notices. */
  email:{name:'Email',async send(m,x={}){
    if(!/^\S+@\S+\.\S+$/.test(m.to_addr))return {ok:false,permanent:true,err:'Invalid email address'};
    const key=process.env.EMAIL_API_KEY||'',from=process.env.EMAIL_FROM||'';
    if(!key||!from){if(!x.simulate)return NOT_CONNECTED('Email');return {ok:true,providerId:'msg_'+crypto.randomBytes(8).toString('hex')}}
    const subject=m.tenant_id==='platform'?'BeautyBusiness':tname(x.db,m.tenant_id);
    return httpSend('https://api.resend.com/emails',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({from,to:[m.to_addr],subject,text:m.body})},j=>j.id);
  }},
  /* SMS through BulkSMS (a South African provider, HTTP JSON API with a token id and secret). One platform account for every business. */
  sms:{name:'SMS',async send(m,x={}){
    const to=e164(m.to_addr);if(!to)return {ok:false,permanent:true,err:'Invalid phone number'};
    const id=process.env.SMS_TOKEN_ID||'',secret=process.env.SMS_TOKEN_SECRET||'';
    if(!id||!secret){if(!x.simulate)return NOT_CONNECTED('SMS');return {ok:true,providerId:'sms_'+crypto.randomBytes(6).toString('hex')}}
    const body={to:'+'+to,body:waParam(m.body,600).replace(/ {2,}/g,' '),encoding:'UNICODE'};   // UNICODE so names with accents arrive intact
    if(process.env.SMS_SENDER)body.from=String(process.env.SMS_SENDER).slice(0,11);
    return httpSend(process.env.SMS_API_URL||'https://api.bulksms.com/v1/messages',{method:'POST',headers:{'content-type':'application/json',authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64')},body:JSON.stringify(body)},
      j=>{const r=Array.isArray(j)?j[0]:j;return r&&r.id?String(r.id):null});
  }},
};
function enqueue(db,tenant,{channel,to,body,idem}){
  if(!ADAPTERS[channel])return {error:'Unknown channel'};
  const ex=db.prepare('SELECT * FROM outbox WHERE tenant_id=? AND idem=?').get(tenant,idem);
  if(ex)return {duplicate:true,message:ex};              // duplicate prevention: same key is never queued twice
  const x=ctxOf(db),own=channel==='whatsapp'&&x.waOwn&&x.waOwn(tenant)?'own':null;
  if(x.quota&&!own&&(channel==='whatsapp'||channel==='sms')){const q=x.quota(tenant);if(q!=null&&x.used(tenant)>=q)return {error:`The monthly allowance of ${q} WhatsApp/SMS messages is used up. Upgrade your plan for more.`,allowance:true}}
  const id=rid('o_'),now=Date.now();
  db.prepare('INSERT INTO outbox(id,tenant_id,channel,to_addr,body,idem,status,created,updated,via) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,tenant,channel,to,body,idem,'queued',now,now,own);
  return {message:db.prepare('SELECT * FROM outbox WHERE id=?').get(id)};
}
async function deliver(db,id){
  const m=db.prepare('SELECT * FROM outbox WHERE id=?').get(id);if(!m||m.status==='sent'||m.status==='delivered'||m.status==='dead')return m;
  const r=await ADAPTERS[m.channel].send(m,{db,simulate:ctxOf(db).simulate!==false}),att=m.attempts+1,now=Date.now();
  if(r.ok)db.prepare("UPDATE outbox SET status='sent',attempts=?,provider_id=?,err=NULL,updated=? WHERE id=?").run(att,r.providerId,now,id);
  else if(r.permanent||att>=MAX_ATTEMPTS)db.prepare("UPDATE outbox SET status='dead',attempts=?,err=?,updated=? WHERE id=?").run(att,r.err,now,id);
  else db.prepare("UPDATE outbox SET status='retry',attempts=?,err=?,next_at=?,updated=? WHERE id=?").run(att,r.err,now+BACKOFF[att]||60e3,now,id);
  return db.prepare('SELECT * FROM outbox WHERE id=?').get(id);
}
async function pump(db,tenant,{now=Date.now()}={}){
  const rows=db.prepare("SELECT id FROM outbox WHERE status IN ('queued','retry') AND next_at<=? "+(tenant?'AND tenant_id=? ':'')+'ORDER BY created LIMIT 50').all(...(tenant?[now,tenant]:[now]));
  let sent=0,failed=0;for(const r of rows){const o=await deliver(db,r.id);o.status==='sent'?sent++:failed++}
  return {processed:rows.length,sent,failed};
}
// provider webhook: delivery receipts (sent -> delivered/read)
function receipt(db,providerId,status){
  if(!['delivered','read','failed'].includes(status))return {error:'bad status'};
  const m=db.prepare('SELECT * FROM outbox WHERE provider_id=?').get(providerId);if(!m)return {error:'unknown message'};
  db.prepare('UPDATE outbox SET status=?,updated=? WHERE id=?').run(status==='failed'?'retry':status,Date.now(),m.id);return {ok:true};
}
/* Card-on-file gateway (simulated): idempotent per reference. */
/* Bank statement import. Reads the CSV exports South African banks produce (FNB, Standard Bank, Absa, Nedbank,
   Capitec, Discovery, TymeBank layouts and similar): auto-detects the delimiter, header row, date format and whether
   amounts are one signed column or separate debit/credit columns. Nothing is guessed silently: rows it cannot read
   come back in `skipped` with a reason so the person can see what was left out. */
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
function splitRows(text,delim){
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===delim){row.push(f);f=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()))rows.push(row);row=[]}
    else f+=c}
  row.push(f);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
function detectDelim(text){const lines=text.split(/\r?\n/).filter(l=>l.trim()).slice(0,30);let best=',',bs=0;
  for(const d of [',',';','\t','|']){const s=lines.filter(l=>l.split(d).length>=3).length;if(s>bs){bs=s;best=d}}return best}
function parseAmount(s){
  let v=String(s==null?'':s).trim();if(!v)return null;let neg=false;
  if(/^\(.*\)$/.test(v)){neg=true;v=v.slice(1,-1)}
  if(/\b(dr|debit)\.?$/i.test(v)){neg=true;v=v.replace(/\s*(dr|debit)\.?$/i,'')}else v=v.replace(/\s*(cr|credit)\.?$/i,'');
  if(/-$/.test(v)){neg=true;v=v.slice(0,-1)}
  v=v.replace(/[Rr]\s?|ZAR|\s| /g,'');if(v.startsWith('-')){neg=!neg;v=v.slice(1)}if(v.startsWith('+'))v=v.slice(1);
  if(!/^[\d.,']+$/.test(v))return null;v=v.replace(/'/g,'');
  const lc=v.lastIndexOf(','),ld=v.lastIndexOf('.');
  if(lc>=0&&ld>=0){v=lc>ld?v.replace(/\./g,'').replace(',','.'):v.replace(/,/g,'')}
  else if(lc>=0){v=/,\d{1,2}$/.test(v)&&v.indexOf(',')===lc?v.replace(',','.'):v.replace(/,/g,'')}
  const n=parseFloat(v);if(!isFinite(n))return null;return Math.round((neg?-n:n)*100)/100;
}
function dateFormat(samples){
  let dmy=0,mdy=0;
  for(const s of samples){const m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s);if(m){if(+m[1]>12)dmy++;if(+m[2]>12)mdy++}}
  return mdy>0&&dmy===0?'mdy':'dmy';   // South African banks are day-first unless the data proves otherwise
}
function parseDate(s,fmt){
  s=String(s||'').trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?.*$/,'');let y,m,d,x;
  if((x=/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/.exec(s)))[y,m,d]=[+x[1],+x[2],+x[3]];
  else if((x=/^(\d{4})(\d{2})(\d{2})$/.exec(s)))[y,m,d]=[+x[1],+x[2],+x[3]];
  else if((x=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s))){let a=+x[1],b=+x[2];y=+x[3];if(fmt==='mdy')[a,b]=[b,a];[d,m]=[a,b]}
  else if((x=/^(\d{1,2})[ \-]([A-Za-z]{3})[a-z]*[ \-,]+(\d{2,4})$/.exec(s))){d=+x[1];m=MON[x[2].toLowerCase()];y=+x[3]}
  else return null;
  if(y<100)y+=2000;if(!m||m>12||d<1||d>31||y<2000||y>2100)return null;
  const dt=new Date(Date.UTC(y,m-1,d));if(dt.getUTCMonth()!==m-1)return null;return dt.toISOString().slice(0,10);
}
const HDR={date:/^(date|posting date|transaction date|trans date|value date|tran date)$/i,desc:/(desc|narrat|detail|reference|memo|particulars|transaction$)/i,amt:/^(amount|amt|value|transaction amount)$/i,debit:/(debit|money out|paid out|withdraw|dr$)/i,credit:/(credit|money in|paid in|deposit|cr$)/i,bal:/balance/i};
function parseBankCsv(csv){
  let text=String(csv||'').replace(/^﻿/,'');const delim=detectDelim(text),rows=splitRows(text,delim);
  const skipped=[],out=[];if(!rows.length)return {lines:[],skipped,detected:{delimiter:delim,error:'The file is empty.'}};
  let hi=-1;for(let i=0;i<Math.min(rows.length,15);i++){const r=rows[i].map(x=>x.trim());if(r.some(x=>HDR.date.test(x))&&r.some(x=>HDR.amt.test(x)||HDR.debit.test(x)||HDR.credit.test(x)))hi=hi<0?i:hi}
  let col={date:-1,desc:-1,amt:-1,debit:-1,credit:-1};
  if(hi>=0){const h=rows[hi].map(x=>x.trim());h.forEach((x,i)=>{for(const k of ['date','amt','debit','credit'])if(col[k]<0&&HDR[k].test(x))col[k]=i});h.forEach((x,i)=>{if(col.desc<0&&i!==col.date&&i!==col.amt&&i!==col.debit&&i!==col.credit&&!HDR.bal.test(x)&&HDR.desc.test(x))col.desc=i});
    if(col.desc<0)col.desc=h.findIndex((x,i)=>![col.date,col.amt,col.debit,col.credit].includes(i)&&!HDR.bal.test(x))}
  else{ // no header: first date-looking column, last parseable amount column, longest text in between
    const r=rows[0];col.date=r.findIndex(x=>parseDate(x,'dmy'));col.amt=r.length-1;while(col.amt>0&&parseAmount(r[col.amt])==null)col.amt--;col.desc=r.findIndex((x,i)=>i!==col.date&&i!==col.amt&&/[A-Za-z]/.test(x))}
  const data=rows.slice(hi+1);
  if(col.date<0||col.desc<0||(col.amt<0&&col.debit<0&&col.credit<0))return {lines:[],skipped,detected:{delimiter:delim,error:'Could not find the date, description and amount columns. Check the file is a CSV statement export.'}};
  const fmt=dateFormat(data.map(r=>String(r[col.date]||'').trim()));
  data.forEach((r,n)=>{
    const rn=n+hi+2,date=parseDate(r[col.date],fmt);let amt=null;
    if(col.amt>=0)amt=parseAmount(r[col.amt]);
    if(amt==null&&(col.debit>=0||col.credit>=0)){const d=col.debit>=0?parseAmount(r[col.debit]):null,c=col.credit>=0?parseAmount(r[col.credit]):null;if(d||c)amt=Math.round(((c||0)-Math.abs(d||0))*100)/100}
    const desc=String(r[col.desc]||'').replace(/\s+/g,' ').trim();
    if(!date){skipped.push({row:rn,reason:/total|balance|opening|closing/i.test(r.join(' '))?'summary row':'unreadable date'});return}
    if(amt==null||amt===0){skipped.push({row:rn,reason:'no amount'});return}
    out.push({date,desc:desc||'(no description)',amt});
  });
  return {lines:out,skipped,detected:{delimiter:delim===','?'comma':delim===';'?'semicolon':delim==='\t'?'tab':'pipe',header:hi>=0,dateFormat:fmt==='dmy'?'day first':'month first',split:col.amt<0}};
}
const INTEGRATIONS=[
  {id:'whatsapp',name:'WhatsApp Business',mode:'simulated',needs:'Meta-approved business account + message templates'},
  {id:'email',name:'Email (SMTP / transactional)',mode:'simulated',needs:'SMTP credentials or a provider API key'},
  {id:'sms',name:'SMS',mode:'simulated',needs:'BulkSMS account (SMS_TOKEN_ID, SMS_TOKEN_SECRET)'},
  {id:'card',name:'Card payments',mode:'simulated',needs:'Payment provider merchant account (e.g. PayFast, Yoco, Peach)'},
  {id:'bank',name:'Bank feed',mode:'simulated (CSV import)',needs:'Bank/aggregator API agreement'},
  {id:'accounting',name:'Accounting export',mode:'built in (CSV)',needs:'Optional: Xero / Sage connector'},
];
module.exports={configure,e164,enqueue,deliver,pump,receipt,parseBankCsv,INTEGRATIONS,ADAPTERS};
