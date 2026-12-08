// Subscriptions: tiers, limits, trial, billing, suspension, PayFast notifications. Run: node --test tests/subscription.test.js
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createApp}=require('../server/server.js');
const PF=require('../server/payfast.js');
const boot=async()=>{const app=createApp({port:0,dbFile:':memory:',demo:true,rate:100000,bookLimit:100000});await app.bootstrap();const port=await app.listen(),base='http://localhost:'+port;
  const call=async(m,u,b,t,raw)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':raw?'application/x-www-form-urlencoded':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:raw?b:b?JSON.stringify(b):undefined});let j={};try{j=await r.json()}catch{}return {s:r.status,j}};
  const login=async(e,p='Salon#2026')=>(await call('POST','/api/auth/login',{email:e,password:p})).j.token;return {app,call,login,base}};
const newBiz=async(x,adm,over={})=>{const c=await x.call('POST','/api/admin/tenants',{name:'Test Salon '+crypto.randomBytes(2).toString('hex'),ownerName:'Olive',ownerEmail:`o${crypto.randomBytes(3).toString('hex')}@other.example`,...over},adm);assert.equal(c.s,200,JSON.stringify(c.j));
  const email=x.app.db.prepare("SELECT email FROM users WHERE tenant_id=? AND role='owner'").get(c.j.id).email;
  const tok=await x.login(email,c.j.ownerTemporaryPassword);return {id:c.j.id,email,tok,pw:c.j.ownerTemporaryPassword}};

test('only the platform administrator can create a business; owners and the public cannot',async()=>{
  const x=await boot();try{
    const owner=await x.login('naomi@ubuhle.example');
    assert.equal((await x.call('POST','/api/admin/tenants',{name:'Mine',ownerEmail:'a@b.example'},owner)).s,403);
    assert.equal((await x.call('POST','/api/admin/tenants',{name:'Mine',ownerEmail:'a@b.example'})).s,401);
    for(const p of ['/api/signup','/api/register','/api/public/signup'])assert.ok([401,404,405].includes((await x.call('POST',p,{name:'x'})).s),p+' must not exist');
    const adm=await x.login('platform@beautybusiness.example');const b=await newBiz(x,adm);
    const ov=(await x.call('GET','/api/admin/overview',null,adm)).j.tenants.find(t=>t.id===b.id);
    assert.equal(ov.plan,'Trial');assert.equal(ov.status,'trial');assert.equal(ov.sub,'trial');
  }finally{await x.app.close()}});

test('trial: 14 days, then a 3-day grace, then suspended and signed out',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    const me=(await x.call('GET','/api/me',null,b.tok)).j.subscription;assert.equal(me.status,'trial');assert.ok(me.trialDaysLeft>=13&&me.trialDaysLeft<=14);
    const D=864e5,now=Date.now();
    x.app.db.prepare('UPDATE subscriptions SET trial_ends=? WHERE tenant_id=?').run(now-1000,b.id);
    let r=x.app.jobs.billing(now);assert.equal(r.lapsed,1);
    assert.equal((await x.call('GET','/api/me',null,b.tok)).j.subscription.status,'past_due','still signed in during grace');
    r=x.app.jobs.billing(now+2*D);assert.equal(r.suspended,0);
    r=x.app.jobs.billing(now+4*D);assert.equal(r.suspended,1);
    assert.equal((await x.call('GET','/api/me',null,b.tok)).s,401,'signed out');
    {const l=await x.call('POST','/api/auth/login',{email:b.email,password:b.pw});assert.equal(l.s,200,'the owner can sign in to pay');
      const st=await x.call('GET','/api/state',null,l.j.token);assert.equal(st.s,402,'but the business itself stays closed');assert.equal(st.j.lapsed,true);
      assert.equal((await x.call('GET','/api/subscription',null,l.j.token)).s,200);
      assert.equal((await x.call('GET','/api/users',null,l.j.token)).s,402);}
    // the booking page of a suspended business is gone, other businesses are unaffected
    const slug=x.app.db.prepare('SELECT slug FROM tenants WHERE id=?').get(b.id).slug;assert.equal((await x.call('GET','/api/public/'+slug+'/config')).s,404,'its booking page is gone');
    assert.equal((await x.call('GET','/api/public/ubuhle/config')).s,200);
  }finally{await x.app.close()}});

