'use strict';
/* Two-factor sign-in (authenticator app). Required for the platform administrator in production; a business owner could use it later with no change here.
   Flow: password OK -> gate() holds the sign-in and hands back a short-lived signed ticket -> /api/auth/2fa (code) or /setup + /enable (first time) -> session. */
const crypto=require('node:crypto');
const T=require('./totp'),PF=require('./payfast');
const TICKET_MS=10*60e3,LOCK_AFTER=5,LOCK_MS=15*60e3;
module.exports=function({db,cfg,fail,Auth,Audit,Mon,INT}){
  let QR=null;try{QR=require('qrcode-generator')}catch{}
  const row=(uid)=>db.prepare('SELECT * FROM user_2fa WHERE user_id=?').get(uid);
  const enabled=(uid)=>{const r=row(uid);return !!(r&&r.enabled)};
  const ticket=(uid,mode)=>Auth.sign(cfg.secret,{k:'2fa',uid,mode,exp:Date.now()+TICKET_MS});
  const unticket=(tok)=>{const p=Auth.unsign(cfg.secret,tok);if(!p||p.k!=='2fa')throw fail(401,'Your sign-in took too long. Please sign in again.');return p};
  const userOf=(id)=>db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(id);
  const qrSvg=(text)=>{if(!QR)return '';try{const q=QR(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:2,scalable:true})}catch{return ''}};
  const needs=(u)=>enabled(u.id)||(u.role==='admin'&&cfg.require2fa);
  async function gate(u){
    if(!needs(u))return null;
    return enabled(u.id)?{twofa:{mode:'verify',ticket:ticket(u.id,'verify')}}:{twofa:{mode:'enroll',ticket:ticket(u.id,'enroll')}};
  }
  const lockedMsg=(r)=>`Too many wrong codes. Try again in ${Math.ceil((r.locked_until-Date.now())/60000)} minute(s).`;
  function miss(u,r){const f=r.failed+1;
    if(f>=LOCK_AFTER){db.prepare('UPDATE user_2fa SET failed=0,locked_until=? WHERE user_id=?').run(Date.now()+LOCK_MS,u.id);Mon.log(db,'warn','lockout',`Two-factor locked: ${u.email}`,u.tenant_id);Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Two-factor locked',detail:'5 wrong codes'});throw fail(423,'Too many wrong codes. This account is locked for 15 minutes.')}
    db.prepare('UPDATE user_2fa SET failed=? WHERE user_id=?').run(f,u.id);throw fail(401,'That code is not right. Check your authenticator app and try again.')}
  const who=(u)=>({userId:u.id,who:u.name,role:u.role});
  const done=(u,meta,extra={})=>{const r=Auth.startSession(db,cfg.secret,u,meta);
    Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Signed in',detail:'two-factor'});
    const full=Auth.authenticate(db,cfg.secret,'Bearer '+r.token).user;return {token:r.token,user:full,...extra}};
  function register(R,need,pubUser,limited){
    const guard=(c)=>{if(limited(c.ip))throw fail(429,'Too many requests. Please wait a minute.')};
    const meta=(c)=>({ip:c.ip,ua:c.req.headers['user-agent']});
    R('POST','/api/auth/2fa',async(c)=>{guard(c);const p=unticket(c.body.ticket);if(p.mode!=='verify')throw fail(400,'Bad request.');
      const u=userOf(p.uid),r=u&&row(u.id);if(!u||!r||!r.enabled)throw fail(401,'Please sign in again.');
      if(r.locked_until>Date.now())throw fail(423,lockedMsg(r));
      const code=String(c.body.code||'').trim(),secret=PF.unseal(cfg.secret,r.secret);
      const step=T.verify(secret,code,r.last_step);
      if(step!==null){db.prepare('UPDATE user_2fa SET last_step=?,failed=0 WHERE user_id=?').run(step,u.id);const o=done(u,meta(c));return {token:o.token,user:pubUser(o.user)}}
      // recovery code: single use
      const list=JSON.parse(r.recovery||'[]'),h=T.hashCode(code);
      if(code.length>=8&&list.includes(h)){db.prepare('UPDATE user_2fa SET recovery=?,failed=0 WHERE user_id=?').run(JSON.stringify(list.filter(x=>x!==h)),u.id);
        Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Recovery code used',detail:`${list.length-1} left`});const o=done(u,meta(c));return {token:o.token,user:pubUser(o.user),recoveryLeft:list.length-1}}
      miss(u,r)},{pub:true});
    R('POST','/api/auth/2fa/setup',async(c)=>{guard(c);const p=unticket(c.body.ticket);if(p.mode!=='enroll')throw fail(400,'Bad request.');
      const u=userOf(p.uid);if(!u||enabled(u.id))throw fail(400,'Two-factor is already set up. Sign in again.');
      const secret=T.newSecret();db.prepare('DELETE FROM user_2fa WHERE user_id=?').run(u.id);
      db.prepare('INSERT INTO user_2fa(user_id,secret,enabled,created) VALUES(?,?,0,?)').run(u.id,PF.seal(cfg.secret,secret),Date.now());
      const uri=T.uri(secret,u.email);return {secret:secret.replace(/(.{4})/g,'$1 ').trim(),uri,qr:qrSvg(uri)}},{pub:true});
    R('POST','/api/auth/2fa/enable',async(c)=>{guard(c);const p=unticket(c.body.ticket);if(p.mode!=='enroll')throw fail(400,'Bad request.');
      const u=userOf(p.uid),r=u&&row(u.id);if(!u||!r||r.enabled)throw fail(400,'Start the set-up again.');
      if(r.locked_until>Date.now())throw fail(423,lockedMsg(r));
      const step=T.verify(PF.unseal(cfg.secret,r.secret),c.body.code,0);if(step===null)miss(u,r);
      const codes=T.recoveryCodes(10);
      db.prepare('UPDATE user_2fa SET enabled=1,last_step=?,failed=0,recovery=? WHERE user_id=?').run(step,JSON.stringify(codes.map(T.hashCode)),u.id);
      Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Two-factor switched on'});
      const o=done(u,meta(c));return {token:o.token,user:pubUser(o.user),recovery:codes}},{pub:true});
    const required=(u)=>!!(u.role==='admin'&&cfg.require2fa);
    R('GET','/api/auth/2fa/status',async(c)=>{const r=row(c.user.id);return {enabled:!!(r&&r.enabled),required:required(c.user),recoveryLeft:r&&r.enabled?JSON.parse(r.recovery||'[]').length:0}});
    // --- signed-in user turns it on for themselves
    R('POST','/api/auth/2fa/begin',async(c)=>{if(enabled(c.user.id))throw fail(400,'Two-factor is already on.');
      const secret=T.newSecret();db.prepare('DELETE FROM user_2fa WHERE user_id=?').run(c.user.id);
      db.prepare('INSERT INTO user_2fa(user_id,secret,enabled,created) VALUES(?,?,0,?)').run(c.user.id,PF.seal(cfg.secret,secret),Date.now());
      const uri=T.uri(secret,c.user.email);return {secret:secret.replace(/(.{4})/g,'$1 ').trim(),uri,qr:qrSvg(uri)}});
    R('POST','/api/auth/2fa/confirm',async(c)=>{const r=row(c.user.id);if(!r||r.enabled)throw fail(400,'Start the set-up again.');if(r.locked_until>Date.now())throw fail(423,lockedMsg(r));
      const step=T.verify(PF.unseal(cfg.secret,r.secret),c.body.code,0);if(step===null)miss(c.user,r);
      const codes=T.recoveryCodes(10);db.prepare('UPDATE user_2fa SET enabled=1,last_step=?,failed=0,recovery=? WHERE user_id=?').run(step,JSON.stringify(codes.map(T.hashCode)),c.user.id);
      Audit.append(db,c.user.tenant_id,{...who(c.user),action:'Two-factor switched on'});return {recovery:codes}});
    // turning it off, or making new recovery codes, needs the password AND a current code
    async function proveSelf(c){const u=c.user,r=row(u.id);if(!r||!r.enabled)throw fail(400,'Two-factor is not on.');if(r.locked_until>Date.now())throw fail(423,lockedMsg(r));
      if(!(await Auth.verifyPassword(String(c.body.password||''),u.salt,u.pw_hash)))throw fail(401,'Your password is not right.');
      const step=T.verify(PF.unseal(cfg.secret,r.secret),c.body.code,r.last_step);if(step===null)miss(u,r);db.prepare('UPDATE user_2fa SET last_step=?,failed=0 WHERE user_id=?').run(step,u.id);return r}
    R('POST','/api/auth/2fa/disable',async(c)=>{if(required(c.user))throw fail(403,'Two-factor is required for this account and cannot be turned off.');await proveSelf(c);
      db.prepare('DELETE FROM user_2fa WHERE user_id=?').run(c.user.id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'Two-factor switched off'});return {ok:true}});
    R('POST','/api/auth/2fa/recovery-new',async(c)=>{await proveSelf(c);const codes=T.recoveryCodes(10);
      db.prepare('UPDATE user_2fa SET recovery=? WHERE user_id=?').run(JSON.stringify(codes.map(T.hashCode)),c.user.id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'New recovery codes made'});return {recovery:codes}});
    // --- somebody else clears a lost phone: the platform administrator for anyone (not themselves), an owner for their own staff
    R('POST','/api/users/:id/2fa-reset',async(c)=>{need(['admin','owner'])(c.user);const t=db.prepare('SELECT * FROM users WHERE id=?').get(c.params.id);
      if(!t||(c.user.role!=='admin'&&t.tenant_id!==c.user.tenant_id))throw fail(404,'Not found');if(t.id===c.user.id)throw fail(400,'You can\'t reset your own. Use "Lost your phone?" on the sign-in screen.');
      if(c.user.role==='owner'&&t.role==='admin')throw fail(403,'Not allowed.');
      reset(t);Audit.append(db,t.tenant_id,{...who(c.user),action:'Two-factor reset',detail:t.email});return {ok:true}});
    // --- lost phone and no recovery codes: a one-time link goes to the account's email; opening it AND entering the password clears the second step
    R('POST','/api/auth/2fa/lost',async(c)=>{guard(c);const p=unticket(c.body.ticket);const u=p.mode==='verify'?userOf(p.uid):null;let dev;
      const base=cfg.publicUrl||((cfg.dev||cfg.demo)?c.origin:'');
      if(u&&enabled(u.id)&&base){const tok=crypto.randomBytes(24).toString('base64url');
        db.prepare('INSERT INTO resets(token_hash,user_id,exp) VALUES(?,?,?)').run(crypto.createHash('sha256').update('tf:'+tok).digest('hex'),u.id,Date.now()+30*60e3);
        INT.enqueue(db,u.tenant_id,{channel:'email',to:u.email,body:`Someone asked to remove two-factor from your BeautyBusiness account (lost phone). If it was you, open ${base}/?tfreset=${tok} within 30 minutes and enter your password. If it was not you, ignore this message and consider changing your password.`,idem:'tfreset:'+tok});
        await INT.pump(db,u.tenant_id);Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Two-factor reset link requested'});if(cfg.dev)dev=tok}
      else if(u&&!base)console.error('Two-factor reset not emailed: set BB_PUBLIC_URL.');
      return {ok:true,message:'If email is set up for this account, a link has been sent. It works once and expires in 30 minutes.',devToken:dev}},{pub:true});
    R('POST','/api/auth/2fa/reset',async(c)=>{guard(c);const h=crypto.createHash('sha256').update('tf:'+String(c.body.token||'')).digest('hex'),r=db.prepare('SELECT * FROM resets WHERE token_hash=?').get(h);
      if(!r||r.used||r.exp<Date.now())throw fail(400,'This link is invalid or has expired.');const u=userOf(r.user_id);if(!u)throw fail(400,'This link is invalid or has expired.');
      if(u.locked_until>Date.now())throw fail(423,'Too many attempts. Try again in a few minutes.');
      if(!(await Auth.verifyPassword(String(c.body.password||''),u.salt,u.pw_hash))){const f=u.failed+1;if(f>=5)db.prepare('UPDATE users SET failed=0,locked_until=? WHERE id=?').run(Date.now()+15*60e3,u.id);else db.prepare('UPDATE users SET failed=? WHERE id=?').run(f,u.id);throw fail(401,'Your password is not right.')}
      db.prepare('UPDATE resets SET used=1 WHERE token_hash=?').run(h);reset(u);
      Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Two-factor reset by email link'});Mon.log(db,'warn','2fa_reset',`Two-factor removed by email link: ${u.email}`,u.tenant_id);
      try{INT.enqueue(db,u.tenant_id,{channel:'email',to:u.email,body:'Two-factor was removed from your BeautyBusiness account. If this was not you, change your password and contact support now.',idem:'tfdone:'+h})}catch{}
      return {ok:true}},{pub:true});
  }
  function reset(u){db.prepare('DELETE FROM user_2fa WHERE user_id=?').run(u.id);Auth.revokeAll(db,u.id)}
  /* Boot-time rescue for a locked-out sole administrator: set BB_2FA_RESET=<their email> in Render, redeploy, sign in (enrol again), then REMOVE the variable. */
  function bootReset(email){const u=db.prepare('SELECT * FROM users WHERE email=? AND role=?').get(String(email||'').trim().toLowerCase(),'admin');
    if(!u)return false;reset(u);Audit.append(db,'platform',{action:'Two-factor reset at start-up',detail:u.email});return true}
  return {gate,needs,enabled,register,reset,bootReset};
};
