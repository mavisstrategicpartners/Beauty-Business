'use strict';
/* Monitoring: an events log, a set of health conditions, and alerts that fire once, remind while the problem lasts, and say when it is resolved.
   Conditions are re-derived from the database every time, so a restart never loses or duplicates an alert. */
const fs=require('node:fs'),path=require('node:path');
const H=3600e3,MIN=60e3;
const LEVEL={info:0,warn:1,error:2,critical:3};

function ensure(db){db.exec(`
  CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,ts INTEGER NOT NULL,tenant_id TEXT,level TEXT NOT NULL,kind TEXT NOT NULL,message TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS events_k ON events(kind,ts);
  CREATE TABLE IF NOT EXISTS alerts(key TEXT PRIMARY KEY,tenant_id TEXT,level TEXT NOT NULL,message TEXT NOT NULL,status TEXT NOT NULL,first_ts INTEGER NOT NULL,last_ts INTEGER NOT NULL,last_sent INTEGER NOT NULL DEFAULT 0);`)}
function log(db,level,kind,message,tenant=null,now=Date.now()){
  try{db.prepare('INSERT INTO events(ts,tenant_id,level,kind,message) VALUES(?,?,?,?,?)').run(now,tenant,level,kind,String(message).slice(0,500))}catch{}
  if(LEVEL[level]>=LEVEL.warn)console.error(JSON.stringify({t:new Date(now).toISOString(),level,kind,tenant,message:String(message).slice(0,300)}));
}
const count=(db,kind,since,tenant)=>db.prepare(`SELECT COUNT(*) c FROM events WHERE kind=? AND ts>=?${tenant?' AND tenant_id=?':''}`).get(...(tenant?[kind,since,tenant]:[kind,since])).c;

/* All problems that exist right now: [{key,tenant,level,message}] */
function conditions(db,cfg,now=Date.now()){
  const out=[],add=(key,tenant,level,message)=>out.push({key,tenant,level,message});
  // --- platform level
  if(cfg.dbKind&&cfg.dbKind!=='memory'){
    let last=0;try{if(fs.existsSync(cfg.backupDir))for(const f of fs.readdirSync(cfg.backupDir))if(/^bb-.*\.(db|pgdump)$/.test(f))last=Math.max(last,fs.statSync(path.join(cfg.backupDir,f)).mtimeMs)}catch{}
    const age=now-last;if(!last&&now-(cfg.started||now)>2*H)add('backup:none',null,'critical','No database backup file exists yet.');
    else if(last&&age>36*H)add('backup:old',null,'critical',`The newest database backup is ${Math.round(age/H)} hours old.`);
    try{const mb=(cfg.dbIsFile?fs.statSync(cfg.dbFile).size:db.prepare('SELECT pg_database_size(current_database()) b').get().b)/1048576;if(mb>(cfg.dbWarnMb||2048))add('db:size',null,'warn',`The database is ${Math.round(mb)} MB. Plan a move to a larger disk or a managed database.`)}catch{}
  }
  if(count(db,'backup_failed',now-26*H))add('backup:failed',null,'critical','A backup failed or did not verify in the last day. See the server log.');
  if(count(db,'integrity_failed',now-26*H))add('integrity:failed',null,'critical','The nightly integrity check found a problem with the books or the audit trail.');
  if(count(db,'server_error',now-10*MIN)>=5)add('errors:spike',null,'error',`${count(db,'server_error',now-10*MIN)} server errors in the last 10 minutes.`);
  if(count(db,'itn_rejected',now-H)>=3)add('payfast:itn',null,'warn',`${count(db,'itn_rejected',now-H)} PayFast notifications were rejected in the last hour: wrong passphrase, wrong merchant details or a forged request.`);
  if(count(db,'lockout',now-H)>=5)add('auth:lockouts',null,'warn',`${count(db,'lockout',now-H)} accounts were locked by wrong passwords in the last hour: possible password guessing.`);
  // --- per business
  for(const t of db.prepare("SELECT id,name FROM tenants WHERE id!='platform' AND status IN ('active','trial','past_due')").all()){
    const dead=db.prepare("SELECT COUNT(*) c FROM outbox WHERE tenant_id=? AND status='dead' AND updated>=?").get(t.id,now-24*H).c;
    if(dead)add('msgs:dead:'+t.id,t.id,'warn',`${t.name}: ${dead} message${dead>1?'s':''} could not be delivered after several tries in the last 24 hours.`);
    const stuck=db.prepare("SELECT COUNT(*) c FROM outbox WHERE tenant_id=? AND status IN ('queued','retry') AND next_at<=? AND updated<?").get(t.id,now,now-30*MIN).c;
    if(stuck)add('msgs:stuck:'+t.id,t.id,'warn',`${t.name}: ${stuck} message${stuck>1?'s have':' has'} been waiting more than 30 minutes to send.`);
    const pf=db.prepare("SELECT COUNT(*) c FROM payments WHERE tenant_id=? AND status IN ('failed','cancelled') AND updated>=? AND kind!='test'").get(t.id,now-24*H).c;
    if(pf>=3)add('pay:failed:'+t.id,t.id,'warn',`${t.name}: ${pf} card payments failed or were cancelled in the last 24 hours.`);
    const pend=db.prepare("SELECT COUNT(*) c FROM payments WHERE tenant_id=? AND status='pending' AND created<? AND created>=?").get(t.id,now-2*H,now-48*H).c;
    if(pend)add('pay:pending:'+t.id,t.id,'warn',`${t.name}: ${pend} card payment${pend>1?'s have':' has'} been pending for over 2 hours. If the customer says they paid, check the PayFast notification address.`);
  }
  return out;
}

