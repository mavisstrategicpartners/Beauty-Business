'use strict';
/* Platform subscriptions: salons pay the PLATFORM OWNER monthly through PayFast recurring billing.
   This is separate from a salon taking card payments from its own clients (payfast.js).
   Environment (the platform owner's own PayFast account, NOT a salon's):
     PLATFORM_PAYFAST_MERCHANT_ID, PLATFORM_PAYFAST_MERCHANT_KEY, PLATFORM_PAYFAST_PASSPHRASE, PLATFORM_PAYFAST_SANDBOX=1|0
   With no merchant id the module runs SIMULATED in dev/demo and is OFF in production. */
const crypto=require('node:crypto');
const Plans=require('./plans');
const PF=require('./payfast');
const {rid}=require('./db');
const DAY=864e5;
const HOSTS={sandbox:'sandbox.payfast.co.za',live:'www.payfast.co.za'};

function platformPF(cfg){
  const id=process.env.PLATFORM_PAYFAST_MERCHANT_ID||'',key=process.env.PLATFORM_PAYFAST_MERCHANT_KEY||'',pass=process.env.PLATFORM_PAYFAST_PASSPHRASE||'';
  const sandbox=process.env.PLATFORM_PAYFAST_SANDBOX?process.env.PLATFORM_PAYFAST_SANDBOX==='1':(cfg.dev||cfg.demo);
  const configured=!!(id&&key);
  return {id,key,pass,sandbox,configured,mode:configured?(sandbox?'sandbox':'live'):((cfg.dev||cfg.demo)?'simulated':'off'),
    host:sandbox?HOSTS.sandbox:HOSTS.live,publicUrl:(cfg.publicUrl||process.env.BB_PUBLIC_URL||'').replace(/\/$/,''),skipValidate:!!cfg.payfastSkipValidate};
}
/* PayFast signs fields in the documented order, not alphabetically */
const ORDER=['merchant_id','merchant_key','return_url','cancel_url','notify_url','name_first','name_last','email_address','m_payment_id','amount','item_name','item_description','custom_str1','custom_str2','subscription_type','billing_date','recurring_amount','frequency','cycles'];

