'use strict';
/* BeautyBusiness API + app server. Zero npm dependencies: Node 22.13+ (built-in node:sqlite).
   Run:  node server/server.js     (see README for environment variables) */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {open,rid,isPg}=require('./db');
const Plans=require('./plans'),Booking=require('./booking'),Portal=require('./clientportal'),PF=require('./payfast');
const Auth=require('./auth'),Audit=require('./audit'),Store=require('./store'),P=require('./policy'),INV=require('./invariants'),INT=require('./integrations'),Backup=require('./backup'),Mon=require('./monitor'),Twoway=require('./twoway');

if(!process.env.TZ)process.env.TZ='Africa/Johannesburg';   // salon calendars are SAST; bookings and 'today' must follow it
/* The demo data is a snapshot taken on one day. Roll every calendar date forward by whole weeks so the demo always has
   bookings around "today" (weekdays stay the same, so closed Sundays stay closed). Demo only; real businesses are never touched. */
function rollDemoDates(state,anchor){
  const a=Date.parse(String(anchor||'').slice(0,10)+'T00:00:00Z');if(isNaN(a))return 0;
  const t=Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:process.env.TZ||undefined}).format(new Date())+'T00:00:00Z');
  const wk=Math.floor((t-a)/864e5/7);if(wk<1)return 0;const ms=wk*7*864e5;
  const re=/^\d{4}-\d{2}-\d{2}$/,walk=(v)=>{if(typeof v==='string')return re.test(v)?new Date(Date.parse(v+'T00:00:00Z')+ms).toISOString().slice(0,10):v;
    if(Array.isArray(v))return v.map(walk);if(v&&typeof v==='object'){for(const k of Object.keys(v))v[k]=walk(v[k]);}return v};
  for(const k of Object.keys(state))if(k!=='settings'&&k!=='seq')state[k]=walk(state[k]);return wk;
}
function createApp(opts={}){
  // test hook: with BB_TEST_PG set, every in-memory test app runs on PostgreSQL in its own throw-away schema
  if(opts.dbFile===':memory:'&&process.env.BB_TEST_PG)opts={...opts,dbFile:process.env.BB_TEST_PG,pgSchema:'t_'+crypto.randomBytes(5).toString('hex')};
  const DBT=opts.dbFile??process.env.DATABASE_URL??process.env.BB_DB??path.join(__dirname,'data','beautybusiness.db');
  const PG=isPg(DBT),dataDir=(PG||DBT===':memory:')?path.join(__dirname,'data'):path.dirname(DBT);
  const cfg={
    port:opts.port??+(process.env.PORT||8787),
    dbFile:DBT,dbKind:PG?'postgres':DBT===':memory:'?'memory':'file',dbIsFile:!PG&&DBT!==':memory:',pgSchema:opts.pgSchema,
    secret:opts.secret??process.env.BB_SECRET??loadSecret(DBT,PG,dataDir,!!opts.pgSchema),
    demo:opts.demo??(process.env.BB_DEMO==='1'),
    dev:opts.dev??(process.env.BB_DEV==='1'&&process.env.NODE_ENV!=='production'),   // secure by default: development helpers (codes shown on screen) are opt-in
    trustProxy:opts.trustProxy??(process.env.BB_TRUST_PROXY==='1'),
    publicDir:opts.publicDir??path.join(__dirname,'public'),
    rate:opts.rate??+(process.env.BB_RATE||40),
    publicUrl:opts.publicUrl??process.env.BB_PUBLIC_URL??'',payfastSkipValidate:opts.payfastSkipValidate,
    backupDir:opts.backupDir??process.env.BB_BACKUP_DIR??path.join(dataDir,'backups'),backupKeep:+(opts.backupKeep??process.env.BB_BACKUP_KEEP??14),
    alertWebhook:opts.alertWebhook??process.env.BB_ALERT_WEBHOOK,alertEmail:opts.alertEmail??process.env.BB_ALERT_EMAIL,dbWarnMb:+(opts.dbWarnMb??process.env.BB_DB_WARN_MB??2048),
    bookLimit:+(opts.bookLimit??process.env.BB_BOOK_LIMIT??8),
    webhookKey:opts.webhookKey??process.env.BB_WEBHOOK_KEY,
    require2fa:opts.require2fa??(process.env.NODE_ENV==='production'&&process.env.BB_ADMIN_2FA!=='0'),   // platform administrator must use an authenticator app
  };
  if(!cfg.webhookKey)cfg.webhookKey=(cfg.dev||cfg.demo)?'dev-webhook-key':crypto.randomBytes(24).toString('hex');   // never a guessable key outside development
  { // demo and development helpers must never face the internet
    let h='';try{h=new URL(opts.publicUrl??process.env.BB_PUBLIC_URL??'http://localhost').hostname}catch{}
    if((cfg.demo||cfg.dev)&&!['localhost','127.0.0.1','::1','[::1]',''].includes(h)&&!opts.allowPublicDemo)throw new Error('Refusing to start: demo/development mode is switched on but BB_PUBLIC_URL points to a public address ('+h+'). Remove BB_DEMO / BB_DEV on a real server.');
  }
  cfg.origin=opts.origin||cfg.publicUrl||undefined;
  const db=open(cfg.dbFile,{schema:cfg.pgSchema});
  // a database made before the relational tables is converted once, after a safety copy, and every record is checked on the way
  const mig=Store.migrateLegacy(db,{beforeFirst:()=>{if(cfg.dbIsFile){try{const f=cfg.dbFile+'.before-relational-'+Date.now()+'.bak';db.exec(`VACUUM INTO '${f.replace(/'/g,"''")}'`);console.log('Safety copy before converting the database to relational tables: '+f)}catch(e){throw new Error('Could not make the safety copy, so the database was not converted: '+e.message)}}}});
  if(mig.migrated)console.log(`Converted ${mig.migrated} records to relational tables and verified them.`);
  const dbBytes=()=>{try{return cfg.dbIsFile?(fs.existsSync(cfg.dbFile)?fs.statSync(cfg.dbFile).size:0):cfg.dbKind==='postgres'?db.prepare('SELECT pg_database_size(current_database()) b').get().b:0}catch{return 0}};
  let Sub=null;   // set below, once the helpers it needs exist
  const pfFor=(tid)=>{const pf=PF.resolve(db,cfg.secret,cfg,tid);return Sub&&!Sub.allows(tid,'card')?{...pf,mode:'off',blocked:'plan'}:pf};
  const seedFile=path.join(__dirname,'seed-state.json');
  const started=Date.now();
  for(const r of db.prepare("SELECT id,name FROM tenants WHERE slug IS NULL AND id!='platform'").all())db.prepare('UPDATE tenants SET slug=? WHERE id=?').run(r.id==='t1'?Booking.uniqueSlug(db,'ubuhle'):Booking.uniqueSlug(db,r.name),r.id);
  // Behind a reverse proxy every visitor looks like the proxy, which would share one rate limit and break PayFast's source check.
  // With BB_TRUST_PROXY=1 we use the address the proxy appended to X-Forwarded-For (last entry: the only one a visitor cannot forge).
  const clientIp=(req)=>{let ip=req.socket.remoteAddress||'';if(cfg.trustProxy){const x=String(req.headers['x-forwarded-for']||'').split(',').map(s=>s.trim()).filter(Boolean);if(x.length)ip=x[x.length-1]}return ip.replace(/^::ffff:/,'')};
  Mon.ensure(db);cfg.started=Date.now();
  const hits=new Map(); // naive per-IP rate limiter for auth routes

  /* ---------- first-run bootstrap ---------- */
  async function bootstrap(){
    if(process.env.BB_2FA_RESET&&TF.bootReset(process.env.BB_2FA_RESET))console.warn('[security] Two-factor was reset for '+process.env.BB_2FA_RESET+'. Remove BB_2FA_RESET now.');
    if(db.prepare('SELECT COUNT(*) c FROM tenants').get().c)return;
    const now=Date.now();
    db.prepare("INSERT INTO tenants(id,name,plan,status,created) VALUES('platform','BeautyBusiness Platform','Internal','active',?)").run(now);
    let adminPw=process.env.BB_ADMIN_PASSWORD||(cfg.demo?(process.env.BB_DEMO_PASSWORD||'Salon#2026'):null),generated=false;
    const adminEmail=process.env.BB_ADMIN_EMAIL||'platform@beautybusiness.example';
    if(!adminPw){adminPw=crypto.randomBytes(12).toString('base64url')+'aA1';generated=true}
    await Auth.createUser(db,{tenant:'platform',email:adminEmail,name:'Platform Team',role:'admin',password:adminPw,mustChange:!cfg.demo});
    cfg.firstRun={email:adminEmail,password:generated?adminPw:null};
    Audit.append(db,'platform',{action:'Platform created',detail:'First run'});
    if(cfg.demo&&fs.existsSync(seedFile)){
      const seedJ=JSON.parse(fs.readFileSync(seedFile,'utf8')),seed=seedJ.state;delete seed.tenants;delete seed.audit;rollDemoDates(seed,seedJ.today);
      db.prepare("INSERT INTO tenants(id,name,plan,status,created,slug) VALUES('t1','Ubuhle Hair & Beauty','Pro','active',?,'ubuhle')").run(now);
      seed.settings.online={...Booking.DEFAULT_ONLINE,enabled:true};
      Store.seedTenant(db,'t1',seed);
      const pw=process.env.BB_DEMO_PASSWORD||'Salon#2026';
      for(const [e,n,r,b,sid] of [['naomi','Naomi Sithole','owner','',''],['busisiwe','Busisiwe Ndlovu','manager','',''],['nomsa','Nomsa Zulu','reception','rb',''],['thandi','Thandi Mokoena','stylist','rb','st1'],['ruth','Ruth Naidoo','finance','',''],['kagiso','Kagiso Tau','stock','','']])
        await Auth.createUser(db,{tenant:'t1',email:e+'@ubuhle.example',name:n,role:r,branch:b,staffId:sid,password:pw});
      Audit.append(db,'t1',{action:'Business created',detail:'Demo data loaded'});
    }
  }

  /* ---------- helpers ---------- */
  const json=(res,code,obj)=>{const b=JSON.stringify(obj);res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...SEC});res.end(b)};
  const https=/^https:/.test(cfg.publicUrl||'');
  const SEC={...(https?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{}),'Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cross-Origin-Opener-Policy':'same-origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"};
  const readBody=(req,max=8e6)=>new Promise((res,rej)=>{let n=0;const ch=[];req.on('data',c=>{n+=c.length;if(n>max){rej(Object.assign(new Error('Request too large'),{code:413}));req.destroy()}else ch.push(c)});req.on('end',()=>{try{const txt=Buffer.concat(ch).toString();res(/x-www-form-urlencoded/.test(req.headers['content-type']||'')?{__raw:txt}:(ch.length?Object.defineProperty(JSON.parse(txt),'__raw',{value:txt,enumerable:false}):{}))}catch{rej(Object.assign(new Error('Invalid JSON'),{code:400}))}});req.on('error',rej)});
  const fail=(code,message,extra)=>Object.assign(new Error(message),{code,extra});
  const limited=(ip)=>{const now=Date.now(),a=(hits.get(ip)||[]).filter(t=>now-t<60e3);a.push(now);hits.set(ip,a);return a.length>(cfg.rate??40)};
  const who=(u)=>({userId:u.id,who:u.name,role:u.role});
  const pubUser=(u)=>({id:u.id,email:u.email,name:u.name,role:u.role,branch:u.branch,staffId:u.staff_id,tenant:u.tenant_id,tenantName:u.tname||undefined,mustChange:!!u.must_change});

  /* ---------- state sync ---------- */
  function readState(user){
    const t=user.tenant_id,all={...Store.loadShared(db,t)},hide=P.NO_READ[user.role]||[];   // shallow copy: the shared records are never changed
    for(const k of hide)all[k]=Store.emptyFor(k);
    if(user.role==='stock')all.clients=[];
    if(P.BRANCH_LOCKED.includes(user.role)&&user.branch){ // branch isolation on read
      all.appts=all.appts.filter(a=>a.branch===user.branch);all.invoices=all.invoices.filter(i=>i.branch===user.branch);
    }
    all.audit=Audit.list(db,t,100).map(r=>({ts:r.ts,who:r.who,role:r.role,action:r.action,detail:r.detail}));
    all.seq=Store.seqAll(db,t);all.tenants=[];
    return {state:all,revs:Store.revs(db,t)};
  }
  const FRONT=['msgs','stockLog','notes','tasks','approvals'];
  function applyPatches(user,body){
    const t=user.tenant_id,role=user.role;
    const cur=Store.loadShared(db,t),next=structuredClone(cur),changed={},touched=new Set(),counts=[];
    for(const [k,pt] of Object.entries(body.patches||{})){
      if(!P.ARR_KEYS.includes(k)&&!P.OBJ_KEYS.includes(k)||k==='seq')throw fail(400,`Unknown data set "${k}"`);
      if(!(P.WRITE[k]||[]).includes(role))throw fail(403,`Your role (${role}) can't change ${k}.`,{key:k});
      if(P.ARR_KEYS.includes(k)){
        const arr=next[k],idx=new Map(arr.map((x,i)=>[x.id,i])),ids=(changed[k]=new Set());let added=0;const fresh=[];
        for(const it of pt.up||[]){
          if(!it||typeof it.id!=='string')throw fail(400,`Every ${k} record needs an id`);
          if(idx.has(it.id))arr[idx.get(it.id)]=it;else{fresh.push(it);added++}
          ids.add(it.id);
        }
        if(fresh.length){if(pt.front||FRONT.includes(k)&&pt.front!==false)arr.unshift(...fresh);else arr.push(...fresh)}
        const del=new Set(pt.del||[]);if(del.size){next[k]=arr.filter(x=>!del.has(x.id));for(const d of del)ids.add(d)}
        if(added||del.size||(pt.up||[]).length)counts.push(`${k} +${added}${(pt.up||[]).length-added?` ~${(pt.up||[]).length-added}`:''}${del.size?` -${del.size}`:''}`);
        touched.add(k);
      }else{
        const o=next[k];for(const [kk,v] of Object.entries(pt.merge||{}))o[kk]=v;for(const kk of pt.del||[])delete o[kk];
        counts.push(`${k} edited`);touched.add(k);
      }
    }
    {const KEYF={payruns:'payroll',pkgDefs:'packages',memDefs:'packages',pkgs:'packages',members:'packages',campaigns:'care',statements:'accounting',autos:'autos'};
     for(const k of touched)if(KEYF[k])Sub.need(t,KEYF[k]);
     for(const id of changed.journals||[]){const j=next.journals.find(x=>x.id===id);if(j&&j.src==='manual'&&!cur.journals.some(x=>x.id===id))Sub.need(t,'accounting')}}   // manual journals belong to the accounting plan; automatic postings from sales are never blocked
    if(touched.has('branchesCfg'))Sub.checkBranches(t,((next.branchesCfg||{}).list||[]).length);
    // role/branch rules on the individual records that changed
    const lock=P.BRANCH_LOCKED.includes(role)&&user.branch;
    for(const k of ['appts','invoices'])if(lock)for(const id of changed[k]||[]){const it=next[k].find(x=>x.id===id);if(it&&it.branch!==user.branch)throw fail(403,'You can only change records for your own branch.',{key:k,id})}
    if(role==='stylist')for(const id of changed.appts||[]){const it=next.appts.find(x=>x.id===id);if(it&&it.staffId!==user.staff_id)throw fail(403,'Stylists can only update their own appointments.',{key:'appts',id})}
    for(const id of changed.approvals||[]){const o=cur.approvals.find(x=>x.id===id),n=next.approvals.find(x=>x.id===id);
      if(o&&n&&o.status!==n.status&&!['owner','manager'].includes(role))throw fail(403,'Only the owner or a manager can approve or decline requests.',{key:'approvals',id})}
    for(const id of changed.invoices||[]){const o=cur.invoices.find(x=>x.id===id),n=next.invoices.find(x=>x.id===id);
      if(o&&n&&(n.refunds||[]).length>(o.refunds||[]).length&&!['owner','manager','finance'].includes(role))throw fail(403,'Refunds need a manager, the owner or finance.',{key:'invoices',id})}
    const errs=INV.check(cur,next,changed,user,{manualJournal:P.MANUAL_JOURNAL});
    if(errs.length)throw fail(409,errs[0].message,{errors:errs});
    db.tx(()=>{
      Store.writeKeys(db,t,next,touched);
      for(const e of (body.events||[]).slice(0,100))Audit.append(db,t,{...who(user),action:String(e.action||'Change').slice(0,80),detail:e.detail});
      if(counts.length)Audit.append(db,t,{...who(user),action:'Data saved',detail:counts.join(', ')});
    });
    const r=Store.revs(db,t);return {revs:Object.fromEntries([...touched].map(k=>[k,r[k]]))};
  }

  /* ---------- users ---------- */
  const canManageUsers=(u)=>['owner','admin'].includes(u.role);
  function targetTenant(user,q){return user.role==='admin'?(q.tenant||user.tenant_id):user.tenant_id}
  async function newUser(user,b,q){
    if(!canManageUsers(user))throw fail(403,'Only the owner can add users.');
    const tenant=targetTenant(user,{tenant:b.tenant||q.tenant});
    if(!P.ROLES.includes(b.role)||(b.role==='admin'&&tenant!=='platform'))throw fail(400,'Pick a valid role.');
    if(tenant!=='platform')Sub.checkUsers(tenant);
    if(user.role==='owner'&&b.role==='admin')throw fail(403,'Not allowed.');
    if(!/^\S+@\S+\.\S+$/.test(b.email||''))throw fail(400,'Enter a valid email address.');
    if(tenant!=='platform'){const st=Store.loadAll(db,tenant),bl=(st.branchesCfg&&st.branchesCfg.list||[]).map(x=>x.id);
      if(b.branch&&bl.length&&!bl.includes(b.branch))throw fail(400,'Pick one of this business\'s branches.');
      if(b.role==='stylist'&&!(st.staff||[]).some(x=>x.id===b.staffId))throw fail(400,'Choose the team member this login belongs to.')}
    if(db.prepare('SELECT 1 FROM users WHERE email=?').get(b.email.trim().toLowerCase()))throw fail(409,'That email already has an account.');
    const pw=b.password||crypto.randomBytes(9).toString('base64url')+'Aa1';const bad=Auth.passwordProblem(pw);if(bad)throw fail(400,bad);
    const id=await Auth.createUser(db,{tenant,email:b.email,name:b.name||b.email,role:b.role,branch:b.branch||'',staffId:b.staffId||'',password:pw,mustChange:true});
    Audit.append(db,tenant,{...who(user),action:'User added',detail:`${b.email} as ${b.role}`});
    return {id,temporaryPassword:b.password?undefined:pw};
  }
  function userRow(u){return {id:u.id,email:u.email,name:u.name,role:u.role,branch:u.branch,staffId:u.staff_id,active:!!u.active,locked:u.locked_until>Date.now(),lastLogin:u.last_login,created:u.created,twofa:TF.enabled(u.id)}}

  /* ---------- router ---------- */
  const routes=[];const R=(m,p,f,o={})=>routes.push({m,re:new RegExp('^'+p.replace(/:(\w+)/g,'(?<$1>[^/]+)')+'$'),f,o});
  const need=(roles)=>(u)=>{if(!roles.includes(u.role))throw fail(403,'Your role does not allow this.')};
  const TF=require('./twofactor')({db,cfg,fail,Auth,Audit,Mon,INT});
  Sub=require('./subscription')({db,cfg,fail,Audit,INT,Mon,Auth});Sub.register(R,need);const WA=require('./whatsapp')({db,cfg,Mon});INT.configure(db,{simulate:!!(cfg.dev||cfg.demo),quota:Sub.msgQuota,used:Sub.msgsUsed,waOwn:WA.creds,waFail:WA.fail});


  /* ---------- PayFast ---------- */
  const payDone=(p)=>{if(p.kind==='deposit')Booking.markDepositPaid(db,p.tenant_id,p.target,'card')};
  R('POST','/api/payfast/itn',async(c)=>{
    const v=await PF.verifyItn(pfFor,db,c.body.__raw||'',c.ip);
    if(!v.ok){if(v.payment)Audit.append(db,v.payment.tenant_id,{who:'PayFast',role:'system',action:'Payment notification rejected',detail:`${v.payment.id}: ${v.error}`});Mon.log(db,'warn','itn_rejected',v.error||'rejected',v.payment?.tenant_id||null);throw fail(400,'rejected')}
    const st=v.status==='COMPLETE'?'paid':(v.status==='CANCELLED'?'cancelled':'failed');
    if(PF.setStatus(db,v.payment.id,st,v.pfId)&&st==='paid'){payDone(v.payment);Audit.append(db,v.payment.tenant_id,{who:'PayFast',role:'system',action:'Card payment received',detail:`${v.payment.id} R${v.payment.amount.toFixed(2)}`})}
    return {ok:true}},{pub:true});
  R('POST','/api/payments/link',async(c)=>{need(['owner','manager','reception','finance'])(c.user);const b=c.body,a=+b.amount;
    if(!(a>0)||a>100000)throw fail(400,'Enter an amount.');const pf=pfFor(c.user.tenant_id);if(pf.mode==='off')throw fail(400,'Card payments are not set up yet. The owner can connect PayFast in Settings → Integrations.');
    const p=PF.create(db,{tenant:c.user.tenant_id,kind:b.kind==='deposit'?'deposit':'invoice',target:String(b.target||'').slice(0,40),amount:a,desc:''});
    const back=c.origin+'/pay/'+p.id;db.prepare('UPDATE payments SET descr=? WHERE id=?').run(JSON.stringify({item:String(b.item||'Payment').slice(0,100),name:String(b.name||'').slice(0,80),email:String(b.email||'').slice(0,120),phone:String(b.phone||'').slice(0,20),ret:back,cancel:back}),p.id);
    return {id:p.id,url:c.origin+'/pay/'+p.id,mode:pf.mode}});
  R('GET','/api/payfast/config',async(c)=>{need(['owner','manager'])(c.user);return PF.publicConfig(pfFor(c.user.tenant_id),db,c.user.tenant_id,c.origin)});
  R('PUT','/api/payfast/config',async(c)=>{need(['owner'])(c.user);const r=PF.saveConfig(db,cfg.secret,c.user.tenant_id,c.body||{});if(r.error)throw fail(400,r.error);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'PayFast settings saved',detail:(c.body.mode==='live'?'live':'sandbox')});return PF.publicConfig(pfFor(c.user.tenant_id),db,c.user.tenant_id,c.origin)});
  R('DELETE','/api/payfast/config',async(c)=>{need(['owner'])(c.user);PF.clearConfig(db,c.user.tenant_id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'PayFast settings removed',detail:''});return PF.publicConfig(pfFor(c.user.tenant_id),db,c.user.tenant_id,c.origin)});
  R('GET','/api/payments/:id',async(c)=>{const p=db.prepare('SELECT id,status,amount,kind,target FROM payments WHERE id=? AND tenant_id=?').get(c.params.id,c.user.tenant_id);if(!p)throw fail(404,'Not found');return p});
  R('POST','/api/payfast/sim',async(c)=>{                      // offline test page; only exists in demo/dev when no merchant account is configured
    const p=db.prepare('SELECT * FROM payments WHERE id=?').get(String(c.body.id||''));if(!p||pfFor(p.tenant_id).mode!=='simulated')throw fail(404,'Not found');
    const ok=c.body.result==='paid';if(PF.setStatus(db,p.id,ok?'paid':'cancelled','sim')&&ok)payDone(p);return {ok:true}},{pub:true});
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  function payPage(res,id){
    const p=db.prepare('SELECT * FROM payments WHERE id=?').get(id),H={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...SEC,'Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'self' https://www.payfast.co.za https://sandbox.payfast.co.za; connect-src 'self'; frame-ancestors 'none'"};
    const page=(b)=>`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Pay securely</title><body style="font:16px system-ui;max-width:420px;margin:12vh auto;padding:0 20px;text-align:center">${b}</body>`;
    if(!p||p.status!=='pending'){res.writeHead(200,H);return res.end(page(`<h1>${p&&p.status==='paid'?'Payment received':'Payment link not active'}</h1><p>${p&&p.status==='paid'?'Thank you. You can close this page.':'This payment link has expired or was already used.'}</p>`))}
    const d=JSON.parse(p.descr||'{}'),pf=pfFor(p.tenant_id);
    if(pf.mode==='simulated'){res.writeHead(200,H);return res.end(page(`<h1>Test payment</h1><p>R${p.amount.toFixed(2)} · ${esc(d.item||'')}</p><p style="color:#a15c00">Demo mode: no real card is charged.</p><button id=ok style="padding:12px 20px;font-size:16px">Simulate successful payment</button> <button id=no style="padding:12px 20px;font-size:16px">Cancel</button><script>const go=async r=>{await fetch('/api/payfast/sim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:${JSON.stringify(p.id)},result:r})});location.href=r==='paid'?${JSON.stringify(d.ret||'/')}:${JSON.stringify(d.cancel||'/')}};ok.onclick=()=>go('paid');no.onclick=()=>go('no')</script>`))}
    const co=PF.checkout(pf,{payment:p,returnUrl:d.ret,cancelUrl:d.cancel,name:d.name,email:d.email,phone:d.phone,itemName:d.item});
    res.writeHead(200,H);res.end(page(`<h1>Taking you to PayFast…</h1><form id=f method=post action="${esc(co.action)}">${Object.entries(co.fields).map(([k,v])=>`<input type=hidden name="${esc(k)}" value="${esc(v)}">`).join('')}<noscript><button>Continue to PayFast</button></noscript></form><script>document.getElementById('f').submit()</script>`));
  }
  Booking.register({R,db,cfg,pfFor});
  Portal.register({R,db,cfg});
  R('GET','/api/health',async()=>({ok:true,mode:'api',version:'1.0.0',demo:cfg.demo,uptime:Math.round((Date.now()-started)/1000)}),{pub:true});
  R('POST','/api/auth/login',async(c)=>{
    if(limited(c.ip))throw fail(429,'Too many requests. Please wait a minute.');
    const r=await Auth.login(db,cfg.secret,c.body.email,c.body.password,{ip:c.ip,ua:c.req.headers['user-agent'],gate:TF.gate});
    if(r.gate){Audit.append(db,r.user.tenant_id,{userId:r.user.id,who:r.user.name,role:r.user.role,action:'Password accepted',detail:'waiting for two-factor code'});return r.gate}
    if(r.user)Audit.append(db,r.user.tenant_id,{userId:r.user.id,who:r.user.name,role:r.user.role,action:r.token?'Signed in':'Sign-in refused',detail:r.token?'':r.error});
    if(r.error==='locked'&&r.user&&/This account is locked/.test(r.message))Mon.log(db,'warn','lockout',`Account locked: ${r.user.email}`,r.user.tenant_id);
    if(r.error)throw fail(r.error==='locked'?423:401,r.message);
    const full=Auth.authenticate(db,cfg.secret,'Bearer '+r.token).user;
    return {token:r.token,user:pubUser(full)};
  },{pub:true});
  TF.register(R,need,pubUser,limited);
  R('POST','/api/auth/logout',async(c)=>{Auth.logout(db,c.sid);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'Signed out'});return {ok:true}});
  R('POST','/api/auth/forgot',async(c)=>{
    if(limited(c.ip))throw fail(429,'Too many requests. Please wait a minute.');
    const u=db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(String(c.body.email||'').trim().toLowerCase());
    let dev;
    const base=cfg.publicUrl||((cfg.dev||cfg.demo)?c.origin:'');   // never build an emailed link from the visitor's Host header: it could point at a look-alike site
    if(u&&!base)console.error('Password reset not emailed: set BB_PUBLIC_URL (https address of this site).');
    if(u&&base){const tok=Auth.createReset(db,u.id),link=`${base}/?reset=${tok}`;
      INT.enqueue(db,u.tenant_id,{channel:'email',to:u.email,body:`Reset your BeautyBusiness password: ${link} (valid 30 minutes). If you didn't ask for this, ignore this message.`,idem:'reset:'+tok});
      await INT.pump(db,u.tenant_id);Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Password reset requested'});if(cfg.dev)dev=tok}
    return {ok:true,message:'If that email belongs to an account, a reset link has been sent.',devToken:dev}; // identical response whether or not the account exists
  },{pub:true});
  R('POST','/api/auth/reset',async(c)=>{const r=await Auth.useReset(db,c.body.token,c.body.password);if(r.error)throw fail(400,r.error);
    const u=db.prepare('SELECT * FROM users WHERE id=?').get(r.userId);Audit.append(db,u.tenant_id,{userId:u.id,who:u.name,role:u.role,action:'Password reset completed'});return {ok:true}},{pub:true});
  R('POST','/api/auth/change',async(c)=>{
    if(!await Auth.verifyPassword(c.body.old||'',c.user.salt,c.user.pw_hash))throw fail(400,'Your current password is incorrect.');
    const bad=Auth.passwordProblem(c.body.password);if(bad)throw fail(400,bad);
    const {salt,hash}=await Auth.hashPassword(c.body.password);db.prepare('UPDATE users SET pw_hash=?,salt=?,must_change=0 WHERE id=?').run(hash,salt,c.user.id);
    Auth.revokeAll(db,c.user.id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'Password changed'});return {ok:true,relogin:true}});
  R('PUT','/api/tenant',async(c)=>{need(['owner'])(c.user);const slug=String(c.body.slug||'').toLowerCase().trim();if(!/^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$/.test(slug)||['api','book','pay','account','admin','assets'].includes(slug))throw fail(400,'Use 4–40 letters, numbers or hyphens, starting and ending with a letter or number.');
    if(db.prepare('SELECT 1 FROM tenants WHERE slug=? AND id!=?').get(slug,c.user.tenant_id))throw fail(409,'That address is already taken. Try another.');
    db.prepare('UPDATE tenants SET slug=? WHERE id=?').run(slug,c.user.tenant_id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'Booking page address changed',detail:slug});return {slug}});
  R('GET','/api/tenant',async(c)=>{const r=db.prepare('SELECT slug FROM tenants WHERE id=?').get(c.user.tenant_id);return {slug:r&&r.slug||''}});
  R('GET','/api/me',async(c)=>({user:pubUser(c.user),subscription:c.user.role==='admin'?undefined:Sub.summary(c.user.tenant_id)}));

  R('GET','/api/state',async(c)=>{if(c.user.role==='admin')throw fail(403,'Platform administrators don\'t have access to a business\'s records.');return readState(c.user)});
  R('GET','/api/state/revs',async(c)=>({revs:Store.revs(db,c.user.tenant_id)}));
  R('PUT','/api/state',async(c)=>{if(c.user.role==='admin')throw fail(403,'Platform administrators can\'t change a business\'s records.');return applyPatches(c.user,c.body)});
  R('POST','/api/seq',async(c)=>{if(c.user.role==='admin')throw fail(403,'No.');const k=String(c.body.key||'');if(!/^[A-Za-z]{1,4}$/.test(k))throw fail(400,'Bad key');return {n:Store.seqNext(db,c.user.tenant_id,k)}});

  R('GET','/api/audit',async(c)=>{need(['owner','admin','finance'])(c.user);const t=targetTenant(c.user,c.q);if(c.user.role!=='admin')Sub.need(t,'audit');return {rows:Audit.list(db,t,Math.min(+c.q.limit||100,500),+c.q.offset||0),verify:Audit.verify(db,t)}});
  R('GET','/api/audit/verify',async(c)=>{need(['owner','admin','finance'])(c.user);if(c.user.role!=='admin')Sub.need(c.user.tenant_id,'audit');return Audit.verify(db,targetTenant(c.user,c.q))});

  R('GET','/api/users',async(c)=>{need(['owner','admin'])(c.user);return {users:db.prepare('SELECT * FROM users WHERE tenant_id=? ORDER BY created').all(targetTenant(c.user,c.q)).map(userRow)}});
  R('POST','/api/users',async(c)=>newUser(c.user,c.body,c.q));
  R('PATCH','/api/users/:id',async(c)=>{
    need(['owner','admin'])(c.user);const t=db.prepare('SELECT * FROM users WHERE id=?').get(c.params.id);
    if(!t||(c.user.role==='owner'&&t.tenant_id!==c.user.tenant_id))throw fail(404,'User not found');
    const b=c.body,sets=[],vals=[];
    if(b.role!==undefined){if(!P.ROLES.includes(b.role)||(c.user.role==='owner'&&b.role==='admin'))throw fail(400,'Bad role');if(t.id===c.user.id&&b.role!==t.role)throw fail(400,'You can\'t change your own role.');sets.push('role=?');vals.push(b.role)}
    if(b.branch!==undefined){sets.push('branch=?');vals.push(b.branch)}
    if(b.name!==undefined){sets.push('name=?');vals.push(String(b.name).slice(0,80))}
    if(b.active!==undefined){if(t.id===c.user.id&&!b.active)throw fail(400,'You can\'t switch off your own account.');sets.push('active=?');vals.push(b.active?1:0)}
    if(b.unlock){sets.push('locked_until=0','failed=0')}
    if(!sets.length)return {ok:true};
    db.prepare(`UPDATE users SET ${sets.join(',')} WHERE id=?`).run(...vals,t.id);if(b.active===false||b.role!==undefined)Auth.revokeAll(db,t.id);
    Audit.append(db,t.tenant_id,{...who(c.user),action:'User changed',detail:`${t.email}: ${Object.keys(b).join(', ')}`});return {ok:true};
  });
  R('POST','/api/users/:id/reset',async(c)=>{
    need(['owner','admin'])(c.user);const t=db.prepare('SELECT * FROM users WHERE id=?').get(c.params.id);
    if(!t||(c.user.role==='owner'&&t.tenant_id!==c.user.tenant_id))throw fail(404,'User not found');
    const tok=Auth.createReset(db,t.id);INT.enqueue(db,t.tenant_id,{channel:'email',to:t.email,body:`Set a new BeautyBusiness password: ${cfg.publicUrl||c.origin}/?reset=${tok}`,idem:'reset:'+tok});await INT.pump(db,t.tenant_id);
    Audit.append(db,t.tenant_id,{...who(c.user),action:'Password reset sent',detail:t.email});
    // the signed-in owner/admin gets the link too, to pass on in person while email is not connected; the token is single-use and expires in 30 minutes
    return {ok:true,resetToken:tok,devToken:cfg.dev?tok:undefined}});

  /* integrations (simulated providers) */
  R('GET','/api/integrations',async(c)=>{const pf=pfFor(c.user.tenant_id);return {integrations:INT.INTEGRATIONS.map(i=>i.id==='card'?{...i,mode:pf.mode==='live'?'live (PayFast)':pf.mode==='sandbox'?'PayFast sandbox (test money)':pf.mode==='simulated'?'simulated':'not set up',needs:pf.configured?'Connected to PayFast ('+pf.source+'). Notifications arrive at '+((pf.publicUrl||c.origin)+'/api/payfast/itn'):'The owner connects PayFast in Settings → Integrations'}:i)}});
  R('POST','/api/outbox',async(c)=>{
    need(['owner','manager','reception','finance'])(c.user);const b=c.body;
    const r=INT.enqueue(db,c.user.tenant_id,{channel:b.channel||'whatsapp',to:b.to||'',body:b.body||'',idem:String(b.idem||'')});if(r.error)throw fail(400,r.error);
    if(r.duplicate)return {duplicate:true,message:r.message};
    return {message:await INT.deliver(db,r.message.id)}});
  R('GET','/api/outbox',async(c)=>{need(['owner','manager','admin','reception'])(c.user);const t=targetTenant(c.user,c.q);return {messages:db.prepare('SELECT id,channel,to_addr,status,attempts,err,provider_id,created,updated FROM outbox WHERE tenant_id=? ORDER BY created DESC LIMIT 200').all(t)}});
  R('POST','/api/outbox/pump',async(c)=>{need(['owner','manager','admin'])(c.user);return INT.pump(db,c.user.role==='admin'?(c.body.tenant||null):c.user.tenant_id,{now:c.body.now})});
  R('POST','/api/outbox/:id/retry',async(c)=>{need(['owner','manager','admin'])(c.user);const m=db.prepare('SELECT * FROM outbox WHERE id=?').get(c.params.id);
    if(!m||(c.user.role!=='admin'&&m.tenant_id!==c.user.tenant_id))throw fail(404,'Not found');db.prepare("UPDATE outbox SET status='queued',next_at=0,attempts=0 WHERE id=?").run(m.id);return {message:await INT.deliver(db,m.id)}});
  const keyOk=(c)=>{const a=Buffer.from(String(c.req.headers['x-webhook-key']||'')),b=Buffer.from(String(cfg.webhookKey));return a.length===b.length&&require('node:crypto').timingSafeEqual(a,b)};
  // client replies from the SMS/WhatsApp provider: "1" confirms, "2" asks to reschedule, "NO" cancels (see server/twoway.js)
  R('POST','/api/webhooks/inbound',async(c)=>{if(!keyOk(c))throw fail(401,'Bad webhook key');return Twoway.handle(db,c.body||{})},{pub:true});
  // A business connects its own WhatsApp Business number (owner only)
  R('GET','/api/whatsapp/config',async(c)=>{need(['owner','manager'])(c.user);return WA.publicConfig(c.user.tenant_id,c.origin)});
  R('PUT','/api/whatsapp/config',async(c)=>{need(['owner'])(c.user);const r=WA.save(c.user.tenant_id,c.body||{});if(r.error)throw fail(400,r.error);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'WhatsApp details saved'});return WA.publicConfig(c.user.tenant_id,c.origin)});
  R('POST','/api/whatsapp/test',async(c)=>{need(['owner'])(c.user);const r=await WA.test(c.user.tenant_id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'WhatsApp connection tested',detail:r.ok?'connected':'failed'});if(!r.ok)throw fail(400,r.error);return {...r,config:WA.publicConfig(c.user.tenant_id,c.origin)}});
  R('POST','/api/whatsapp/mode',async(c)=>{need(['owner'])(c.user);const r=WA.setMode(c.user.tenant_id,c.body.mode);if(r.error)throw fail(400,r.error);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'WhatsApp sender changed',detail:c.body.mode==='own'?'own number':'shared number'});return WA.publicConfig(c.user.tenant_id,c.origin)});
  R('DELETE','/api/whatsapp/config',async(c)=>{need(['owner'])(c.user);WA.clear(c.user.tenant_id);Audit.append(db,c.user.tenant_id,{...who(c.user),action:'WhatsApp details removed'});return WA.publicConfig(c.user.tenant_id,c.origin)});
  /* WhatsApp Cloud API webhook for a business with its OWN number: signed with that business's Meta app secret, replies go straight to that business */
  R('POST','/api/webhooks/whatsapp/:slug',async(c)=>{
    const t=WA.tenantBySlug(c.params.slug);const secret=t&&WA.webhookSecret(t.id);const sig=String(c.req.headers['x-hub-signature-256']||'');
    const want='sha256='+crypto.createHmac('sha256',secret||'x').update(c.body.__raw||'').digest('hex');
    if(!t||!secret||sig.length!==want.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(want)))throw fail(401,'Bad signature');
    for(const en of c.body.entry||[])for(const ch of en.changes||[]){const v=ch.value||{};
      for(const st of v.statuses||[]){if(['delivered','read','failed'].includes(st.status)){const m=db.prepare('SELECT tenant_id FROM outbox WHERE provider_id=?').get(st.id);if(m&&m.tenant_id===t.id)INT.receipt(db,st.id,st.status)}}
      for(const m of v.messages||[]){if(m.type!=='text'||!m.text)continue;
        try{await Twoway.handle(db,{slug:t.slug,from:'+'+m.from,text:m.text.body,id:m.id,channel:'whatsapp'})}catch(e){Mon.log(db,'warn','wa_inbound_failed',e.message,t.id)}}}
    return {ok:true}},{pub:true});
  /* WhatsApp Cloud API webhook (Meta): delivery receipts and client replies. The signature is checked with the app secret. */
  R('POST','/api/webhooks/whatsapp',async(c)=>{
    const secret=process.env.WHATSAPP_APP_SECRET||'';const sig=String(c.req.headers['x-hub-signature-256']||'');
    const want='sha256='+crypto.createHmac('sha256',secret).update(c.body.__raw||'').digest('hex');
    if(!secret||sig.length!==want.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(want)))throw fail(401,'Bad signature');
    let recent=null;
    for(const en of c.body.entry||[])for(const ch of en.changes||[]){const v=ch.value||{};
      for(const st of v.statuses||[]){if(['delivered','read','failed'].includes(st.status))INT.receipt(db,st.id,st.status)}
      for(const m of v.messages||[]){if(m.type!=='text'||!m.text)continue;
        recent=recent||db.prepare("SELECT tenant_id,to_addr FROM outbox WHERE channel='whatsapp' ORDER BY created DESC LIMIT 500").all();
        const hit=recent.find(r=>INT.e164(r.to_addr)===String(m.from));if(!hit)continue;     // a reply belongs to the business that messaged this number last
        const t=db.prepare('SELECT slug FROM tenants WHERE id=?').get(hit.tenant_id);if(!t||!t.slug)continue;
        try{await Twoway.handle(db,{slug:t.slug,from:'+'+m.from,text:m.text.body,id:m.id,channel:'whatsapp'})}catch(e){Mon.log(db,'warn','wa_inbound_failed',e.message,hit.tenant_id)}}}
    return {ok:true}},{pub:true});
  R('POST','/api/webhooks/receipt',async(c)=>{if(!keyOk(c))throw fail(401,'Bad webhook key');const r=INT.receipt(db,c.body.providerId,c.body.status);if(r.error)throw fail(400,r.error);return r},{pub:true});
  R('POST','/api/bank/import',async(c)=>{need(['owner','finance'])(c.user);Sub.need(c.user.tenant_id,'accounting');const p=INT.parseBankCsv(String(c.body.csv||'').slice(0,2e6));if(p.detected.error)throw fail(400,p.detected.error);
    const seen=new Map();const lines=p.lines.map(l=>{const base=c.user.tenant_id+l.date+l.desc+l.amt,n=(seen.get(base)||0)+1;seen.set(base,n);   // two identical lines on one day are two real transactions: number them
      return {...l,id:'BK'+crypto.createHash('sha1').update(base+(n>1?'#'+n:'')).digest('hex').slice(0,10)}});
    return {lines,skipped:p.skipped,detected:p.detected}});

  /* backups, export */
  R('GET','/api/backups',async(c)=>{need(['owner','admin'])(c.user);return {backups:db.prepare('SELECT id,ts,label,bytes,sha FROM backups WHERE tenant_id=? ORDER BY ts DESC').all(targetTenant(c.user,c.q))}});
  R('POST','/api/backups',async(c)=>{need(['owner','admin'])(c.user);const t=targetTenant(c.user,c.body.tenant?c.body:c.q);const r=Store.snapshot(db,t,c.body.label||'Manual backup');Audit.append(db,t,{...who(c.user),action:'Backup created',detail:r.id});return r});
  R('POST','/api/backups/:id/restore',async(c)=>{need(['owner','admin'])(c.user);const b=db.prepare('SELECT tenant_id FROM backups WHERE id=?').get(c.params.id);
    if(!b||(c.user.role==='owner'&&b.tenant_id!==c.user.tenant_id))throw fail(404,'Backup not found');
    Store.snapshot(db,b.tenant_id,'Automatic safety copy before restore');const r=Store.restore(db,b.tenant_id,c.params.id);if(r.error)throw fail(400,r.error);
    Audit.append(db,b.tenant_id,{...who(c.user),action:'Backup restored',detail:c.params.id});return r});
  R('GET','/api/backups/:id/verify',async(c)=>{need(['owner','admin'])(c.user);const b=db.prepare('SELECT * FROM backups WHERE id=?').get(c.params.id);
    if(!b||(c.user.role==='owner'&&b.tenant_id!==c.user.tenant_id))throw fail(404,'Backup not found');
    const intact=require('node:crypto').createHash('sha256').update(b.data).digest('hex')===b.sha;let errs=[];
    if(intact)errs=Backup.checkState(JSON.parse(require('node:zlib').gunzipSync(b.data)).state);
    return {ok:intact&&!errs.length,intact,problems:errs.slice(0,10)}});
  R('POST','/api/admin/file-backup',async(c)=>{need(['admin'])(c.user);if(!cfg.dbIsFile&&cfg.dbKind!=='postgres')throw fail(400,'This server has no database to back up');
    const r=Backup.fileBackup(db,cfg.backupDir,{keep:cfg.backupKeep,label:'manual'});const v=Backup.verifyFile(r.file,db);return {...r,verified:v}});
  R('GET','/api/export',async(c)=>{need(['owner'])(c.user);Sub.need(c.user.tenant_id,'audit');Audit.append(db,c.user.tenant_id,{...who(c.user),action:'Full data export'});return {exportedAt:new Date().toISOString(),business:c.user.tname,data:Store.loadAll(db,c.user.tenant_id)}});

  /* ---------- monitoring ---------- */
  R('GET','/healthz',async(c)=>{try{db.prepare('SELECT 1').get()}catch{throw fail(503,'database unavailable')}return {ok:true,uptime:Math.round((Date.now()-started)/1000)}},{pub:true});
  R('GET','/api/monitor',async(c)=>{need(['owner','manager','admin'])(c.user);const adm=c.user.role==='admin',t=adm?null:c.user.tenant_id,now=Date.now();
    const q=(sql,...a)=>db.prepare(sql).get(...a).c,tf=t?' AND tenant_id=?':'',ta=t?[t]:[];
    let lastBackup=0;try{if(fs.existsSync(cfg.backupDir))for(const f of fs.readdirSync(cfg.backupDir))if(/^bb-.*\.(db|pgdump)$/.test(f))lastBackup=Math.max(lastBackup,fs.statSync(path.join(cfg.backupDir,f)).mtimeMs)}catch{}
    const snap=db.prepare('SELECT MAX(ts) m FROM backups'+(t?' WHERE tenant_id=?':'')).get(...ta).m;
    return {alerts:Mon.open(db,t).filter(a=>adm||a.tenant_id),   // owners never see platform-wide alerts
      events:Mon.recent(db,t,30).filter(e=>adm||e.tenant_id),
      stats:{messagesDead24h:q("SELECT COUNT(*) c FROM outbox WHERE status='dead' AND updated>=?"+tf,now-864e5,...ta),messagesWaiting:q("SELECT COUNT(*) c FROM outbox WHERE status IN ('queued','retry')"+tf,...ta),
        paymentsFailed24h:q("SELECT COUNT(*) c FROM payments WHERE status IN ('failed','cancelled') AND updated>=?"+tf,now-864e5,...ta),paymentsPending:q("SELECT COUNT(*) c FROM payments WHERE status='pending'"+tf,...ta),
        lastRestorePoint:snap||null,...(adm?{lastFileBackup:lastBackup||null,uptimeSeconds:Math.round((now-started)/1000),dbBytes:dbBytes(),alertsConfigured:!!(cfg.alertWebhook||cfg.alertEmail)}:{})}}});
  R('POST','/api/monitor/check',async(c)=>{need(['admin'])(c.user);const r=await jobs.monitor();const integ=c.body.integrity?jobs.integrity():undefined;return {...r,integrityProblems:integ}});

  /* platform administration */
  R('GET','/api/admin/overview',async(c)=>{need(['admin'])(c.user);
    const PRICE={Starter:590,Growth:1490,Pro:2490,Internal:0};
    const ts=db.prepare("SELECT * FROM tenants WHERE id!='platform' ORDER BY created").all().map(t=>({id:t.id,name:t.name,plan:t.plan,status:t.status,flags:JSON.parse(t.flags),created:t.created,sub:(Sub.row(t.id)||{}).status||'legacy',mrr:(t.status==='active'&&['active','legacy'].includes((Sub.row(t.id)||{}).status||'legacy'))?(Plans.of(t.plan).price||0):0,
      users:db.prepare('SELECT COUNT(*) c FROM users WHERE tenant_id=? AND active=1').get(t.id).c,lastLogin:db.prepare('SELECT MAX(last_login) m FROM users WHERE tenant_id=?').get(t.id).m,
      wa:WA.status(t.id),waFailed:db.prepare("SELECT COUNT(*) c FROM outbox WHERE tenant_id=? AND channel='whatsapp' AND status='dead' AND updated>=?").get(t.id,Date.now()-7*864e5).c,
      auditOk:Audit.verify(db,t.id).ok,bytes:db.prepare('SELECT COALESCE(SUM(LENGTH(json)),0) b FROM state WHERE tenant_id=?').get(t.id).b,
      lastBackup:db.prepare('SELECT MAX(ts) m FROM backups WHERE tenant_id=?').get(t.id).m}));
    return {tenants:ts,mrr:ts.reduce((s,t)=>s+t.mrr,0),outbox:Object.fromEntries(db.prepare('SELECT status,COUNT(*) c FROM outbox GROUP BY status').all().map(r=>[r.status,r.c])),
      sessions:db.prepare('SELECT COUNT(*) c FROM sessions WHERE revoked=0 AND exp>?').get(Date.now()).c,lockedUsers:db.prepare('SELECT COUNT(*) c FROM users WHERE locked_until>?').get(Date.now()).c,
      health:{uptime:Math.round((Date.now()-started)/1000),node:process.version,dbBytes:dbBytes(),database:cfg.dbKind,mode:cfg.dev?'development':'production'}}});
  R('POST','/api/admin/tenants',async(c)=>{need(['admin'])(c.user);const b=c.body;
    if(!b.name||!/^\S+@\S+\.\S+$/.test(b.ownerEmail||''))throw fail(400,'Business name and a valid owner email are required.');
    if(db.prepare('SELECT 1 FROM users WHERE email=?').get(b.ownerEmail.toLowerCase()))throw fail(409,'That email already has an account.');
    const id='t_'+crypto.randomBytes(4).toString('hex');db.prepare('INSERT INTO tenants(id,name,plan,status,created,slug) VALUES(?,?,?,?,?,?)').run(id,b.name,'Trial','trial',Date.now(),Booking.uniqueSlug(db,b.name));
    const tpl=fs.existsSync(seedFile)?JSON.parse(fs.readFileSync(seedFile,'utf8')).state:null;if(tpl){delete tpl.tenants;delete tpl.audit;Store.seedTenant(db,id,Store.blankFrom(tpl,b.name))}
    const pw=crypto.randomBytes(9).toString('base64url')+'Aa1';await Auth.createUser(db,{tenant:id,email:b.ownerEmail,name:b.ownerName||'Owner',role:'owner',password:pw,mustChange:true});
    Audit.append(db,id,{...who(c.user),action:'Business created',detail:b.name});Audit.append(db,'platform',{...who(c.user),action:'Business created',detail:`${b.name} (${id})`});
    if(b.mode==='comped'&&Plans.PAID.includes(b.plan))Sub.comp(id,b.plan);else Sub.startTrial(id);
    return {id,ownerTemporaryPassword:pw}});
  R('PATCH','/api/admin/tenants/:id',async(c)=>{need(['admin'])(c.user);const t=db.prepare('SELECT * FROM tenants WHERE id=?').get(c.params.id);if(!t||t.id==='platform')throw fail(404,'Not found');
    const b=c.body;if(b.status){if(!['active','suspended','trial','past_due'].includes(b.status))throw fail(400,'Bad status');if(b.status==='suspended'||!Sub.row(t.id))db.prepare('UPDATE tenants SET status=? WHERE id=?').run(b.status,t.id);else if(['active','past_due','trial'].includes(b.status)&&['suspended','lapsed'].includes(t.status))Sub.reactivate(t.id,+b.graceDays||7);else db.prepare('UPDATE tenants SET status=? WHERE id=?').run(b.status,t.id);if(b.status==='suspended'){const sr=Sub.row(t.id);if(sr)db.prepare("UPDATE subscriptions SET status='suspended',updated=? WHERE tenant_id=?").run(Date.now(),t.id)}if(b.status==='suspended')for(const u of db.prepare('SELECT id FROM users WHERE tenant_id=?').all(t.id))Auth.revokeAll(db,u.id)}
    if(b.comp&&Plans.PAID.includes(b.plan||t.plan))Sub.comp(t.id,b.plan||t.plan);
    else if(b.plan){if(!Plans.PLANS[b.plan]||b.plan==='Internal')throw fail(400,'Unknown plan');const sr=Sub.row(t.id);if(sr&&sr.status==='active')throw fail(409,'This business pays by card. Its plan changes when the owner chooses a new plan under Settings → Subscription, or make it complimentary first.');db.prepare('UPDATE tenants SET plan=? WHERE id=?').run(b.plan,t.id)}
    if(b.flags)db.prepare('UPDATE tenants SET flags=? WHERE id=?').run(JSON.stringify(b.flags),t.id);
    Audit.append(db,'platform',{...who(c.user),action:'Business changed',detail:`${t.name}: ${Object.keys(b).join(', ')}`});Audit.append(db,t.id,{...who(c.user),action:'Subscription/status changed by platform',detail:JSON.stringify(b)});return {ok:true}});
  R('GET','/api/admin/verify-all',async(c)=>{need(['admin'])(c.user);return {results:db.prepare('SELECT id,name FROM tenants').all().map(t=>({id:t.id,name:t.name,...Audit.verify(db,t.id)}))}});

  /* ---------- static + dispatch ---------- */
  const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
  // Pages carry exactly one inline script: allow that script by its hash instead of allowing every inline script ('unsafe-inline'),
  // so an injected <script> or onerror= handler would not run even if some text were ever left unescaped.
  const cspCache=new Map();
  function pageCsp(full){const m=fs.statSync(full).mtimeMs,c=cspCache.get(full);if(c&&c.m===m)return c.v;
    const html=fs.readFileSync(full,'utf8'),hs=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>"'sha256-"+crypto.createHash('sha256').update(x[1]).digest('base64')+"'");
    const v=SEC['Content-Security-Policy'].replace("script-src 'self' 'unsafe-inline'","script-src 'self' "+hs.join(' '));cspCache.set(full,{m,v});return v}
  function serveStatic(req,res,pathname){
    const f=/^\/book(\/[a-z0-9-]*)?\/?$/.test(pathname)?'book.html':/^\/account(\/[a-z0-9-]*)?\/?$/.test(pathname)?'account.html':pathname==='/'||!path.extname(pathname)?'index.html':pathname.slice(1);const full=path.resolve(cfg.publicDir,f);
    if(!full.startsWith(path.resolve(cfg.publicDir)+path.sep)||!fs.statSync(full,{throwIfNoEntry:false})?.isFile()){res.writeHead(404,SEC);return res.end('Not found')}
    const H={'Content-Type':MIME[path.extname(full)]||'application/octet-stream','Cache-Control':'no-cache',...SEC};
    if(path.extname(full)==='.html')H['Content-Security-Policy']=pageCsp(full);
    res.writeHead(200,H);fs.createReadStream(full).pipe(res);
  }
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://x');
    {const wm=/^\/api\/webhooks\/whatsapp\/([a-z0-9-]{1,60})$/.exec(url.pathname);if(wm&&req.method==='GET'){const t=WA.tenantBySlug(wm[1]),tok=t?WA.verifyToken(t.id):'',ok=t&&url.searchParams.get('hub.mode')==='subscribe'&&url.searchParams.get('hub.verify_token')===tok;
      res.writeHead(ok?200:403,{'Content-Type':'text/plain',...SEC});return res.end(ok?String(url.searchParams.get('hub.challenge')||'').slice(0,200):'forbidden')}}
    if(url.pathname==='/api/webhooks/whatsapp'&&req.method==='GET'){   // Meta's one-time subscription check
      const tok=process.env.WHATSAPP_VERIFY_TOKEN||'',ok=tok&&url.searchParams.get('hub.mode')==='subscribe'&&url.searchParams.get('hub.verify_token')===tok;
      res.writeHead(ok?200:403,{'Content-Type':'text/plain',...SEC});return res.end(ok?String(url.searchParams.get('hub.challenge')||'').slice(0,200):'forbidden')}
    {const lm=/^\/legal\/(terms|privacy|refunds)\/?$/.exec(url.pathname);if(lm&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache',...SEC});return res.end(require('./legal').page(lm[1]))}}
    if(/^\/pay\/pm_[0-9a-f]+$/.test(url.pathname)&&req.method==='GET')return payPage(res,url.pathname.slice(5));
    if(/^\/pay\/sub\/sc_[0-9a-f]+$/.test(url.pathname)&&req.method==='GET')return Sub.page(res,url.pathname.slice(9),{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...SEC,'Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'self' https://www.payfast.co.za https://sandbox.payfast.co.za; connect-src 'self'; frame-ancestors 'none'"},esc);
    if(!url.pathname.startsWith('/api/')&&url.pathname!=='/healthz'){if(req.method!=='GET')return json(res,405,{error:'Method not allowed'});return serveStatic(req,res,url.pathname)}
    try{
      const route=routes.map(r=>r.m===req.method?{r,m:r.re.exec(url.pathname)}:null).find(x=>x&&x.m);
      if(!route)throw fail(404,'No such endpoint');
      const c={req,ip:clientIp(req),q:Object.fromEntries(url.searchParams),params:route.m.groups||{},origin:cfg.origin||`http://${req.headers.host}`,body:(req.method==='GET')?{}:await readBody(req,route.r.o.pub||!req.headers.authorization?256e3:8e6)};
      if(!route.r.o.pub){const a=Auth.authenticate(db,cfg.secret,req.headers.authorization);if(!a)throw fail(401,'Please sign in again.');c.user=a.user;c.sid=a.sid;
        if(a.user.tstatus==='lapsed'&&!/^\/api\/(me|subscription|auth\/)/.test(url.pathname))throw fail(402,'Your subscription has lapsed. Renew it to open your business again.',{lapsed:true})}
      json(res,200,await route.r.f(c));
    }catch(e){
      if(!e.code||typeof e.code!=='number'){console.error(e);Mon.log(db,'error','server_error',`${req.method} ${url.pathname}: ${e.message}`);return json(res,500,{error:'Something went wrong on our side.'})}
      json(res,e.code,{error:e.message,...(e.extra||{})});
    }
  });
  /* ---------- scheduled work (started by startJobs; each piece can also be run directly) ---------- */
  const jobs={
    snapshots(){for(const t of db.prepare("SELECT id FROM tenants WHERE id!='platform'").all()){const last=db.prepare('SELECT MAX(ts) m FROM backups WHERE tenant_id=?').get(t.id).m;if(!last||Date.now()-last>24*3600e3)Store.snapshot(db,t.id,'Nightly backup')}},
    // a whole-database file copy once a day, verified straight away
    fileBackup(){if(cfg.dbKind==='memory')return null;
      const f=fs.existsSync(cfg.backupDir)?fs.readdirSync(cfg.backupDir).filter(x=>/^bb-daily-.*\.(db|pgdump)$/.test(x)).sort().pop():null;
      if(f&&Date.now()-fs.statSync(path.join(cfg.backupDir,f)).mtimeMs<=24*3600e3)return null;
      try{const r=Backup.fileBackup(db,cfg.backupDir,{keep:cfg.backupKeep,label:'daily'}),v=Backup.verifyFile(r.file,db);if(!v.ok)Mon.log(db,'critical','backup_failed','Backup did not verify: '+v.problems.join('; '));return v}
      catch(e){Mon.log(db,'critical','backup_failed',e.message);return null}},
    async alert(text,a){   // delivery: webhook (Slack/Teams/Discord style) and email to the operator
      if(cfg.alertWebhook){const r=await fetch(cfg.alertWebhook,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,content:text,level:a.level,key:a.key,kind:a.kind}),signal:AbortSignal.timeout(5000)});if(!r.ok)throw new Error('webhook answered '+r.status)}
      if(cfg.alertEmail){INT.enqueue(db,'platform',{channel:'email',to:cfg.alertEmail,body:text,idem:'alert:'+a.key+':'+a.kind+':'+Math.floor(Date.now()/36e5)});await INT.pump(db,'platform')}
      if(!cfg.alertWebhook&&!cfg.alertEmail)console.error('ALERT',text)},
    // Automatic client messages: reminders, thank-you, review, birthday, rebook, no-show. Safe to run repeatedly (duplicates are blocked by key).
    automations(now){const out=[];
      for(const t of db.prepare("SELECT id FROM tenants WHERE id!='platform' AND status IN ('active','trial','past_due')").all()){
        if(!Sub.allows(t.id,'autos'))continue;   // automations are part of the Growth and Pro plans (and the trial)
        const st=Store.loadAll(db,t.id);st.seq=st.seq||{};if(!(st.autos||[]).some(a=>a.on))continue;
        const E=Booking.engine(st,now);
        const before=Store.seqAll(db,t.id);st.seq={...before};
        const r=E.runAutos({nowMin:E.CLOCK});
        if(!r.msgs.length)continue;
        for(const m of r.msgs){const c=st.clients.find(x=>x.id===m.clientId);
          const q=INT.enqueue(db,t.id,{channel:m.channel,to:c&&c.phone||'',body:m.text,idem:m.key+'|auto'});
          if(q.error){m.status='failed';m.err=q.error}}
        Store.writeKeys(db,t.id,st,['msgs','autos']);Store.seqRaise(db,t.id,st.seq);
        Audit.append(db,t.id,{userId:null,who:'Automations',role:'system',action:'Automated messages queued',detail:`${r.msgs.length} queued, ${r.dup} duplicates blocked, ${r.consent} blocked by consent`});
        out.push({tenant:t.id,queued:r.msgs.length,dup:r.dup,consent:r.consent});
      }return out},
    billing(now){return Sub.billing(now)},
    monitor(){return Mon.tick(db,cfg,jobs.alert)},
    integrity(){const n=Mon.integrity(db);Mon.prune(db);return n},
  };
  function startJobs(){
    const every=(ms,f)=>setInterval(()=>{Promise.resolve().then(f).catch(e=>Mon.log(db,'error','job_failed',e.message))},ms).unref();
    every(30e3,()=>INT.pump(db,null));every(3600e3,()=>{jobs.snapshots();jobs.fileBackup()});every(5*60e3,jobs.monitor);every(15*60e3,()=>jobs.automations());every(24*3600e3,jobs.integrity);every(3600e3,()=>jobs.billing());
    setTimeout(()=>{jobs.billing();jobs.snapshots();jobs.fileBackup();jobs.integrity();jobs.monitor()},15e3).unref();
    process.on('unhandledRejection',e=>Mon.log(db,'error','unhandled_rejection',e&&e.message||e));
  }
  server.headersTimeout=15e3;server.requestTimeout=30e3;server.keepAliveTimeout=5e3;   // slow-connection (slowloris) protection
  return {server,db,cfg,jobs,startJobs,bootstrap,listen:()=>new Promise(r=>server.listen(cfg.port,()=>r(server.address().port))),close:()=>new Promise(r=>{server.close(()=>{try{if(cfg.pgSchema&&db.dropSchema)db.dropSchema()}catch(e){}try{db.close()}catch(e){}r()});server.closeAllConnections&&server.closeAllConnections()})};
}
function loadSecret(dbFile,pg,dataDir,ephemeral){
  if(dbFile===':memory:'||ephemeral)return crypto.randomBytes(32).toString('hex');
  const f=path.join(dataDir,'.secret');fs.mkdirSync(path.dirname(f),{recursive:true});
  if(fs.existsSync(f))return fs.readFileSync(f,'utf8').trim();const s=crypto.randomBytes(32).toString('hex');fs.writeFileSync(f,s,{mode:0o600});return s;
}
module.exports={createApp};
if(require.main===module){
  (async()=>{const app=createApp();await app.bootstrap();const p=await app.listen();
    console.log(`BeautyBusiness is running on http://localhost:${p}  (${app.cfg.dev?'development':'production'} mode, database ${app.cfg.dbKind==='postgres'?'PostgreSQL':app.cfg.dbFile})`);
    if(app.cfg.firstRun&&app.cfg.firstRun.password)console.log(`\nFIRST RUN: sign in as ${app.cfg.firstRun.email} with the one-time password ${app.cfg.firstRun.password}\nYou will be asked to change it. This is shown once; set BB_ADMIN_PASSWORD to choose your own next time.\n`);
    if(app.cfg.demo)console.log('DEMO MODE: sample salon loaded (owner naomi@ubuhle.example, platform admin platform@beautybusiness.example). Password is BB_DEMO_PASSWORD, default "Salon#2026". Never run demo mode on the internet.');
    app.startJobs();
  })().catch(e=>{console.error(e.message);process.exit(1)});
}
