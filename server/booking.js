'use strict';
/* Public online booking. The page at /book/<slug> talks to the endpoints registered here.
   Availability and clash rules come from the SAME engine the staff calendar uses (core.js + tax.js + engine.js,
   bundled into engine.bundle.js by build.py), run in an isolated vm context per request. */
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Store=require('./store'),Audit=require('./audit'),PF=require('./payfast');
const SRC=['core.js','tax.js','engine.js'];
let script=null;
function bundle(){
  if(script)return script;
  const f=path.join(__dirname,'engine.bundle.js');
  const code=fs.readFileSync(f,'utf8')+'\n;globalThis.__x={setS(v){S=v;loadBranches()},freeSlots,createAppt,findConflict,practitioners,svcOf,staffOf,BRANCHES,apptPrice,apptDur,takeDeposit,clientOf,depositFor,priceFor,openHours,TODAY,CLOCK,addD,dow,tm,lblD,isLive,brOf,CATS,clientStats,runAutos,queueMsg};';
  script=new vm.Script(code,{filename:'engine.bundle.js'});return script;
}
function engine(state,now){
  const ctx=vm.createContext({console:{log(){},warn(){},error(){}},API:{on:false},ui:{},__REAL_NOW:now||Date.now()});
  bundle().runInContext(ctx,{timeout:2000});const x=ctx.__x;x.setS(state);return x;
}
const DEFAULT_ONLINE={enabled:false,leadMin:120,daysAhead:60,text:'',svcIds:null};
const onlineCfg=(s)=>({...DEFAULT_ONLINE,...(s.settings&&s.settings.online||{})});
const slugify=(n)=>String(n||'salon').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'salon';
function uniqueSlug(db,name){let b=slugify(name),s=b,i=2;while(db.prepare('SELECT 1 FROM tenants WHERE slug=?').get(s))s=b+'-'+(i++);return s}
const fail=(code,message)=>Object.assign(new Error(message),{code});
const clean=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const normPhone=p=>{let d=String(p||'').replace(/[^\d+]/g,'');if(d.startsWith('00'))d='+'+d.slice(2);if(/^0\d{9}$/.test(d))d='+27'+d.slice(1);if(/^27\d{9}$/.test(d))d='+'+d;return d};
const phoneOk=p=>/^\+\d{9,15}$/.test(p);
const dateOk=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d+'T00:00:00Z'));

