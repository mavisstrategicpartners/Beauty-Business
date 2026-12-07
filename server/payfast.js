'use strict';
/* PayFast card payments (redirect checkout + ITN webhook).
   Environment:
     PAYFAST_MERCHANT_ID, PAYFAST_MERCHANT_KEY, PAYFAST_PASSPHRASE   from your PayFast account (Settings > Integration)
     PAYFAST_SANDBOX=1                                               use sandbox.payfast.co.za (default when BB_DEMO=1 or not production)
     BB_PUBLIC_URL=https://book.yoursalon.co.za                      the public https address PayFast can reach (for notify_url)
   With no merchant id set the module runs in SIMULATED mode (dev/demo only) so the whole flow can be tested offline. */
const crypto=require('node:crypto'),dns=require('node:dns').promises;
const {rid}=require('./db');
const HOSTS=['www.payfast.co.za','sandbox.payfast.co.za','w1w.payfast.co.za','w2w.payfast.co.za'];
const ORDER=['merchant_id','merchant_key','return_url','cancel_url','notify_url','notify_method','name_first','name_last','email_address','cell_number','m_payment_id','amount','item_name','item_description','custom_int1','custom_int2','custom_int3','custom_int4','custom_int5','custom_str1','custom_str2','custom_str3','custom_str4','custom_str5','email_confirmation','confirmation_address','payment_method','subscription_type','billing_date','recurring_amount','frequency','cycles'];
// PHP urlencode compatible
const enc=v=>encodeURIComponent(String(v).trim()).replace(/%20/g,'+').replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const md5=s=>crypto.createHash('md5').update(s).digest('hex');
function sign(pairs,passphrase){
  let s=pairs.filter(([k,v])=>k!=='signature'&&v!==''&&v!=null).map(([k,v])=>k+'='+enc(v)).join('&');
  if(passphrase)s+='&passphrase='+enc(passphrase);return md5(s);
}
function config(cfg){
  const id=process.env.PAYFAST_MERCHANT_ID||'',key=process.env.PAYFAST_MERCHANT_KEY||'',pass=process.env.PAYFAST_PASSPHRASE||'';
  const sandbox=process.env.PAYFAST_SANDBOX?process.env.PAYFAST_SANDBOX==='1':(cfg.dev||cfg.demo);
  const configured=!!(id&&key);
  const mode=configured?(sandbox?'sandbox':'live'):((cfg.dev||cfg.demo)?'simulated':'off');
  return {id,key,pass,sandbox,configured,mode,host:sandbox?'sandbox.payfast.co.za':'www.payfast.co.za',
    publicUrl:(cfg.publicUrl||process.env.BB_PUBLIC_URL||'').replace(/\/$/,''),skipValidate:!!cfg.payfastSkipValidate};
}
/* ---- per-business settings: the key and passphrase are encrypted at rest with a key derived from BB_SECRET ---- */
const keyOf=(secret)=>crypto.createHash('sha256').update('payfast:'+secret).digest();
function seal(secret,text){if(!text)return '';const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',keyOf(secret),iv),ct=Buffer.concat([c.update(String(text),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),ct]).toString('base64')}
function unseal(secret,b64){if(!b64)return '';try{const b=Buffer.from(b64,'base64'),d=crypto.createDecipheriv('aes-256-gcm',keyOf(secret),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8')}catch{return ''}}
const cget=(db,t,k)=>(db.prepare('SELECT value v FROM tenant_cfg WHERE tenant_id=? AND key=?').get(t,k)||{}).v||'';
const cset=(db,t,k,v)=>db.prepare('INSERT INTO tenant_cfg(tenant_id,key,value) VALUES(?,?,?) ON CONFLICT(tenant_id,key) DO UPDATE SET value=excluded.value').run(t,k,v);
/* The business's own PayFast details win; the PAYFAST_* environment variables are the single-business fallback. */
function resolve(db,secret,cfg,tenant){
  const env=config(cfg),id=tenant&&cget(db,tenant,'pf_merchant_id');
  if(!id)return {...env,source:env.configured?'environment':'none'};
  const key=unseal(secret,cget(db,tenant,'pf_merchant_key')),sandbox=cget(db,tenant,'pf_sandbox')!=='0',configured=!!(id&&key);
  return {...env,id,key,pass:unseal(secret,cget(db,tenant,'pf_passphrase')),sandbox,configured,host:sandbox?'sandbox.payfast.co.za':'www.payfast.co.za',mode:configured?(sandbox?'sandbox':'live'):env.mode,source:'business'};
}
function saveConfig(db,secret,tenant,b){
  const id=String(b.merchantId||'').trim(),key=String(b.merchantKey||'').trim(),pass=String(b.passphrase||'');
  if(!/^\d{4,12}$/.test(id))return {error:'The merchant ID is the number shown in your PayFast account (digits only).'};
  const haveKey=!!cget(db,tenant,'pf_merchant_key');if(!key&&!haveKey)return {error:'Enter your merchant key.'};
  if(key&&!/^[A-Za-z0-9]{8,20}$/.test(key))return {error:'The merchant key should be letters and numbers only.'};
  cset(db,tenant,'pf_merchant_id',id);if(key)cset(db,tenant,'pf_merchant_key',seal(secret,key));
  if(b.passphrase!==undefined&&b.passphrase!=='__keep__')cset(db,tenant,'pf_passphrase',seal(secret,pass));
  cset(db,tenant,'pf_sandbox',b.mode==='live'?'0':'1');return {ok:true};
}
const clearConfig=(db,tenant)=>db.prepare("DELETE FROM tenant_cfg WHERE tenant_id=? AND key LIKE 'pf_%'").run(tenant);
function publicConfig(pf,db,tenant,origin){return {configured:pf.configured,mode:pf.mode,source:pf.source,merchantId:pf.configured?pf.id:'',hasPassphrase:!!pf.pass,sandbox:pf.sandbox,notifyUrl:(pf.publicUrl||origin||'')+'/api/payfast/itn',httpsOk:/^https:/.test(pf.publicUrl||origin||'')}}
function checkout(pf,{payment,returnUrl,cancelUrl,name,email,phone,itemName}){
  const first=String(name||'').split(' ')[0]||'',last=String(name||'').split(' ').slice(1).join(' ');
  const f={merchant_id:pf.id,merchant_key:pf.key,return_url:returnUrl,cancel_url:cancelUrl,notify_url:pf.publicUrl?pf.publicUrl+'/api/payfast/itn':'',name_first:first,name_last:last,email_address:email||'',cell_number:String(phone||'').replace(/\D/g,'').replace(/^27/,'0').slice(0,10),m_payment_id:payment.id,amount:Number(payment.amount).toFixed(2),item_name:String(itemName||'Payment').slice(0,100),item_description:'',custom_str1:payment.tenant_id};
  const pairs=ORDER.filter(k=>f[k]!==undefined&&f[k]!=='').map(k=>[k,f[k]]);
  const fields=Object.fromEntries(pairs);fields.signature=sign(pairs,pf.pass);
  return {action:`https://${pf.host}/eng/process`,fields};
}
async function sourceOk(pf,ip){
  if(pf.sandbox)return true;                       // sandbox ITNs come from varying hosts
  const clean=String(ip||'').replace(/^::ffff:/,'');const ok=new Set();
  for(const h of HOSTS){try{for(const a of await dns.resolve4(h))ok.add(a)}catch{}}
  return ok.has(clean);
}
async function serverConfirm(pf,pairs){
  const body=pairs.filter(([k])=>k!=='signature').map(([k,v])=>k+'='+enc(v)).join('&');
  try{const r=await fetch(`https://${pf.host}/eng/query/validate`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(8000)});return (await r.text()).trim()==='VALID'}catch{return false}
}
/* Returns {ok,payment,status,error}. `raw` is the url-encoded body exactly as received. */
async function verifyItn(pfFor,db,raw,ip){
  const pairs=[...new URLSearchParams(raw).entries()];const g=k=>(pairs.find(x=>x[0]===k)||[])[1];
  const pid=g('m_payment_id'),p=pid&&db.prepare('SELECT * FROM payments WHERE id=?').get(pid);
  if(!p)return {error:'unknown payment'};
  const pf=pfFor(p.tenant_id);
  if(sign(pairs,pf.pass)!==g('signature'))return {error:'bad signature',payment:p};
  if(!(await sourceOk(pf,ip)))return {error:'bad source',payment:p};
  if(Math.abs(+g('amount_gross')-p.amount)>0.009)return {error:'amount mismatch',payment:p};
  if(!pf.skipValidate&&!(await serverConfirm(pf,pairs)))return {error:'server validation failed',payment:p};
  return {ok:true,payment:p,status:g('payment_status'),pfId:g('pf_payment_id')};
}
function create(db,{tenant,kind,target,amount,desc}){
  const id=rid('pm_'),now=Date.now();
  db.prepare('INSERT INTO payments(id,tenant_id,kind,target,amount,descr,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?)').run(id,tenant,kind,target||'',Math.round(amount*100)/100,desc||'','pending',now,now);
  return db.prepare('SELECT * FROM payments WHERE id=?').get(id);
}
function setStatus(db,id,status,pfId){
  // only pending -> paid/failed/cancelled; a second notification is ignored (idempotent)
  const r=db.prepare("UPDATE payments SET status=?,pf_id=COALESCE(?,pf_id),updated=? WHERE id=? AND status='pending'").run(status,pfId||null,Date.now(),id);
  return r.changes>0;
}
module.exports={sourceOk,serverConfirm,config,resolve,saveConfig,clearConfig,publicConfig,seal,unseal,checkout,verifyItn,create,setStatus,sign,enc};
