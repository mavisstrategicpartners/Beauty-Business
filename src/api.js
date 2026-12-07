/* ============ API mode: real backend ============
   When this page is served by server/server.js, /api/health answers and the app switches from the in-browser demo
   to the real backend: server-side sign-in, role and branch permissions, records stored in SQLite, audit log,
   multi-user sync with conflict checks. Opened from a file or from the claude.ai preview there is no backend,
   so the page stays in demo mode and nothing below runs. */
const SYNC_KEYS_ARR=['appts','invoices','journals','expenses','payables','pos','stockLog','leaves','attendance','msgs','tasks','notes','complaints','waitlist','approvals','campaigns','statements','integrations','services','suppliers','stock','staff','clients','autos','pkgs','members','pkgDefs','memDefs'];
const SYNC_KEYS_OBJ=['settings','branchesCfg','perms','payruns','drafts'];
Object.assign(API,{token:null,snap:{},revs:{},timer:null,poll:null,inflight:false,pending:false,stale:false,events:[]});
const tokStore=(v)=>{try{if(v===undefined)return sessionStorage.getItem('bb.tok');if(v===null)sessionStorage.removeItem('bb.tok');else sessionStorage.setItem('bb.tok',v)}catch(e){}return null};
async function apiFetch(method,url,body){
  try{
    const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(API.token?{Authorization:'Bearer '+API.token}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
    let data={};try{data=await r.json()}catch(e){}
    return {ok:r.ok,status:r.status,data};
  }catch(e){return {ok:false,status:0,data:{error:'Can\'t reach the server. Check your connection.'}}}
}
async function apiDetect(){
  try{if(!/^https?:$/.test(location.protocol))return false;const r=await fetch('/api/health',{cache:'no-store'});if(!r.ok)return false;const j=await r.json();return j&&j.mode==='api'}catch(e){return false}
}
/* synchronous id allocation so invoice numbers / journal ids are unique and gap-free across every signed-in device */
function apiSeq(k){
  const x=new XMLHttpRequest();x.open('POST','/api/seq',false);x.setRequestHeader('Content-Type','application/json');x.setRequestHeader('Authorization','Bearer '+API.token);
  x.send(JSON.stringify({key:k}));if(x.status!==200)throw new Error('Could not reserve a number from the server. Check your connection and try again.');
  return JSON.parse(x.responseText).n;
}
function takeSnapshot(keys){
  for(const k of keys||[...SYNC_KEYS_ARR,...SYNC_KEYS_OBJ]){
    if(SYNC_KEYS_ARR.includes(k)){const m=new Map();for(const it of S[k]||[])m.set(it.id,JSON.stringify(it));API.snap[k]=m}
    else{const o={};for(const kk in S[k]||{})o[kk]=JSON.stringify(S[k][kk]);API.snap[k]=o}
  }
}
function adminSkeleton(){
  S={settings:{salon:'BeautyBusiness Platform',vatOn:true,vatRate:.15},perms:{...JSON.parse(JSON.stringify(DEFAULT_PERMS)),admin:['platform']},seq:{},drafts:{},audit:[],tenants:[],branchesCfg:{},
     ...Object.fromEntries(SYNC_KEYS_ARR.map(k=>[k,[]])),payruns:{}};loadBranches();
}
async function apiLoadState(){
  const r=await apiFetch('GET','/api/state');
  if(!r.ok)return r;
  S=r.data.state;loadBranches();API.revs=r.data.revs;takeSnapshot();return r;
}
function stateDiff(){
  const patches={};
  for(const k of SYNC_KEYS_ARR){
    const arr=S[k]||[],snap=API.snap[k]||new Map(),ups=[],seen=new Set();
    for(const it of arr){if(!it.id)it.id='x'+Math.random().toString(36).slice(2,10);seen.add(it.id);const j=JSON.stringify(it);if(snap.get(it.id)!==j)ups.push([it,j])}
    const del=[...snap.keys()].filter(id=>!seen.has(id));
    if(ups.length||del.length){const first=ups.length?arr.indexOf(ups[0][0]):-1;patches[k]={up:ups.map(u=>u[0]),del,front:first===0&&arr.length>1&&!snap.has(ups[0][0].id),_j:ups.map(u=>[u[0].id,u[1]])}}
  }
  for(const k of SYNC_KEYS_OBJ){
    const o=S[k]||{},snap=API.snap[k]||{},merge={},mj={};
    for(const kk in o){const j=JSON.stringify(o[kk]);if(snap[kk]!==j){merge[kk]=o[kk];mj[kk]=j}}
    const del=Object.keys(snap).filter(kk=>!(kk in o));
    if(Object.keys(merge).length||del.length)patches[k]={merge,del,_mj:mj};
  }
  return patches;
}
function markSynced(patches){
  for(const [k,p] of Object.entries(patches)){
    if(SYNC_KEYS_ARR.includes(k)){const m=API.snap[k]||(API.snap[k]=new Map());for(const [id,j] of p._j)m.set(id,j);for(const id of p.del)m.delete(id)}
    else{const o=API.snap[k]||(API.snap[k]={});Object.assign(o,p._mj);for(const kk of p.del)delete o[kk]}
  }
}
function setSyncState(s,msg){API.status=s;const el=document.getElementById('syncstate');if(el){el.dataset.s=s;el.textContent=s==='saving'?'Saving…':s==='error'?(msg||'Not saved'):'Saved'}}
function apiTouch(){if(!API.on||!API.token||ui.role==='admin')return;clearTimeout(API.timer);API.timer=setTimeout(apiSync,500)}
async function apiSync(){
  if(!API.on||!API.token||ui.role==='admin')return;
  if(API.inflight){API.pending=true;return}
  const patches=stateDiff(),events=API.events.splice(0);
  if(!Object.keys(patches).length&&!events.length){setSyncState('saved');return}
  API.inflight=true;setSyncState('saving');
  const body={patches:Object.fromEntries(Object.entries(patches).map(([k,p])=>{const {_j,_mj,...rest}=p;return [k,rest]})),events};
  const r=await apiFetch('PUT','/api/state',body);
  API.inflight=false;
  if(r.ok){markSynced(patches);let stale=false;for(const [k,rev] of Object.entries(r.data.revs||{})){if(API.revs[k]!==undefined&&rev!==API.revs[k]+1)stale=true;API.revs[k]=rev}if(stale)API.stale=true;setSyncState('saved')}
  else if(r.status===401){apiExpired()}
  else{
    // refused (permission, booking clash, books wouldn't balance…) or network error: show why, then fall back to the server's copy
    const msg=r.data&&r.data.error||'Your change could not be saved.';
    if(r.status===0){API.events.unshift(...events);setSyncState('error','Offline – will retry');API.timer=setTimeout(apiSync,5000);return}
    setSyncState('error','Change refused');toast(msg+' Your screen has been refreshed from the server.','bad');
    await apiRefresh(true);
  }
  if(API.pending){API.pending=false;apiTouch()}
}
async function apiRefresh(force){
  const r=await apiFetch('GET','/api/state');if(!r.ok){if(r.status===401)apiExpired();return}
  const keep={seq:S.seq};
  S=r.data.state;loadBranches();API.revs=r.data.revs;takeSnapshot();setSyncState('saved');
  if(!ui.modal||force){if(ui.modal)closeModal();rerender()}
}
async function apiPoll(){
  if(!API.on||!API.token||ui.role==='admin'||API.inflight)return;
  const r=await apiFetch('GET','/api/state/revs');if(!r.ok){if(r.status===401)apiExpired();return}
  const changed=Object.keys(r.data.revs).some(k=>API.revs[k]!==r.data.revs[k]);
  if((changed||API.stale)&&!Object.keys(stateDiff()).length&&!ui.modal&&!document.activeElement?.matches?.('input,textarea,select')){API.stale=false;await apiRefresh()}
}
function apiExpired(){tokStore(null);API.token=null;clearInterval(API.poll);auth.err='Your session has ended. Please sign in again.';showLogin('in')}
async function apiLogin(email,password){
  const r=await apiFetch('POST','/api/auth/login',{email,password});
  if(!r.ok){auth.err=r.data.error||'Sign-in failed.';showLogin('in');const e=$('#lg-e');if(e)e.value=email;return}
  API.token=r.data.token;API.user=r.data.user;tokStore(API.token);await apiEnter();
}
async function apiEnter(){
  const u=API.user;ROLES[u.role].who=u.name;
  if(u.role==='admin')adminSkeleton();else{const r=await apiLoadState();if(!r.ok){auth.err=r.data.error||'Could not load your data.';return showLogin('in')}}
  auth.err='';enterApp({role:u.role,email:u.email});
  clearInterval(API.poll);API.poll=setInterval(apiPoll,6000);
  if(u.mustChange)setTimeout(()=>ACT.pw_open(),400);
}
async function apiRestore(){
  const t=tokStore();if(!t)return false;API.token=t;
  const r=await apiFetch('GET','/api/me');if(!r.ok){tokStore(null);API.token=null;return false}
  API.user=r.data.user;await apiEnter();return true;
}
async function apiLogout(){await apiFetch('POST','/api/auth/logout',{});tokStore(null);API.token=null;clearInterval(API.poll);API.user=null}
['click','change','input','keyup'].forEach(ev=>document.addEventListener(ev,()=>{if(API.on)setTimeout(apiTouch,0)},true));
window.addEventListener('beforeunload',e=>{if(API.on&&API.token&&(API.inflight||Object.keys(stateDiff()).length)){e.preventDefault();e.returnValue=''}});

/* ---- password screens ---- */
ACT.pw_open=()=>openModal({size:'sm',still:true,titleText:'Change password',data:{old:'',pw:'',pw2:''},title:()=>`<h2>Change password</h2>${API.user&&API.user.mustChange?'<small class="muted">Please set your own password before you continue.</small>':''}`,
  body:()=>{const d=ui.modal.data;return `<div class="stack">${field('Current password',`<input class="input" type="password" id="pw-o" data-m="old" value="${esc(d.old)}" autocomplete="current-password">`)}${field('New password (10+ characters, upper, lower, number)',`<input class="input" type="password" id="pw-n" data-m="pw" value="${esc(d.pw)}" autocomplete="new-password">`)}${field('Repeat new password',`<input class="input" type="password" id="pw-n2" data-m="pw2" value="${esc(d.pw2)}" autocomplete="new-password">`)}${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}</div>`},
  foot:()=>`<button class="btn" data-a="close">Later</button><button class="btn pri" data-a="pw_ok">Change password</button>`});
ACT.pw_ok=async()=>{const d=ui.modal.data;if(d.pw!==d.pw2){ui.modal.err='The two new passwords don\'t match.';return renderModal()}
  const r=await apiFetch('POST','/api/auth/change',{old:d.old,password:d.pw});if(!r.ok){ui.modal.err=r.data.error;return renderModal()}
  closeModal();toast('Password changed. Please sign in again.');await apiLogout();auth.msg='Password changed. Sign in with your new password.';showLogin('in')};
/* every re-render follows a change of state, so use it as a save trigger as well */
{const _rm=renderMain;renderMain=function(){_rm.apply(this,arguments);if(API.on)apiTouch()}}

/* ---- simulated provider integrations through the server ---- */
async function apiDeliver(m,client){
  const body=m.text||'';const r=await apiFetch('POST','/api/outbox',{channel:m.channel,to:client.phone||'',body,idem:m.key+'|'+m.id});
  if(!r.ok)return;const o=r.data.message;if(!o)return;
  m.status=o.status==='sent'||o.status==='delivered'||o.status==='read'?'delivered':o.status==='dead'?'failed':'queued';if(o.err)m.err=o.err;m.providerId=o.provider_id||undefined;
  apiTouch();if(!ui.modal)renderMain();
}
{const _pay=ACT.tk_pay;ACT.tk_pay=async function(el){
  if(API.on&&el.dataset.m==='card'){const d=getDraft(ui.sel.ticket),tt=ticketTotals(d);let a=+ui.f.tkamt||tt.due;
    if(a>0&&API.payLink!==false){const cl=clientOf(d.clientId),L=await apiFetch('POST','/api/payments/link',{amount:Math.min(a,tt.due),item:'Salon bill',kind:'invoice',target:d.key,name:cl&&cl.name,phone:cl&&cl.phone,email:cl&&cl.email});
      if(L.ok){const self=this;return payWait(L.data,()=>_pay.call(self,el),Math.min(a,tt.due))}
      if(!/not set up/i.test(L.data&&L.data.error||''))toast(L.data&&L.data.error||'Could not create a payment link','bad'); else API.payLink=false}
    if(a>0){const ref=d.key+'|'+d.pays.length+'|'+a;const r=await apiFetch('POST','/api/payments/charge',{ref,amount:Math.min(a,tt.due)});
    if(r.ok&&!r.data.ok){toast('Card declined (simulated provider). Try again or take another payment method.','bad');return}}}
  return _pay.call(this,el)}}
ACT.bank_import=()=>openModal({titleText:'Import bank statement',data:{csv:'date,description,amount\n'},title:()=>`<h2>Import bank statement</h2><small class="muted">Paste or type the CSV from your bank (any common layout: one amount column or separate debit/credit). Lines already imported are skipped.</small>`,
  body:()=>`<div class="stack"><textarea class="input" id="bi-c" rows="8" data-m="csv" style="font-family:var(--mono,monospace)">${esc(ui.modal.data.csv)}</textarea>${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}</div>`,
  foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="bank_import_ok">Import</button>`});
ACT.bank_import_ok=async()=>{const r=await apiFetch('POST','/api/bank/import',{csv:ui.modal.data.csv});if(!r.ok){ui.modal.err=r.data.error;return renderModal()}
  let added=0;for(const l of r.data.lines)if(!S.statements.some(s=>s.id===l.id)){S.statements.push({id:l.id,date:l.date,desc:l.desc,amt:l.amt,type:l.amt<0?'out':'eft',ids:[],rec:false});added++}
  const sk=(r.data.skipped||[]).length;closeModal();toast((added?`${added} bank line${added>1?'s':''} imported`:'No new lines (already imported)')+(sk?` · ${sk} row${sk>1?'s':''} skipped (${[...new Set(r.data.skipped.map(x=>x.reason))].join(', ')})`:''));rerender()};

/* Card payment by PayFast link: the client pays on their own phone; we poll until the server hears back from PayFast. */
let _pw=null;
function payWait(link,done,amount){
  let st='pending';clearInterval(_pw);
  const chk=async()=>{const r=await apiFetch('GET','/api/payments/'+link.id);if(!r.ok)return;st=r.data.status;
    if(st==='paid'){clearInterval(_pw);closeModal();toast('Card payment received');done()}else if(st==='cancelled'||st==='failed'){clearInterval(_pw);renderModal()}};
  openModal({size:'sm',titleText:'Card payment',data:{},title:()=>`<h2>Card payment · ${R(amount)}</h2>`,
    body:()=>`<div class="stack"><p>Ask the client to open this secure PayFast link on their phone, or open it on this device.</p><input class="input mono" readonly id="pw-url" aria-label="Payment link" value="${esc(link.url)}"><div class="row"><button class="btn" data-a="copy" data-text="${esc(link.url)}" data-msg="Link copied">Copy link</button><a class="btn" href="${esc(link.url)}" target="_blank" rel="noopener">Open</a></div>${st==='pending'?callout('Waiting for payment… this updates by itself.','','clock'):callout('The client did not complete the payment. Create a new link or take another payment method.','bad','alert')}${link.mode!=='live'?callout('Test mode: no real money moves.','','info'):''}</div>`,
    foot:()=>`<button class="btn" data-a="pw_cancel">Cancel</button><button class="btn" data-a="pw_check">Check now</button>`});
  _pw=setInterval(chk,3000);ACT.pw_check=chk;ACT.pw_cancel=()=>{clearInterval(_pw);closeModal()};
}
