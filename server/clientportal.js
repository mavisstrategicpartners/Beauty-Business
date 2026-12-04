'use strict';
/* Client accounts. A client signs in with their mobile number and a one-time code (no password to remember).
   They can only ever see and change their own record. Codes are stored hashed, expire after 10 minutes, allow 5 attempts.
   The code is sent through the SMS adapter (simulated until an SMS provider is connected); in demo/dev mode it is also
   returned so the flow can be tried without SMS. */
const crypto=require('node:crypto');
const Store=require('./store'),Audit=require('./audit'),INT=require('./integrations'),B=require('./booking');
const {engine,normPhone,clean,fail,phoneOk}=B;
const SESSION_MS=12*3600e3,CODE_MS=10*60e3;
const b64=s=>Buffer.from(s).toString('base64url');
function register({R,db,cfg}){
  const P=(m,p,f)=>R(m,p,f,{pub:true});const hits=new Map();
  const limit=(key,max,win)=>{const now=Date.now(),a=(hits.get(key)||[]).filter(t=>now-t<win);a.push(now);hits.set(key,a);if(hits.size>5000)for(const [k,v] of hits)if(!v.some(t=>now-t<win))hits.delete(k);if(a.length>max)throw fail(429,'Too many attempts. Please wait a few minutes and try again.')};
  const hash=(tid,phone,code)=>crypto.createHmac('sha256',cfg.secret).update('otp|'+tid+'|'+phone+'|'+code).digest('hex');
  const tenantOf=(slug)=>{const t=db.prepare("SELECT * FROM tenants WHERE slug=? AND status IN ('active','trial','past_due')").get(String(slug||'').toLowerCase());if(!t)throw fail(404,'This page is not available.');return t};
  const sign=(o)=>{const body=b64(JSON.stringify(o));return body+'.'+crypto.createHmac('sha256',cfg.secret).update('client|'+body).digest('base64url')};
  function session(c,t){
    const h=String(c.req.headers.authorization||'').replace(/^Bearer /,''),[body,sig]=h.split('.');
    if(!body||!sig||sig!==crypto.createHmac('sha256',cfg.secret).update('client|'+body).digest('base64url'))throw fail(401,'Please sign in again.');
    let o;try{o=JSON.parse(Buffer.from(body,'base64url').toString())}catch{throw fail(401,'Please sign in again.')}
    if(o.t!==t.id||o.exp<Date.now())throw fail(401,'Your session has expired. Please sign in again.');return o}
  const findClient=(s,phone)=>s.clients.find(x=>normPhone(x.phone)===phone);

  P('POST','/api/client/:slug/code',async(c)=>{
    const t=tenantOf(c.params.slug),phone=normPhone(c.body.phone);if(!phoneOk(phone))throw fail(400,'Please enter a valid mobile number.');
    limit('ip|'+c.ip,12,3600e3);limit('ph|'+t.id+phone,3,15*60e3);
    const s=Store.loadAll(db,t.id),cl=findClient(s,phone),dev=!!(cfg.dev||cfg.demo),out={ok:true,message:'If this number is on our system, a code has been sent by SMS.'};
    if(!cl)return out;
    const code=String(crypto.randomInt(0,1e6)).padStart(6,'0'),now=Date.now();
    db.prepare('DELETE FROM client_otps WHERE tenant_id=? AND phone=?').run(t.id,phone);
    db.prepare('INSERT INTO client_otps(id,tenant_id,phone,hash,exp,tries,created) VALUES(?,?,?,?,?,0,?)').run(crypto.randomBytes(6).toString('hex'),t.id,phone,hash(t.id,phone,code),now+CODE_MS,now);
    INT.enqueue(db,t.id,{channel:'sms',to:phone,body:`${s.settings.salon}: your sign-in code is ${code}. It expires in 10 minutes. Never share it.`,idem:'otp:'+crypto.randomBytes(6).toString('hex')});
    if(dev)out.devCode=code;return out});

  P('POST','/api/client/:slug/login',async(c)=>{
    const t=tenantOf(c.params.slug),phone=normPhone(c.body.phone),code=String(c.body.code||'').replace(/\D/g,'');limit('lg|'+c.ip,30,3600e3);
    const row=db.prepare('SELECT * FROM client_otps WHERE tenant_id=? AND phone=?').get(t.id,phone);
    const bad=()=>{throw fail(400,'That code is not right or has expired. Please request a new one.')};
    if(!row||row.exp<Date.now()||row.tries>=5)bad();
    db.prepare('UPDATE client_otps SET tries=tries+1 WHERE id=?').run(row.id);
    const a=Buffer.from(hash(t.id,phone,code)),b=Buffer.from(row.hash);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))bad();
    db.prepare('DELETE FROM client_otps WHERE id=?').run(row.id);
    const s=Store.loadAll(db,t.id),cl=findClient(s,phone);if(!cl)bad();
    Audit.append(db,t.id,{userId:null,who:cl.name,role:'client',action:'Client signed in',detail:cl.id});
    return {token:sign({t:t.id,c:cl.id,exp:Date.now()+SESSION_MS}),name:cl.name}});

  const view=(s,cl)=>{
    const E=engine(s),st=E.clientStats(cl.id);
    const row=a=>({id:a.id,date:a.date,when:E.lblD(a.date)+' at '+E.tm(a.start),branch:E.brOf(a.branch).name,staff:(E.staffOf(a.staffId)||{}).name||'',services:a.lines.map(l=>(E.svcOf(l.svcId)||{}).name).filter(Boolean),total:E.apptPrice(a),status:a.status,deposit:a.depositDue||0,depositPaid:!!a.depositPaid,
      cancellable:E.isLive(a)&&!['checked_in','completed','paid'].includes(a.status)&&(a.date>E.TODAY||(a.date===E.TODAY&&a.start>E.CLOCK))});
    const mine=s.appts.filter(a=>a.clientId===cl.id);
    return {name:cl.name,phone:cl.phone,email:cl.email||'',salon:s.settings.salon,cancelHours:s.settings.cancelHours,points:st.pts,tier:st.tier,visits:st.visits,
      consent:{marketing:!!(cl.consent&&cl.consent.marketing)},
      upcoming:mine.filter(a=>E.isLive(a)&&a.date>=E.TODAY&&!['completed','paid'].includes(a.status)).sort((x,y)=>x.date.localeCompare(y.date)||x.start-y.start).map(row),
      history:mine.filter(a=>a.date<E.TODAY||['completed','paid','cancelled','no_show'].includes(a.status)).sort((x,y)=>y.date.localeCompare(x.date)||y.start-x.start).slice(0,12).map(row),
      packages:(s.pkgs||[]).filter(p=>p.clientId===cl.id&&p.status==='active'&&p.sessions>p.used).map(p=>({name:p.name,left:p.sessions-p.used,sessions:p.sessions,expires:p.expires||''})),
      memberships:(s.members||[]).filter(m=>m.clientId===cl.id&&m.status!=='cancelled').map(m=>({name:m.name,fee:m.fee,status:m.status,nextBill:m.nextBill}))}};
  const ctx=(c)=>{const t=tenantOf(c.params.slug),o=session(c,t),s=Store.loadAll(db,t.id);s.seq=s.seq||{};const cl=s.clients.find(x=>x.id===o.c);if(!cl)throw fail(401,'Please sign in again.');return {t,s,cl}};

  P('GET','/api/client/:slug/me',async(c)=>{limit('me|'+c.ip,120,60e3);const {s,cl}=ctx(c);return view(s,cl)});
  P('POST','/api/client/:slug/me',async(c)=>{const {t,s,cl}=ctx(c),b=c.body||{};
    const name=clean(b.name,80),email=clean(b.email,120).toLowerCase();
    if(name.length<2)throw fail(400,'Please enter your name.');if(email&&!/^\S+@\S+\.\S+$/.test(email))throw fail(400,'That email address does not look right.');
    cl.name=name;cl.email=email;cl.consent={...(cl.consent||{}),popia:true,marketing:!!b.marketing,email:!!email&&!!b.marketing};
    Store.writeKeys(db,t.id,s,['clients']);Audit.append(db,t.id,{userId:null,who:cl.name,role:'client',action:'Client updated own details',detail:cl.id});return view(s,cl)});
  P('POST','/api/client/:slug/cancel',async(c)=>{limit('cx|'+c.ip,20,3600e3);const {t,s,cl}=ctx(c),E=engine(s),a=s.appts.find(x=>x.id===String(c.body.ref||'')&&x.clientId===cl.id);
    if(!a)throw fail(404,'We could not find that booking.');
    if(!E.isLive(a)||['checked_in','completed','paid'].includes(a.status))throw fail(409,'This booking can no longer be cancelled online. Please call us.');
    const hrs=(Math.round((Date.parse(a.date+'T00:00:00Z')-Date.parse(E.TODAY+'T00:00:00Z'))/86400000)*1440+a.start-E.CLOCK)/60,late=hrs<s.settings.cancelHours;
    a.status='cancelled';a.cancelledBy='client-account';a.cancelLate=late;a.notes=(a.notes?a.notes+' · ':'')+'Cancelled by client in their account'+(late?` (inside the ${s.settings.cancelHours}-hour window)`:'');
    Store.writeKeys(db,t.id,s,['appts']);Audit.append(db,t.id,{userId:null,who:cl.name,role:'client',action:'Client cancelled booking',detail:a.id+(late?' · late':'')});
    return {ok:true,late,depositPaid:!!a.depositPaid,...view(s,cl)}});
}
module.exports={register};