function register({R,db,cfg,pfFor}){
  const hits=new Map();const P=(m,p,f)=>R(m,p,f,{pub:true});
  const limit=(ip,key,max,win)=>{const k=key+'|'+ip,now=Date.now(),a=(hits.get(k)||[]).filter(t=>now-t<win);a.push(now);hits.set(k,a);if(hits.size>5000)for(const [kk,v] of hits)if(!v.some(t=>now-t<win))hits.delete(kk);if(a.length>max)throw fail(429,'Too many requests. Please wait a few minutes and try again.')};
  const tenantOf=(slug)=>{const t=db.prepare("SELECT * FROM tenants WHERE slug=? AND status IN ('active','trial','past_due')").get(String(slug||'').toLowerCase());if(!t)throw fail(404,'This booking page is not available.');return t};
  const tokenFor=(tid,ref)=>crypto.createHmac('sha256',cfg.secret).update('book|'+tid+'|'+ref).digest('base64url').slice(0,22);
  const tokOk=(tid,ref,t)=>{const a=Buffer.from(tokenFor(tid,ref)),b=Buffer.from(String(t||''));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
  function load(tid,ro){const s=ro?Store.loadShared(db,tid):Store.loadAll(db,tid);if(!ro)s.seq=s.seq||{};return s}
  function enabled(tid,ro){const s=load(tid,ro),o=onlineCfg(s);if(!o.enabled)throw fail(404,'Online booking is not switched on for this business.');return {s,o}}

  P('GET','/api/public/:slug/config',async(c)=>{
    limit(c.ip,'cfg',120,60e3);const t=tenantOf(c.params.slug),{s,o}=enabled(t.id,true),E=engine(s);
    const ids=o.svcIds&&o.svcIds.length?new Set(o.svcIds):null;
    const svcs=s.services.filter(v=>v.active!==false&&!v.addon&&(!ids||ids.has(v.id)));
    return {name:s.settings.salon,text:o.text,leadMin:o.leadMin,daysAhead:o.daysAhead,cancelHours:s.settings.cancelHours,depositPct:s.settings.depositPct,depositMin:s.settings.depositMinPrice,today:E.TODAY,
      branches:E.BRANCHES.map(b=>({id:b.id,name:b.name,city:b.city||'',address:b.address||'',open:b.open})),
      services:svcs.map(v=>({id:v.id,name:v.name,cat:v.cat,dur:v.dur,skill:v.skill,branches:v.branches,prices:Object.fromEntries(E.BRANCHES.filter(b=>v.branches.includes(b.id)).map(b=>[b.id,E.priceFor(v,b.id)]))})),
      cats:E.CATS.map(x=>({id:x.id,name:x.name})),
      staff:s.staff.filter(x=>x.bookable&&x.active!==false).map(x=>({id:x.id,name:x.name,title:x.title||'',branch:x.branch,skills:x.skills}))}});

  function slotsFor(s,o,E,q){
    const ids=String(q.svc||'').split(',').filter(Boolean);if(!ids.length||ids.length>6)throw fail(400,'Choose at least one service.');
    for(const id of ids){const v=E.svcOf(id);if(!v||v.active===false||(o.svcIds&&o.svcIds.length&&!o.svcIds.includes(id)))throw fail(400,'That service is not available online.')}
    const br=E.BRANCHES.find(b=>b.id===q.branch);if(!br)throw fail(400,'Choose a branch.');if(!dateOk(q.date))throw fail(400,'Choose a date.');
    if(q.date<E.TODAY||q.date>E.addD(E.TODAY,o.daysAhead))return {slots:[],reason:'That date is outside the booking window.'};
    const staffId=q.staff&&q.staff!=='any'?q.staff:'any';if(staffId!=='any'){const st=E.staffOf(staffId);if(!st||!st.bookable||st.active===false||st.branch!==br.id)throw fail(400,'That team member is not available.')}
    const earliest=q.date===E.TODAY?E.CLOCK+o.leadMin:0;
    const out=E.freeSlots(q.date,br.id,staffId,ids).filter(x=>x.t>=earliest).map(x=>({t:x.t,label:E.tm(x.t),staffId:x.staffId}));
    return {slots:out,ids,br,staffId};
  }
  P('GET','/api/public/:slug/slots',async(c)=>{limit(c.ip,'slots',180,60e3);const t=tenantOf(c.params.slug),{s,o}=enabled(t.id,true),E=engine(s);const r=slotsFor(s,o,E,c.q);return {slots:r.slots.map(x=>({t:x.t,label:x.label})),reason:r.reason}});

  P('POST','/api/public/:slug/book',async(c)=>{
    limit(c.ip,'book',cfg.bookLimit||8,3600e3);const b=c.body||{};
    if(b.website)return {ok:true,ref:'X',manage:''};                     // honeypot: bots fill hidden fields; pretend success
    const t=tenantOf(c.params.slug);
    const name=clean(b.name,80),phone=normPhone(b.phone),email=clean(b.email,120).toLowerCase(),notes=clean(b.notes,300);
    if(name.length<2)throw fail(400,'Please enter your name.');if(!phoneOk(phone))throw fail(400,'Please enter a valid mobile number.');
    if(email&&!/^\S+@\S+\.\S+$/.test(email))throw fail(400,'That email address does not look right.');
    if(b.consent!==true)throw fail(400,'Please accept the privacy notice to book.');
    const {s,o}=enabled(t.id),E=engine(s);
    const q={svc:(b.svcIds||[]).join(','),branch:b.branch,date:b.date,staff:b.staffId};const r=slotsFor(s,o,E,q);
    const start=Math.round(+b.start);const slot=r.slots.find(x=>x.t===start);
    if(!slot)throw fail(409,'Sorry, that time was just taken. Please choose another.');
    // client: match on phone, else create
    const key=p=>normPhone(p);let cl=s.clients.find(x=>key(x.phone)===phone);let newClient=false;
    if(!cl){newClient=true;cl={id:'CW'+crypto.randomBytes(4).toString('hex'),name,phone,email,bday:'',joined:E.TODAY,allergy:null,branch:r.br.id,src:'Online',w:1,pref:'',consent:{popia:true,popiaAt:Date.now(),whatsapp:true,email:!!email,sms:false,marketing:!!b.marketing},ptsAdj:0};s.clients.push(cl)}
    else if(email&&!cl.email){cl.email=email}
    s.seq.A=Store.seqNext(db,t.id,'A')-1;
    const res=E.createAppt({branch:r.br.id,date:b.date,start,staffId:slot.staffId,clientId:cl.id,lines:r.ids.map(id=>({svcId:id})),src:'online',status:'booked',depositDue:null,notes});
    if(res.error)throw fail(409,res.error.msg||'That time is no longer available.');
    const a=res.appt,keys=['appts','clients'];
    if(a.depositDue>0){const asg=(s.staff.find(x=>x.active!==false)||{}).id||'';s.tasks.push({id:'TW'+crypto.randomBytes(4).toString('hex'),type:'deposit',clientId:cl.id,text:`Collect R${a.depositDue} deposit for online booking ${a.id} (${cl.name}, ${E.lblD(a.date)} ${E.tm(a.start)}). Card payments are not connected yet: take it by EFT or in person.`,due:E.TODAY,status:'open',assignee:asg});keys.push('tasks')}
    Store.writeKeys(db,t.id,s,keys);
    Audit.append(db,t.id,{userId:null,who:'Online booking',role:'public',action:'Online booking',detail:`${a.id} · ${cl.name} · ${a.date} ${E.tm(a.start)}${newClient?' · new client':''}`});
    const tok=tokenFor(t.id,a.id);
    let payUrl='';
    if(a.depositDue>0&&pfFor(t.id).mode!=='off'){const base=`${c.origin}/book/${c.params.slug}?m=${a.id}.${tok}`;
      const p=PF.create(db,{tenant:t.id,kind:'deposit',target:a.id,amount:a.depositDue,desc:JSON.stringify({item:`Deposit – ${s.settings.salon} (${a.id})`,name,email,phone,ret:base+'&paid=1',cancel:base})});payUrl='/pay/'+p.id}
    return {ok:true,ref:a.id,token:tok,when:E.lblD(a.date)+' at '+E.tm(a.start),staff:E.staffOf(a.staffId).name,branch:r.br.name,total:E.apptPrice(a),deposit:a.depositDue,payUrl,
      services:a.lines.map(l=>E.svcOf(l.svcId).name)}});

  function findAppt(t,ref,tok){if(!tokOk(t.id,ref,tok))throw fail(404,'We could not find that booking.');const s=load(t.id),a=s.appts.find(x=>x.id===ref&&x.src==='online');if(!a)throw fail(404,'We could not find that booking.');return {s,a}}
  P('GET','/api/public/:slug/booking',async(c)=>{limit(c.ip,'mgr',60,60e3);const t=tenantOf(c.params.slug),{s,a}=findAppt(t,c.q.ref,c.q.t),E=engine(s);
    return {ref:a.id,status:a.status,when:E.lblD(a.date)+' at '+E.tm(a.start),branch:E.brOf(a.branch).name,staff:E.staffOf(a.staffId)?.name,services:a.lines.map(l=>E.svcOf(l.svcId)?.name),total:E.apptPrice(a),deposit:a.depositDue,depositPaid:!!a.depositPaid,
      cancellable:E.isLive(a)&&a.status!=='checked_in'&&a.status!=='completed'&&(a.date>E.TODAY||(a.date===E.TODAY&&a.start>E.CLOCK)),cancelHours:s.settings.cancelHours,name:s.settings.salon}});
  P('POST','/api/public/:slug/cancel',async(c)=>{limit(c.ip,'cancel',20,3600e3);const t=tenantOf(c.params.slug),{s,a}=findAppt(t,c.body.ref,c.body.t),E=engine(s);
    if(!E.isLive(a)||a.status==='completed'||a.status==='checked_in')throw fail(409,'This booking can no longer be cancelled online. Please call us.');
    const hrs=(Math.round((Date.parse(a.date+'T00:00:00Z')-Date.parse(E.TODAY+'T00:00:00Z'))/86400000)*1440+a.start-E.CLOCK)/60;
    const late=hrs<s.settings.cancelHours;
    a.status='cancelled';a.cancelledBy='client-online';a.cancelLate=late;a.notes=(a.notes?a.notes+' · ':'')+'Cancelled online by client'+(late?' (inside the '+s.settings.cancelHours+'-hour window)':'');
    Store.writeKeys(db,t.id,s,['appts']);Audit.append(db,t.id,{userId:null,who:'Online booking',role:'public',action:'Online cancellation',detail:`${a.id}${late?' · late':''}`});
    return {ok:true,late,deposit:a.depositDue,depositPaid:!!a.depositPaid}});
}
/* A card deposit was confirmed by PayFast: post it to the ledger, confirm the booking and close the reception task. */
function markDepositPaid(db,tenant,apptId,method){
  const s=load0(db,tenant),a=s.appts.find(x=>x.id===apptId);if(!a||a.depositPaid)return false;
  const E=engine(s);s.seq.J=Store.seqNext(db,tenant,'J')-1;
  E.takeDeposit(a,method||'card');if(a.status==='booked')a.status='confirmed';
  for(const t of s.tasks)if(t.type==='deposit'&&String(t.text).includes(apptId)&&t.status==='open')t.status='done';
  Store.writeKeys(db,tenant,s,['appts','journals','tasks']);
  Audit.append(db,tenant,{userId:null,who:'PayFast',role:'system',action:'Deposit paid online',detail:apptId});return true;
}
function load0(db,tid){const s=Store.loadAll(db,tid);s.seq=s.seq||{};return s}
module.exports={engine,normPhone,clean,fail,phoneOk,markDepositPaid,register,uniqueSlug,slugify,onlineCfg,DEFAULT_ONLINE};