/* Heavy check, run about once a day: every business's ledger rules and audit chain. */
function integrity(db,now=Date.now()){
  const Store=require('./store'),B=require('./backup'),Audit=require('./audit');let bad=0;
  for(const t of db.prepare("SELECT id,name FROM tenants WHERE id!='platform'").all()){
    const errs=B.checkState(Store.loadAll(db,t.id)),au=Audit.verify(db,t.id);
    if(errs.length||!au.ok){bad++;log(db,'critical','integrity_failed',`${t.name}: ${errs.length?errs[0]:'audit trail '+au.reason}`,t.id,now)}
  }
  log(db,'info','integrity_checked',bad?`${bad} business(es) with problems`:'all businesses clean',null,now);return bad;
}

/* Compare with what is open: notify on new, remind every 6 h, notify on resolved. `send(text,alert)` does the delivery. */
async function tick(db,cfg,send,now=Date.now()){
  ensure(db);const cur=conditions(db,cfg,now),keys=new Set(cur.map(c=>c.key)),sent=[];
  for(const c of cur){const a=db.prepare('SELECT * FROM alerts WHERE key=?').get(c.key);
    if(!a||a.status==='resolved'){db.prepare('INSERT INTO alerts(key,tenant_id,level,message,status,first_ts,last_ts,last_sent) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET level=excluded.level,message=excluded.message,status=\'open\',first_ts=excluded.first_ts,last_ts=excluded.last_ts,last_sent=excluded.last_sent').run(c.key,c.tenant,c.level,c.message,'open',now,now,now);sent.push(['NEW',c]);}
    else{const remind=now-a.last_sent>=6*H;db.prepare('UPDATE alerts SET message=?,level=?,last_ts=?,last_sent=? WHERE key=?').run(c.message,c.level,now,remind?now:a.last_sent,c.key);if(remind)sent.push(['STILL',c])}}
  for(const a of db.prepare("SELECT * FROM alerts WHERE status='open'").all())if(!keys.has(a.key)){db.prepare("UPDATE alerts SET status='resolved',last_ts=? WHERE key=?").run(now,a.key);sent.push(['RESOLVED',a])}
  for(const [kind,c] of sent){try{await send(`[BeautyBusiness ${kind}${kind==='RESOLVED'?'':' '+String(c.level).toUpperCase()}] ${c.message}`,{kind,...c})}catch(e){console.error('alert delivery failed:',e.message)}}
  return {open:cur.length,notified:sent.length};
}
const open=(db,tenant)=>db.prepare(`SELECT key,tenant_id,level,message,first_ts,last_ts FROM alerts WHERE status='open'${tenant?' AND tenant_id=?':''} ORDER BY first_ts DESC`).all(...(tenant?[tenant]:[]));
const recent=(db,tenant,n=50)=>db.prepare(`SELECT ts,tenant_id,level,kind,message FROM events WHERE ${tenant?'tenant_id=? AND ':''}level!='info' ORDER BY id DESC LIMIT ?`).all(...(tenant?[tenant,n]:[n]));
function prune(db,now=Date.now()){db.prepare('DELETE FROM events WHERE ts<?').run(now-30*24*H);db.prepare("DELETE FROM alerts WHERE status='resolved' AND last_ts<?").run(now-30*24*H)}
module.exports={ensure,log,conditions,integrity,tick,open,recent,prune,count};