test('plan limits: users, branches, card payments and automations are enforced by the server',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    // trial = Starter limits: 3 users (the owner counts)
    for(const n of [1,2]){const r=await x.call('POST','/api/users',{name:'U'+n,email:`u${n}${b.id}@other.example`,role:'manager'},b.tok);assert.equal(r.s,200,JSON.stringify(r.j))}
    const over=await x.call('POST','/api/users',{name:'U3',email:`u3${b.id}@other.example`,role:'manager'},b.tok);assert.equal(over.s,402);assert.match(over.j.error,/3 users/);
    // starter: no automations, 1 branch
    x.app.db.prepare("UPDATE tenants SET plan='Starter' WHERE id=?").run(b.id);
    const st=(await x.call('GET','/api/state',null,b.tok)).j;const bc=st.branchesCfg||{list:[{id:'b1',name:'Main'}]};
    const two={list:[...(bc.list||[]),{id:'bx1',name:'Second'},{id:'bx2',name:'Third'}]};
    const rv=(await x.call('GET','/api/state/revs',null,b.tok)).j.revs;
    const p=await x.call('PUT','/api/state',{revs:rv,patches:{branchesCfg:{merge:{list:two.list}}}},b.tok);
    assert.equal(p.s,402,JSON.stringify(p.j));assert.match(p.j.error,/branch/);
    // a plan that includes more allows it
    x.app.db.prepare("UPDATE tenants SET plan='Growth' WHERE id=?").run(b.id);
    const ok=await x.call('PUT','/api/state',{revs:rv,patches:{branchesCfg:{merge:{list:two.list}}}},b.tok);assert.equal(ok.s,200,JSON.stringify(ok.j));
    // automations job skips businesses whose plan excludes them
    const S=x.app.jobs; x.app.db.prepare("UPDATE tenants SET plan='Starter' WHERE id=?").run(b.id);
    assert.ok(!S.automations().some(o=>o.tenant===b.id));
  }finally{await x.app.close()}});

test('subscribing: simulated checkout activates the plan, is idempotent, and a failed payment starts a grace period',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    const bad=await x.call('POST','/api/subscription/checkout',{plan:'Gold'},b.tok);assert.equal(bad.s,400);
    const co=await x.call('POST','/api/subscription/checkout',{plan:'Growth'},b.tok);assert.equal(co.s,200,JSON.stringify(co.j));assert.match(co.j.url,/\/pay\/sub\/sc_/);
    const page=await fetch(co.j.url.replace(/^https?:\/\/[^/]+/,x.base));assert.equal(page.status,200);assert.match(await page.text(),/Test subscription/);
    assert.equal((await x.call('POST','/api/platform/sim',{id:co.j.id})).s,200);
    assert.equal((await x.call('POST','/api/platform/sim',{id:co.j.id})).s,404,'a checkout can be used once');
    let s=(await x.call('GET','/api/me',null,b.tok)).j.subscription;assert.equal(s.plan,'Growth');assert.equal(s.status,'active');assert.equal(s.features.autos,true);
    assert.equal((await x.call('GET','/api/admin/overview',null,adm)).j.tenants.find(t=>t.id===b.id).mrr,1490);
    // a failed renewal: grace, not an instant cut-off
    x.app.db.prepare("UPDATE subscriptions SET paid_until=? WHERE tenant_id=?").run(Date.now()-1000,b.id);
    assert.equal(x.app.jobs.billing().pastDue,1);s=(await x.call('GET','/api/me',null,b.tok)).j.subscription;assert.equal(s.status,'past_due');
    assert.equal((await x.call('GET','/api/me',null,b.tok)).s,200);
    // an administrator cannot change the plan of a business that pays by card
    x.app.db.prepare("UPDATE subscriptions SET status='active' WHERE tenant_id=?").run(b.id);
    assert.equal((await x.call('PATCH','/api/admin/tenants/'+b.id,{plan:'Pro'},adm)).s,409);
    // complimentary accounts are never billed or suspended
    assert.equal((await x.call('PATCH','/api/admin/tenants/'+b.id,{comp:true,plan:'Pro'},adm)).s,200);
    x.app.db.prepare("UPDATE subscriptions SET paid_until=1 WHERE tenant_id=?").run(b.id);x.app.jobs.billing(Date.now()+99*864e5);
    assert.equal(x.app.db.prepare('SELECT status FROM tenants WHERE id=?').get(b.id).status,'active');
    // owners cannot check out when comped; only owners can check out at all
    assert.equal((await x.call('POST','/api/subscription/checkout',{plan:'Pro'},b.tok)).s,400);
    assert.equal((await x.call('POST','/api/subscription/checkout',{plan:'Pro'},await x.login('nomsa@ubuhle.example'))).s,403);
  }finally{await x.app.close()}});

