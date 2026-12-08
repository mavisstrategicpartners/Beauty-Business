'use strict';
const crypto=require('node:crypto');
const {rid}=require('./db');
const LOCK_AFTER=5,LOCK_MS=15*60e3,SESSION_MS=8*3600e3,RESET_MS=30*60e3;
const scryptP=(pw,salt)=>new Promise((res,rej)=>crypto.scrypt(pw,salt,64,{N:16384,r:8,p:1},(e,k)=>e?rej(e):res(k.toString('hex'))));
async function hashPassword(pw){const salt=crypto.randomBytes(16).toString('hex');return {salt,hash:await scryptP(pw,salt)}}
async function verifyPassword(pw,salt,hash){const h=Buffer.from(await scryptP(pw,salt),'hex'),b=Buffer.from(hash,'hex');return h.length===b.length&&crypto.timingSafeEqual(h,b)}
function passwordProblem(pw){
  if(typeof pw!=='string'||pw.length<10)return 'Use at least 10 characters.';
  if(!/[a-z]/.test(pw)||!/[A-Z]/.test(pw)||!/\d/.test(pw))return 'Include an upper-case letter, a lower-case letter and a number.';
  if(/password|123456|qwerty/i.test(pw))return 'That password is too easy to guess.';
  return null;
}
const b64=(b)=>Buffer.from(b).toString('base64url');
function sign(secret,payload){const p=b64(JSON.stringify(payload));return p+'.'+crypto.createHmac('sha256',secret).update(p).digest('base64url')}
function unsign(secret,tok){
  if(typeof tok!=='string'||!tok.includes('.'))return null;const [p,s]=tok.split('.');
  const want=crypto.createHmac('sha256',secret).update(p).digest();let got;try{got=Buffer.from(s,'base64url')}catch{return null}
  if(got.length!==want.length||!crypto.timingSafeEqual(got,want))return null;
  try{const pl=JSON.parse(Buffer.from(p,'base64url').toString());return pl.exp>Date.now()?pl:null}catch{return null}
}
async function createUser(db,{tenant,email,name,role,branch='',staffId='',password,mustChange=false}){
  const {salt,hash}=await hashPassword(password);const id=rid('u_');
  db.prepare('INSERT INTO users(id,tenant_id,email,name,role,branch,staff_id,pw_hash,salt,must_change,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,tenant,email.trim().toLowerCase(),name,role,branch,staffId,hash,salt,mustChange?1:0,Date.now());
  return id;
}
// Constant-ish work whether or not the user exists, so the response time does not reveal which emails have accounts.
const DUMMY={salt:'0'.repeat(32),hash:'0'.repeat(128)};
// Unknown emails get the same attempt counting and lockout as real ones, so the replies never reveal which emails have accounts.
const ghost=new Map();
async function login(db,secret,email,password,meta={}){
  const em=String(email||'').trim().toLowerCase().slice(0,200),u=db.prepare('SELECT * FROM users WHERE email=?').get(em);
  if(!u){await verifyPassword(password||'',DUMMY.salt,DUMMY.hash);const now=Date.now();let g=ghost.get(em)||{f:0,until:0};
    if(ghost.size>5000)ghost.clear();
    if(g.until>now)return {error:'locked',message:`Too many attempts. Try again in ${Math.ceil((g.until-now)/60000)} minute(s).`};
    g.f++;if(g.f>=LOCK_AFTER){g={f:0,until:now+LOCK_MS};ghost.set(em,g);return {error:'locked',message:'Too many attempts. This account is locked for 15 minutes.'}}
    ghost.set(em,g);return {error:'bad',message:'Email or password is incorrect.'}}
  const t=db.prepare('SELECT status FROM tenants WHERE id=?').get(u.tenant_id);
  if(u.locked_until>Date.now())return {error:'locked',message:`Too many attempts. Try again in ${Math.ceil((u.locked_until-Date.now())/60000)} minute(s).`,user:u};
  const ok=await verifyPassword(password||'',u.salt,u.pw_hash);
  if(!ok){const f=u.failed+1;if(f>=LOCK_AFTER){db.prepare('UPDATE users SET failed=0,locked_until=? WHERE id=?').run(Date.now()+LOCK_MS,u.id);return {error:'locked',message:'Too many attempts. This account is locked for 15 minutes.',user:u}}
    db.prepare('UPDATE users SET failed=? WHERE id=?').run(f,u.id);return {error:'bad',message:'Email or password is incorrect.',user:u}}
  if(!u.active)return {error:'disabled',message:'This account has been switched off. Contact your owner.',user:u};
  if(t.status==='suspended')return {error:'suspended',message:'This business account is suspended. Contact support.',user:u};
  if(t.status==='lapsed'&&u.role!=='owner')return {error:'suspended',message:'This business\'s subscription has lapsed. Please ask your owner to renew it.',user:u};
  db.prepare('UPDATE users SET failed=0,locked_until=0 WHERE id=?').run(u.id);
  // second step (two-factor): the gate can hold the sign-in back; no session exists until it is passed
  const held=meta.gate?await meta.gate(u):null;if(held)return {gate:held,user:u};
  return startSession(db,secret,u,meta);
}
function startSession(db,secret,u,meta={}){
  db.prepare('UPDATE users SET last_login=? WHERE id=?').run(Date.now(),u.id);
  const sid=rid('s_'),exp=Date.now()+SESSION_MS;
  db.prepare('INSERT INTO sessions(id,user_id,exp,ip,ua,created) VALUES(?,?,?,?,?,?)').run(sid,u.id,exp,meta.ip||'',(meta.ua||'').slice(0,200),Date.now());
  return {token:sign(secret,{sid,uid:u.id,tid:u.tenant_id,exp}),user:u};
}
function authenticate(db,secret,header){
  const m=/^Bearer (.+)$/.exec(header||'');if(!m)return null;const p=unsign(secret,m[1]);if(!p||!p.sid)return null;
  const s=db.prepare('SELECT revoked FROM sessions WHERE id=?').get(p.sid);if(!s||s.revoked)return null;
  const u=db.prepare('SELECT u.*,t.status AS tstatus,t.plan,t.name AS tname,t.flags FROM users u JOIN tenants t ON t.id=u.tenant_id WHERE u.id=?').get(p.uid);
  if(!u||!u.active||u.tstatus==='suspended'||(u.tstatus==='lapsed'&&u.role!=='owner'))return null;
  return {user:u,sid:p.sid};
}
const logout=(db,sid)=>db.prepare('UPDATE sessions SET revoked=1 WHERE id=?').run(sid);
const revokeAll=(db,uid)=>db.prepare('UPDATE sessions SET revoked=1 WHERE user_id=?').run(uid);
function createReset(db,userId){
  const tok=crypto.randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO resets(token_hash,user_id,exp) VALUES(?,?,?)').run(crypto.createHash('sha256').update(tok).digest('hex'),userId,Date.now()+RESET_MS);return tok;
}
async function useReset(db,tok,password){
  const h=crypto.createHash('sha256').update(String(tok||'')).digest('hex'),r=db.prepare('SELECT * FROM resets WHERE token_hash=?').get(h);
  if(!r||r.used||r.exp<Date.now())return {error:'This reset link is invalid or has expired.'};
  const bad=passwordProblem(password);if(bad)return {error:bad};
  const {salt,hash}=await hashPassword(password);
  db.prepare('UPDATE users SET pw_hash=?,salt=?,failed=0,locked_until=0,must_change=0 WHERE id=?').run(hash,salt,r.user_id);
  db.prepare('UPDATE resets SET used=1 WHERE token_hash=?').run(h);revokeAll(db,r.user_id);return {ok:true,userId:r.user_id};
}
module.exports={startSession,hashPassword,verifyPassword,passwordProblem,createUser,login,authenticate,logout,revokeAll,createReset,useReset,sign,unsign};