module.exports=function(ctx){
  const {db,cfg,fail,Audit,INT,Mon,Auth}=ctx;
  const pf=()=>platformPF(cfg);
  const Inv=require('./invoices')(db);
  const row=(t)=>db.prepare('SELECT * FROM subscriptions WHERE tenant_id=?').get(t);
  const tenant=(t)=>db.prepare('SELECT * FROM tenants WHERE id=?').get(t);
  const ev=(t,kind,amount,pfId,detail)=>db.prepare('INSERT INTO sub_events(id,tenant_id,ts,kind,amount,pf_id,detail) VALUES(?,?,?,?,?,?,?)').run(rid('se_'),t,Date.now(),kind,amount??null,pfId||null,detail||'');
  const owners=(t)=>db.prepare("SELECT email FROM users WHERE tenant_id=? AND role='owner' AND active=1").all(t);
  function notifyOwner(t,idem,body){for(const o of owners(t))try{INT.enqueue(db,t,{channel:'email',to:o.email,body,idem:idem+':'+o.email})}catch{}}
  const setTenant=(t,fields)=>{for(const [k,v] of Object.entries(fields))db.prepare(`UPDATE tenants SET ${k}=? WHERE id=?`).run(v,t)};

  /* ---------- state helpers ---------- */
  function startTrial(t,now=Date.now()){
    db.prepare('INSERT INTO subscriptions(tenant_id,status,plan,trial_ends,updated) VALUES(?,?,?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET status=excluded.status,plan=excluded.plan,trial_ends=excluded.trial_ends,updated=excluded.updated').run(t,'trial','Trial',now+Plans.TRIAL_DAYS*DAY,now);
    setTenant(t,{plan:'Trial',status:'trial'});ev(t,'trial_started',null,null,`${Plans.TRIAL_DAYS} days`);
  }
  function comp(t,plan,now=Date.now()){   // free of charge, never billed or suspended automatically
    if(!Plans.PAID.includes(plan))throw fail(400,'Pick Starter, Growth or Pro.');
    db.prepare('INSERT INTO subscriptions(tenant_id,status,plan,updated) VALUES(?,?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET status=excluded.status,plan=excluded.plan,grace_ends=NULL,trial_ends=NULL,updated=excluded.updated').run(t,'comped',plan,now);
    setTenant(t,{plan,status:'active'});ev(t,'comped',null,null,plan);
  }
  function summary(t){
    const tn=tenant(t);if(!tn)return null;const s=row(t),p=Plans.of(tn.plan);
    const users=db.prepare('SELECT COUNT(*) c FROM users WHERE tenant_id=? AND active=1').get(t).c;
    let branches=1;try{const b=db.prepare("SELECT json FROM state WHERE tenant_id=? AND key='branchesCfg'").get(t);branches=(JSON.parse(b&&b.json||'{}').list||[]).length||1}catch{}
    const now=Date.now();
    return {plan:tn.plan,label:p.label,price:p.price,status:s?s.status:'legacy',tenantStatus:tn.status,
      trialEnds:s&&s.trial_ends||null,trialDaysLeft:s&&s.status==='trial'&&s.trial_ends?Math.max(0,Math.ceil((s.trial_ends-now)/DAY)):null,
      graceEnds:s&&s.grace_ends||null,paidUntil:s&&s.paid_until||null,lastPaid:s&&s.last_paid||null,
      limits:{users:p.users,branches:p.branches,msgs:p.msgs},features:Object.fromEntries(Object.keys(Plans.FEATURES).concat('card').map(k=>[k,!!p[k]])),support:p.support,usage:{users,branches,msgs:msgsUsed(t)},
      tiers:Plans.PAID.map(n=>({id:n,...Plans.PLANS[n]})),featureNames:Plans.FEATURES,billing:pf().mode};
  }
  const allows=(t,feature)=>{const tn=tenant(t);return !!(tn&&Plans.of(tn.plan)[feature])};
  /* throws a clear "upgrade" answer when the plan lacks a feature */
  function need(t,feature){
    if(allows(t,feature))return;const min=Plans.minPlan(feature);
    throw fail(402,`${Plans.FEATURES[feature]||feature} ${Plans.FEATURES[feature]?'is':'are'} part of the ${min} plan and above. Upgrade under Settings → Subscription.`,{upgrade:min,feature});
  }
  const monthStart=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1).getTime()};
  const msgsUsed=(t)=>db.prepare("SELECT COUNT(*) c FROM outbox WHERE tenant_id=? AND channel IN ('whatsapp','sms') AND via IS NULL AND status!='dead' AND created>=?").get(t,monthStart()).c;
  /* monthly WhatsApp/SMS allowance per plan (null = unlimited) */
  const msgQuota=(t)=>{const tn=tenant(t);return tn&&t!=='platform'?Plans.of(tn.plan).msgs:null};
  function checkUsers(t){
    const tn=tenant(t);if(!tn||t==='platform')return;const p=Plans.of(tn.plan);if(p.users==null)return;
    const n=db.prepare('SELECT COUNT(*) c FROM users WHERE tenant_id=? AND active=1').get(t).c;
    if(n>=p.users)throw fail(402,`Your ${p.label} plan includes ${p.users} users and you have ${n}. Upgrade your plan under Settings → Subscription to add more.`);
  }
  function checkBranches(t,count){
    const tn=tenant(t);if(!tn||t==='platform')return;const p=Plans.of(tn.plan);
    if(p.branches!=null&&count>p.branches)throw fail(402,`Your ${p.label} plan includes ${p.branches} branch${p.branches===1?'':'es'}. Upgrade your plan under Settings → Subscription to add more.`);
  }

  /* ---------- checkout ---------- */
  function checkout(t,plan,user,origin){
    if(!Plans.PAID.includes(plan))throw fail(400,'Pick Starter, Growth or Pro.');
    const mode=pf().mode;if(mode==='off')throw fail(400,'Online subscription payment is not switched on yet. Contact the platform administrator.');
    const s=row(t);if(s&&s.status==='comped')throw fail(400,'Your account is complimentary, so no payment is needed.');
    const id=rid('sc_'),price=Plans.PLANS[plan].price;
    db.prepare('INSERT INTO sub_checkouts(id,tenant_id,plan,amount,status,email,created) VALUES(?,?,?,?,?,?,?)').run(id,t,plan,price,'pending',user.email,Date.now());
    return {url:(pf().publicUrl||origin)+'/pay/sub/'+id,id,mode};
  }
  function fieldsFor(co,origin){
    const p=pf(),base=p.publicUrl||origin,t=tenant(co.tenant_id),first=(t&&t.name||'').split(' ')[0]||'Salon';
    const f={merchant_id:p.id,merchant_key:p.key,return_url:base+'/?subscribed=1',cancel_url:base+'/?subscribed=0',notify_url:base+'/api/platform/itn',
      name_first:first.slice(0,100),email_address:co.email||'',m_payment_id:co.id,amount:co.amount.toFixed(2),item_name:`BeautyBusiness ${co.plan} plan`.slice(0,100),
      custom_str1:co.tenant_id,custom_str2:co.plan,subscription_type:'1',recurring_amount:co.amount.toFixed(2),frequency:'3',cycles:'0'};
    const pairs=ORDER.filter(k=>f[k]!==undefined&&f[k]!=='').map(k=>[k,f[k]]);
    const fields=Object.fromEntries(pairs);fields.signature=PF.sign(pairs,p.pass);
    return {action:`https://${p.host}/eng/process`,fields};
  }

  /* ---------- apply a payment event (shared by the real PayFast notification and the simulator) ---------- */
  function applyEvent({tenantId,plan,status,pfId,amount,token,checkoutId}){
    const now=Date.now();const t=tenant(tenantId);if(!t||t.id==='platform')return {ok:false,error:'unknown business'};
    const s=row(tenantId);
    if(status==='COMPLETE'){
      if(pfId){const dup=db.prepare('SELECT 1 FROM sub_events WHERE pf_id=?').get(pfId);if(dup)return {ok:true,duplicate:true}}
      let inv=null;
      const oldToken=s&&s.pf_token&&token&&s.pf_token!==token?s.pf_token:null;
      db.tx(()=>{
        db.prepare('INSERT INTO subscriptions(tenant_id,status,plan,pf_token,last_paid,paid_until,grace_ends,trial_ends,updated) VALUES(?,?,?,?,?,?,NULL,NULL,?) ON CONFLICT(tenant_id) DO UPDATE SET status=excluded.status,plan=excluded.plan,pf_token=COALESCE(excluded.pf_token,subscriptions.pf_token),last_paid=excluded.last_paid,paid_until=excluded.paid_until,grace_ends=NULL,trial_ends=NULL,updated=excluded.updated')
          .run(tenantId,'active',plan,token||null,now,now+35*DAY,now);
        setTenant(tenantId,{plan,status:'active'});ev(tenantId,'paid',amount,pfId,plan);
        inv=Inv.issue(tenantId,{plan,amount,pfId,ts:now});
        if(checkoutId)db.prepare("UPDATE sub_checkouts SET status='paid' WHERE id=?").run(checkoutId);
      });
      Audit.append(db,tenantId,{who:'PayFast',role:'system',action:'Subscription payment received',detail:`${plan} R${Number(amount).toFixed(2)}`});
      if(inv)notifyOwner(tenantId,'paid:'+inv.no,`Thank you. We received your BeautyBusiness ${plan} payment of R${Number(amount).toFixed(2)}. Your ${inv.kind==='tax_invoice'?'tax invoice':'receipt'} ${inv.no} is under Settings → Subscription.`);
      Audit.append(db,'platform',{who:'PayFast',role:'system',action:'Subscription payment received',detail:`${t.name}: ${plan} R${Number(amount).toFixed(2)}`});
      if(oldToken)cancelAtPayFast(oldToken).catch(e=>Mon.log(db,'warn','sub_cancel_failed',`Could not cancel the old subscription ${oldToken}: ${e.message}. Cancel it in the PayFast dashboard.`,tenantId));
      return {ok:true};
    }
    if(status==='CANCELLED'){
      db.prepare("UPDATE subscriptions SET status='cancelled',updated=? WHERE tenant_id=? AND status IN ('active','past_due')").run(now,tenantId);
      ev(tenantId,'cancelled',null,null,'');Audit.append(db,tenantId,{who:'PayFast',role:'system',action:'Subscription cancelled',detail:''});return {ok:true};
    }
    // FAILED or anything else: a grace period starts, the business is not cut off at once
    if(s&&s.status==='active'){
      db.prepare("UPDATE subscriptions SET status='past_due',grace_ends=?,updated=? WHERE tenant_id=?").run(now+Plans.GRACE_DAYS*DAY,now,tenantId);setTenant(tenantId,{status:'past_due'});
      ev(tenantId,'payment_failed',amount,pfId,status);Mon.log(db,'warn','sub_payment_failed',`${t.name}: subscription payment ${status}`,tenantId);
      notifyOwner(tenantId,'subfail:'+Math.floor(now/DAY),`Your BeautyBusiness subscription payment did not go through. Please update your card with PayFast within ${Plans.GRACE_DAYS} days to keep your account active.`);
    }
    return {ok:true};
  }

  async function verifyItn(raw,ip){
    const pairs=[...new URLSearchParams(raw).entries()],g=k=>(pairs.find(x=>x[0]===k)||[])[1];
    const p=pf();if(!p.configured)return {error:'billing not configured'};
    if(PF.sign(pairs,p.pass)!==g('signature'))return {error:'bad signature'};
    if(!(await PF.sourceOk(p,ip)))return {error:'bad source'};
    const token=g('token')||'',pid=g('m_payment_id')||'';
    const co=pid&&db.prepare('SELECT * FROM sub_checkouts WHERE id=?').get(pid);
    const bySub=token&&db.prepare('SELECT * FROM subscriptions WHERE pf_token=?').get(token);
    let tenantId,plan,expect;
    if(bySub){tenantId=bySub.tenant_id;plan=bySub.plan;expect=Plans.PLANS[plan]&&Plans.PLANS[plan].price}
    else if(co){if(g('custom_str1')!==co.tenant_id)return {error:'tenant mismatch'};tenantId=co.tenant_id;plan=co.plan;expect=co.amount}
    else return {error:'unknown subscription'};
    // a changed plan arrives as a NEW checkout, so a known checkout wins over the old token's plan
    if(co&&co.tenant_id===tenantId){plan=co.plan;expect=co.amount}
    if(g('payment_status')==='COMPLETE'&&Math.abs(+g('amount_gross')-expect)>0.009)return {error:'amount mismatch'};
    if(!p.skipValidate&&!(await PF.serverConfirm(p,pairs)))return {error:'server validation failed'};
    return {ok:true,tenantId,plan,status:g('payment_status'),pfId:g('pf_payment_id'),amount:+g('amount_gross')||expect,token,checkoutId:co&&co.id};
  }

  /* Cancelling a subscription at PayFast through their API. NOT tested against the live API from here;
     if it fails an alert tells the platform owner to cancel it in the PayFast dashboard. */
  async function cancelAtPayFast(token){
    const p=pf();if(!p.configured)return;
    const ts=new Date().toISOString().replace(/\.\d+Z$/,'+00:00'),h={'merchant-id':p.id,version:'v1',timestamp:ts};
    const sig=PF.sign(Object.entries({...h,passphrase:p.pass}).sort(([a],[b])=>a<b?-1:1),'');
    const url=`https://api.payfast.co.za/subscriptions/${encodeURIComponent(token)}/cancel${p.sandbox?'?testing=true':''}`;
    const r=await fetch(url,{method:'PUT',headers:{...h,signature:sig},signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw new Error('PayFast answered '+r.status);
  }

  /* Owner cancels: stops the PayFast recurring charge, access continues to the end of the month already paid. */
  async function cancel(t,user){
    const s=row(t);if(!s||!['active','past_due'].includes(s.status))throw fail(400,s&&s.status==='cancelled'?'Your subscription is already cancelled.':'There is no active paid subscription to cancel.');
    const simulated=!s.pf_token||/^simtok_/.test(s.pf_token)||pf().mode==='simulated';
    if(!simulated){try{await cancelAtPayFast(s.pf_token)}catch(e){Mon.log(db,'warn','sub_cancel_failed',`Cancel for ${t} failed: ${e.message}`,t);
      throw fail(502,'We could not reach PayFast to stop your monthly payment. Nothing has changed. Please try again shortly, or cancel it yourself in your PayFast account under Subscriptions.')}}
    const now=Date.now(),until=s.status==='past_due'?now:(s.paid_until||now);
    db.prepare("UPDATE subscriptions SET status='cancelled',paid_until=?,grace_ends=NULL,updated=? WHERE tenant_id=?").run(until,now,t);
    if(s.status==='past_due')setTenant(t,{status:'active'});
    ev(t,'cancelled',null,null,'by owner');
    Audit.append(db,t,{userId:user.id,who:user.name,role:user.role,action:'Subscription cancelled',detail:'by owner'});
    Audit.append(db,'platform',{who:user.name,role:'owner',action:'Subscription cancelled by owner',detail:tenant(t).name});
    return {ok:true,accessUntil:until};
  }

  /* ---------- the hourly billing job: trial end, missed payments, grace, suspension ---------- */
  function billing(now=Date.now()){
    const out={lapsed:0,pastDue:0,suspended:0,reminded:0};
    const subs=db.prepare("SELECT s.*,t.name FROM subscriptions s JOIN tenants t ON t.id=s.tenant_id WHERE s.status IN ('trial','active','past_due','cancelled')").all();
    for(const s of subs){
      const t=s.tenant_id;
      if(s.status==='trial'){
        const left=Math.ceil((s.trial_ends-now)/DAY);
        if(s.trial_ends<now){db.prepare("UPDATE subscriptions SET status='past_due',grace_ends=?,updated=? WHERE tenant_id=?").run(now+3*DAY,now,t);setTenant(t,{status:'past_due'});ev(t,'trial_ended',null,null,'');out.lapsed++;
          notifyOwner(t,'trialend',`Your BeautyBusiness free trial has ended. Choose a plan under Settings → Subscription within 3 days to keep your account active.`);}
        else if(left<=3){notifyOwner(t,'trial3',`Your BeautyBusiness free trial ends in ${left} day${left===1?'':'s'}. Choose a plan under Settings → Subscription to keep going.`);out.reminded++}
      }else if(s.status==='active'&&s.paid_until&&s.paid_until<now){
        db.prepare("UPDATE subscriptions SET status='past_due',grace_ends=?,updated=? WHERE tenant_id=?").run(now+Plans.GRACE_DAYS*DAY,now,t);setTenant(t,{status:'past_due'});ev(t,'payment_missed',null,null,'');out.pastDue++;
        Mon.log(db,'warn','sub_payment_missed',`${s.name}: no subscription payment received in time`,t);
        notifyOwner(t,'submiss:'+Math.floor(now/DAY),`We have not received your BeautyBusiness subscription payment. Please check your card with PayFast within ${Plans.GRACE_DAYS} days to keep your account active.`);
      }else if(s.status==='cancelled'&&s.paid_until&&s.paid_until<now){
        suspend(t,s.name,'Subscription ended after cancellation');out.suspended++;
      }else if(s.status==='past_due'&&s.grace_ends&&s.grace_ends<now){
        suspend(t,s.name,'Grace period ended without payment');out.suspended++;
      }
    }
    return out;
  }
  function suspend(t,name,why){
    db.prepare("UPDATE subscriptions SET status='suspended',updated=? WHERE tenant_id=?").run(Date.now(),t);setTenant(t,{status:'lapsed'});   // 'lapsed' = stopped for non-payment: staff and the booking page are off, the owner can still sign in to pay
    for(const u of db.prepare('SELECT id FROM users WHERE tenant_id=?').all(t))Auth.revokeAll(db,u.id);
    ev(t,'suspended',null,null,why);Audit.append(db,'platform',{who:'Billing',role:'system',action:'Business suspended',detail:`${name}: ${why}`});
    Mon.log(db,'warn','sub_suspended',`${name} was suspended: ${why}`,t);
  }
  /* an administrator reactivates a business: it gets a short window to pay */
  function reactivate(t,days=7,now=Date.now()){
    const s=row(t);
    if(s&&s.status!=='comped'){db.prepare("UPDATE subscriptions SET status='past_due',grace_ends=?,updated=? WHERE tenant_id=?").run(now+days*DAY,now,t);setTenant(t,{status:'past_due'})}
    else setTenant(t,{status:'active'});
    ev(t,'reactivated',null,null,`${days} days`);
  }

  function page(res,id,H,esc){
    const co=db.prepare('SELECT * FROM sub_checkouts WHERE id=?').get(id);
    const wrap=(b)=>`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Subscribe</title><body style="font:16px system-ui;max-width:420px;margin:12vh auto;padding:0 20px;text-align:center">${b}</body>`;
    if(!co||co.status!=='pending'||Date.now()-co.created>2*3600e3){res.writeHead(200,H);return res.end(wrap('<h1>Link not active</h1><p>This subscription link has expired or was already used. Start again from Settings → Subscription.</p>'))}
    const p=pf();
    if(p.mode==='simulated'){res.writeHead(200,H);return res.end(wrap(`<h1>Test subscription</h1><p>${esc(co.plan)} · R${co.amount.toFixed(2)} per month</p><p style="color:#a15c00">Demo mode: no real card is charged.</p><p style="font-size:13px">By subscribing you agree to the <a href="/legal/terms">Terms</a> and <a href="/legal/refunds">cancellation terms</a>.</p><button id=ok style="padding:12px 20px;font-size:16px">Simulate successful payment</button><script>document.getElementById('ok').onclick=async()=>{await fetch('/api/platform/sim',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:${JSON.stringify(co.id)}})});location.href='/?subscribed=1'}</script>`))}
    const f=fieldsFor(co,'');
    res.writeHead(200,H);res.end(wrap(`<h1>Taking you to PayFast…</h1><form id=f method=post action="${esc(f.action)}">${Object.entries(f.fields).map(([k,v])=>`<input type=hidden name="${esc(k)}" value="${esc(v)}">`).join('')}<noscript><button>Continue to PayFast</button></noscript></form><script>document.getElementById('f').submit()</script>`));
  }

  /* ---------- routes ---------- */
  function register(R,need){
    R('GET','/api/subscription',async(c)=>{if(c.user.role==='admin')throw fail(403,'Platform administrators have no subscription.');return summary(c.user.tenant_id)});
    R('POST','/api/subscription/checkout',async(c)=>{need(['owner'])(c.user);const r=checkout(c.user.tenant_id,String(c.body.plan||''),c.user,c.origin);
      Audit.append(db,c.user.tenant_id,{userId:c.user.id,who:c.user.name,role:c.user.role,action:'Subscription checkout started',detail:c.body.plan});return r});
    R('GET','/api/subscription/invoices',async(c)=>{need(['owner'])(c.user);return {invoices:Inv.list(c.user.tenant_id),billing:Inv.billing(c.user.tenant_id),seller:Inv.seller().vatNo?'tax':'receipt'}});
    R('GET','/api/subscription/invoices/:id',async(c)=>{need(['owner'])(c.user);const i=Inv.get(c.user.tenant_id,c.params.id);if(!i)throw fail(404,'Not found');return {html:Inv.html(i),no:i.no}});
    R('PUT','/api/subscription/billing',async(c)=>{need(['owner'])(c.user);const b=Inv.saveBilling(c.user.tenant_id,c.body||{});Audit.append(db,c.user.tenant_id,{userId:c.user.id,who:c.user.name,role:c.user.role,action:'Invoice details changed'});return {billing:b}});
    R('GET','/api/admin/invoices',async(c)=>{need(['admin'])(c.user);const f=+c.q.from||0,t=+c.q.to||Date.now()+864e5;
      return {invoices:db.prepare('SELECT i.no,i.ts,i.plan,i.kind,i.gross,i.vat,i.net,i.tenant_id,t.name FROM sub_invoices i JOIN tenants t ON t.id=i.tenant_id WHERE i.ts>=? AND i.ts<=? ORDER BY i.ts').all(f,t)}});
    R('POST','/api/subscription/cancel',async(c)=>{need(['owner'])(c.user);return cancel(c.user.tenant_id,c.user)});
    R('POST','/api/platform/itn',async(c)=>{
      const v=await verifyItn(c.body.__raw||'',c.ip);
      if(!v.ok){Mon.log(db,'warn','sub_itn_rejected',v.error||'rejected',null);throw fail(400,'rejected')}
      return applyEvent(v)},{pub:true});
    R('POST','/api/platform/sim',async(c)=>{          // offline test only: exists only when no platform merchant account is configured in dev/demo
      if(pf().mode!=='simulated')throw fail(404,'Not found');
      const co=db.prepare('SELECT * FROM sub_checkouts WHERE id=?').get(String(c.body.id||''));if(!co||co.status!=='pending')throw fail(404,'Not found');
      return applyEvent({tenantId:co.tenant_id,plan:co.plan,status:'COMPLETE',pfId:'sim_'+co.id,amount:co.amount,token:'simtok_'+co.tenant_id,checkoutId:co.id})},{pub:true});
    R('GET','/api/admin/subscriptions/:id/events',async(c)=>{need(['admin'])(c.user);return {events:db.prepare('SELECT ts,kind,amount,detail FROM sub_events WHERE tenant_id=? ORDER BY ts DESC LIMIT 50').all(c.params.id)}});
  }
  return {summary,allows,need,msgQuota,msgsUsed,checkUsers,checkBranches,startTrial,comp,reactivate,billing,register,page,applyEvent,verifyItn,row,platformPF:pf};
};