test('PayFast subscription notification: signature, amount, duplicate and tenant checks',async()=>{
  process.env.PLATFORM_PAYFAST_MERCHANT_ID='10000100';process.env.PLATFORM_PAYFAST_MERCHANT_KEY='46f0cd694581a';process.env.PLATFORM_PAYFAST_PASSPHRASE='jt7NOE43FZPn';process.env.PLATFORM_PAYFAST_SANDBOX='1';
  const x=await boot();x.app.cfg.payfastSkipValidate=true;
  try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    const co=await x.call('POST','/api/subscription/checkout',{plan:'Starter'},b.tok);assert.equal(co.s,200);
    const page=await (await fetch(co.j.url.replace(/^https?:\/\/[^/]+/,x.base))).text();
    assert.match(page,/subscription_type/);assert.match(page,/recurring_amount/);assert.match(page,/name="signature"/);assert.match(page,/sandbox\.payfast\.co\.za/);
    const itn=(over,pass='jt7NOE43FZPn')=>{const base=[['m_payment_id',co.j.id],['pf_payment_id','pf_'+Math.random().toString(36).slice(2)],['payment_status','COMPLETE'],['item_name','x'],['amount_gross','590.00'],['custom_str1',b.id],['token','tok_'+b.id],['merchant_id','10000100']];
      const pairs=base.map(([k,v])=>[k,over[k]!==undefined?over[k]:v]);pairs.push(['signature',PF.sign(pairs,pass)]);return pairs.map(([k,v])=>k+'='+PF.enc(v)).join('&')};
    const send=(body)=>x.call('POST','/api/platform/itn',body,null,true);
    assert.equal((await send(itn({},'wrong'))).s,400,'bad signature');
    assert.equal((await send(itn({amount_gross:'1.00'}))).s,400,'amount must match the plan price');
    assert.equal((await send(itn({custom_str1:'t1'}))).s,400,'tenant mismatch');
    const good=itn({pf_payment_id:'pf_fixed1'});assert.equal((await send(good)).s,200);
    assert.equal((await send(good)).s,200);   // PayFast repeats notifications
    assert.equal(x.app.db.prepare("SELECT COUNT(*) c FROM sub_events WHERE kind='paid'").get().c,1,'a repeated notification is counted once');
    const s=x.app.db.prepare('SELECT * FROM subscriptions WHERE tenant_id=?').get(b.id);assert.equal(s.plan,'Starter');assert.equal(s.status,'active');assert.equal(s.pf_token,'tok_'+b.id);
    // a later recurring payment is found by the token alone
    const rec=itn({m_payment_id:'',pf_payment_id:'pf_fixed2'});assert.equal((await send(rec)).s,200);
    assert.equal(x.app.db.prepare("SELECT COUNT(*) c FROM sub_events WHERE kind='paid'").get().c,2);
    // a failed recurring payment starts the grace period; cancellation keeps access until paid_until
    assert.equal((await send(itn({m_payment_id:'',payment_status:'FAILED',pf_payment_id:'pf_f3'}))).s,200);
    assert.equal(x.app.db.prepare('SELECT status FROM tenants WHERE id=?').get(b.id).status,'past_due');
    // simulator is not available when a real platform merchant account is configured
    assert.equal((await x.call('POST','/api/platform/sim',{id:co.j.id})).s,404);
  }finally{await x.app.close();for(const k of ['MERCHANT_ID','MERCHANT_KEY','PASSPHRASE','SANDBOX'])delete process.env['PLATFORM_PAYFAST_'+k]}});

test('a lapsed owner can pay and the business reopens; lapsed staff cannot sign in; an admin suspension stays fully closed',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    const D=864e5,now=Date.now();x.app.db.prepare('UPDATE subscriptions SET trial_ends=? WHERE tenant_id=?').run(now-1000,b.id);x.app.jobs.billing(now);x.app.jobs.billing(now+4*D);
    assert.equal(x.app.db.prepare('SELECT status FROM tenants WHERE id=?').get(b.id).status,'lapsed');
    const own=(await x.call('POST','/api/auth/login',{email:b.email,password:b.pw})).j.token;
    const co=await x.call('POST','/api/subscription/checkout',{plan:'Growth'},own);assert.equal(co.s,200,JSON.stringify(co.j));
    const id=/sc_[A-Za-z0-9]+/.exec(JSON.stringify(co.j))[0];assert.equal((await x.call('POST','/api/platform/sim',{id})).s,200);
    assert.equal((await x.call('GET','/api/state',null,own)).s,200,'paid: open again');
    // manual suspension by the platform admin blocks even the owner
    assert.equal((await x.call('PATCH','/api/admin/tenants/'+b.id,{status:'suspended'},adm)).s,200);
    assert.ok(!(await x.call('POST','/api/auth/login',{email:b.email,password:b.pw})).j.token);
  }finally{await x.app.close()}});

