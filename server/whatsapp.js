'use strict';
/* Each business may connect its OWN WhatsApp Business number (Meta WhatsApp Cloud API), the way MioSalon does.
   Stored per business in tenant_cfg (access token and app secret are sealed with BB_SECRET). When switched on, that business's
   WhatsApp messages leave from its own number with its own approved template, and Meta bills the business directly.
   Without it the business uses the platform's shared number (the way Fresha does). */
const crypto=require('node:crypto');
const PF=require('./payfast');
const cget=(db,t,k)=>(db.prepare('SELECT value v FROM tenant_cfg WHERE tenant_id=? AND key=?').get(t,k)||{}).v||'';
const cset=(db,t,k,v)=>db.prepare('INSERT INTO tenant_cfg(tenant_id,key,value) VALUES(?,?,?) ON CONFLICT(tenant_id,key) DO UPDATE SET value=excluded.value').run(t,k,String(v));
const ver=()=>process.env.WHATSAPP_API_VERSION||'v21.0';
const TEMPLATE_TEXT='Message from {{1}}: {{2}}  Reply STOP to stop.';
module.exports=function({db,cfg,Mon}){
  const sealed=(t,k)=>PF.unseal(cfg.secret,cget(db,t,k));
  /* credentials the sender uses, or null when the business is on the shared number */
  function creds(t){
    if(cget(db,t,'wa_mode')!=='own')return null;
    // a business that chose its own number is NEVER moved onto another number behind its back: if the connection is broken, sends fail visibly
    if(cget(db,t,'wa_status')!=='connected')return {broken:true,reason:cget(db,t,'wa_err')||'not connected'};
    const token=sealed(t,'wa_token'),phoneId=cget(db,t,'wa_phone_id');if(!token||!phoneId)return {broken:true,reason:'details missing'};
    return {token,phoneId,template:cget(db,t,'wa_template')||'bb_message',lang:cget(db,t,'wa_lang')||'en'};
  }
  const verifyToken=(t)=>{let v=cget(db,t,'wa_verify');if(!v){v=crypto.randomBytes(18).toString('base64url');cset(db,t,'wa_verify',v)}return v};
  /* a send was refused because the token is no longer valid */
  function fail(t,msg){if(cget(db,t,'wa_status')==='failed')return;cset(db,t,'wa_status','failed');cset(db,t,'wa_err',String(msg||'token rejected').slice(0,200));
    if(Mon)Mon.log(db,'warn','wa_connection_broken',`WhatsApp connection rejected by Meta: ${String(msg||'').slice(0,120)}`,t)}
  const platformReady=()=>!!(process.env.WHATSAPP_TOKEN&&process.env.WHATSAPP_PHONE_ID);
  function publicConfig(t,origin){
    const slug=(db.prepare('SELECT slug FROM tenants WHERE id=?').get(t)||{}).slug||'';const base=cfg.publicUrl||origin||'';
    return {mode:cget(db,t,'wa_mode')==='own'?'own':'platform',status:cget(db,t,'wa_status')||'untested',phoneId:cget(db,t,'wa_phone_id'),hasToken:!!cget(db,t,'wa_token'),hasSecret:!!cget(db,t,'wa_secret'),
      template:cget(db,t,'wa_template')||'bb_message',lang:cget(db,t,'wa_lang')||'en',display:cget(db,t,'wa_display'),verifiedName:cget(db,t,'wa_vname'),nameStatus:cget(db,t,'wa_nstatus'),quality:cget(db,t,'wa_quality'),checkedAt:+cget(db,t,'wa_checked')||0,lastError:cget(db,t,'wa_err'),
      webhookUrl:slug&&base?`${base}/api/webhooks/whatsapp/${slug}`:'',verifyToken:verifyToken(t),templateText:TEMPLATE_TEXT,platformReady:platformReady()};
  }
  function save(t,b){
    const clean=(v,n)=>String(v||'').replace(/[\u0000-\u001f\s]/g,'').slice(0,n);
    const phoneId=clean(b.phoneId,24),template=clean(b.template||'bb_message',100),lang=clean(b.lang||'en',8);
    if(!/^\d{5,24}$/.test(phoneId))return {error:'The Phone number ID is the long number from Meta (digits only), not your phone number.'};
    if(!/^[a-z0-9_]{1,100}$/.test(template))return {error:'The template name uses lower-case letters, digits and underscores only.'};
    if(!/^[a-z]{2}(_[A-Z]{2})?$/.test(lang))return {error:'Language code looks like en or en_GB.'};
    const token=clean(b.token,600),secret=clean(b.appSecret,80);
    if(token&&token!=='__keep__'){if(token.length<30)return {error:'That access token looks too short.'};cset(db,t,'wa_token',PF.seal(cfg.secret,token))}
    else if(!cget(db,t,'wa_token'))return {error:'Paste your access token.'};
    if(secret&&secret!=='__keep__'){if(!/^[0-9a-f]{20,64}$/i.test(secret))return {error:'The App secret is a 32-character code from your Meta app settings.'};cset(db,t,'wa_secret',PF.seal(cfg.secret,secret))}
    cset(db,t,'wa_phone_id',phoneId);cset(db,t,'wa_template',template);cset(db,t,'wa_lang',lang);
    cset(db,t,'wa_status','untested');cset(db,t,'wa_mode','platform');cset(db,t,'wa_err','');   // changed details must pass the test again before they are used
    return {ok:true};
  }
  async function test(t){
    const token=sealed(t,'wa_token'),phoneId=cget(db,t,'wa_phone_id');if(!token||!phoneId)return {ok:false,error:'Save your details first.'};
    let r,j={};try{r=await fetch(`https://graph.facebook.com/${ver()}/${phoneId}?fields=display_phone_number,verified_name,name_status,quality_rating`,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});try{j=await r.json()}catch{}}
    catch(e){cset(db,t,'wa_err','Could not reach Meta: '+e.message);return {ok:false,error:'Could not reach Meta. Try again in a minute.'}}
    if(!r.ok){const m=String((j.error&&j.error.message)||('HTTP '+r.status)).slice(0,200);cset(db,t,'wa_status','failed');cset(db,t,'wa_err',m);return {ok:false,error:'Meta did not accept these details: '+m}}
    cset(db,t,'wa_status','connected');cset(db,t,'wa_err','');cset(db,t,'wa_display',j.display_phone_number||'');cset(db,t,'wa_vname',j.verified_name||'');cset(db,t,'wa_nstatus',j.name_status||'');cset(db,t,'wa_quality',j.quality_rating||'');cset(db,t,'wa_checked',Date.now());
    return {ok:true,display:j.display_phone_number||'',verifiedName:j.verified_name||''};
  }
  function setMode(t,mode){
    if(mode==='own'){if(cget(db,t,'wa_status')!=='connected')return {error:'Test the connection first. It must succeed before your own number is used.'}}
    else if(mode==='platform'){if(!platformReady())return {error:'The shared BeautyBusiness number is not connected yet.'}}else return {error:'Unknown choice.'};
    cset(db,t,'wa_mode',mode);return {ok:true};
  }
  const clear=(t)=>db.prepare("DELETE FROM tenant_cfg WHERE tenant_id=? AND key LIKE 'wa_%'").run(t);
  /* Meta's webhook for ONE business: the secret that signs it belongs to that business's Meta app */
  const webhookSecret=(t)=>sealed(t,'wa_secret');
  const tenantBySlug=(slug)=>db.prepare('SELECT id,slug FROM tenants WHERE slug=?').get(String(slug||''));
  return {fail,status:(t)=>({mode:cget(db,t,'wa_mode')==='own'?'own':'platform',status:cget(db,t,'wa_status')||'untested'}),creds,publicConfig,save,test,setMode,clear,verifyToken,webhookSecret,tenantBySlug,platformReady,TEMPLATE_TEXT};
};