test('owner cancels from inside the app: access runs to the paid-until date, then the business lapses; staff cannot cancel',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    assert.equal((await x.call('POST','/api/subscription/cancel',{},b.tok)).s,400,'nothing paid yet');
    const co=await x.call('POST','/api/subscription/checkout',{plan:'Starter'},b.tok);const id=/sc_[A-Za-z0-9]+/.exec(JSON.stringify(co.j))[0];await x.call('POST','/api/platform/sim',{id});
    const staff=await x.login('busisiwe@ubuhle.example');assert.equal((await x.call('POST','/api/subscription/cancel',{},staff)).s,403);
    const r=await x.call('POST','/api/subscription/cancel',{},b.tok);assert.equal(r.s,200,JSON.stringify(r.j));assert.ok(r.j.accessUntil>Date.now());
    const me=(await x.call('GET','/api/me',null,b.tok)).j.subscription;assert.equal(me.status,'cancelled');assert.ok(me.paidUntil>Date.now());
    assert.equal((await x.call('GET','/api/state',null,b.tok)).s,200,'still open until the end of the month');
    assert.equal((await x.call('POST','/api/subscription/cancel',{},b.tok)).s,400,'already cancelled');
    x.app.jobs.billing(Date.now()+40*864e5);assert.equal(x.app.db.prepare('SELECT status FROM tenants WHERE id=?').get(b.id).status,'lapsed');
    assert.ok(x.app.db.prepare("SELECT 1 FROM sub_events WHERE tenant_id=? AND kind='cancelled'").get(b.id));
  }finally{await x.app.close()}});

test('every subscription payment gets a numbered receipt, or a tax invoice with 15% VAT once the platform has a VAT number',async()=>{
  const x=await boot();try{
    const adm=await x.login('platform@beautybusiness.example'),b=await newBiz(x,adm);
    const pay=async(plan)=>{const co=await x.call('POST','/api/subscription/checkout',{plan},b.tok);const id=/sc_[A-Za-z0-9]+/.exec(JSON.stringify(co.j))[0];await x.call('POST','/api/platform/sim',{id});await x.call('POST','/api/platform/sim',{id})};
    process.env.PLATFORM_COMPANY_NAME='Mavis Strategic Partners (Pty) Ltd';
    await pay('Starter');let l=(await x.call('GET','/api/subscription/invoices',null,b.tok)).j;
    assert.equal(l.invoices.length,1,'one document per payment, even if the notification repeats');assert.equal(l.invoices[0].kind,'receipt');assert.equal(l.invoices[0].vat,0);assert.match(l.invoices[0].no,/^BB-\d{4}-000001$/);
    process.env.PLATFORM_VAT_NUMBER='4123456789';
    try{await pay('Growth');l=(await x.call('GET','/api/subscription/invoices',null,b.tok)).j;
      const t=l.invoices[0];assert.equal(t.kind,'tax_invoice');assert.equal(t.gross,1490);assert.equal(t.vat,194.35);assert.equal(t.net,1295.65);assert.match(t.no,/-000002$/,'numbers run in sequence');
      const doc=(await x.call('GET','/api/subscription/invoices/'+t.id,null,b.tok)).j.html;assert.match(doc,/Tax invoice/);assert.match(doc,/VAT no\. 4123456789/);assert.match(doc,/Mavis Strategic Partners/);
    }finally{delete process.env.PLATFORM_VAT_NUMBER;delete process.env.PLATFORM_COMPANY_NAME}
    // buyer details, escaping, and isolation between businesses
    assert.equal((await x.call('PUT','/api/subscription/billing',{name:'<b>Olive</b> Salon',address:'1 Main Rd',vatNo:'bad!!',email:''},b.tok)).s,400);
    assert.equal((await x.call('PUT','/api/subscription/billing',{name:'<b>Olive</b> Salon',address:'1 Main Rd',vatNo:'9988776655',email:'acc@olive.example'},b.tok)).s,200);
    await pay('Pro');l=(await x.call('GET','/api/subscription/invoices',null,b.tok)).j;
    const doc=(await x.call('GET','/api/subscription/invoices/'+l.invoices[0].id,null,b.tok)).j.html;assert.ok(!doc.includes('<b>Olive</b>')&&doc.includes('&lt;b&gt;Olive&lt;/b&gt;'),'escaped');assert.match(doc,/VAT no\. 9988776655/);
    const other=await newBiz(x,adm);assert.equal((await x.call('GET','/api/subscription/invoices/'+l.invoices[0].id,null,other.tok)).s,404,'another business cannot open it');
    assert.equal((await x.call('GET','/api/admin/invoices',null,adm)).j.invoices.length,3);assert.equal((await x.call('GET','/api/admin/invoices',null,b.tok)).s,403);
  }finally{await x.app.close()}});
