/* ============ Admin console + real users/audit/backups (API mode only) ============ */
const ADM={c:{},busy:{}};
function adm(key,url){
  if(ADM.c[key]!==undefined)return ADM.c[key];
  if(!ADM.busy[key]){ADM.busy[key]=true;apiFetch('GET',url).then(r=>{ADM.c[key]=r.ok?r.data:{error:r.data.error||'Could not load'};delete ADM.busy[key];if(!ui.modal)renderMain()})}
  return null;
}
const admBust=(...keys)=>{keys.forEach(k=>delete ADM.c[k])};
const loading=()=>`<div class="empty">Loading…</div>`;
const when=(ts)=>ts?new Date(ts).toLocaleString('en-ZA',{dateStyle:'medium',timeStyle:'short'}):'Never';
const tq=(t)=>t?`?tenant=${encodeURIComponent(t)}`:'';
const errCard=(d)=>d&&d.error?callout(esc(d.error),'bad','alert'):'';

/* ---- users ---- */
function apiUsersCard(t){
  const d=adm('users'+(t||''),'/api/users'+tq(t));if(!d)return card('Users and access',loading());if(d.error)return card('Users and access',errCard(d));
  const roles=Object.entries(ROLES).filter(([k])=>t==='platform'||ui.role==='admin'&&t?k!=='admin':k!=='admin');
  return card('Users and access',`<div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Branch</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>${d.users.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.id===(API.user&&API.user.id)||u.role==='admin'?esc(ROLES[u.role]?.name||u.role):`<select class="select" style="width:auto" data-a-change="usr_role" data-id="${u.id}" data-t="${t||''}">${opts(Object.entries(ROLES).filter(([k])=>k!=='admin').map(([k,r])=>[k,r.name]),u.role)}</select>`}</td><td>${esc(u.branch?brOf(u.branch)?.name||u.branch:'All')}</td><td>${u.locked?pill('Locked','bad'):u.active?pill('Active','good'):pill('Off')}</td><td class="xs">${when(u.lastLogin)}</td><td class="num" style="white-space:nowrap">${u.id===(API.user&&API.user.id)?'':`${u.locked?btn('Unlock','usr_do',{c:'sm',d:{id:u.id,op:'unlock',t:t||''}}):''} ${btn(u.active?'Switch off':'Switch on','usr_do',{c:'sm',d:{id:u.id,op:u.active?'off':'on',t:t||''}})} ${btn('Send reset link','usr_do',{c:'sm',d:{id:u.id,op:'reset',t:t||''}})}${u.twofa?' '+btn('Reset 2FA','usr_do',{c:'sm',d:{id:u.id,op:'tf',t:t||''}}):''}`}</td></tr>`).join('')}</tbody></table></div>`,{right:btn('Add user','usr_new',{c:'pri sm',i:'plus',d:{t:t||''}}),flush:true});
}
ACT.usr_role=async el=>{const r=await apiFetch('PATCH','/api/users/'+el.dataset.id,{role:el.value});toast(r.ok?'Role updated. They will be signed out.':r.data.error,r.ok?undefined:'bad');admBust('users'+el.dataset.t);renderMain()};
ACT.usr_do=async el=>{const id=el.dataset.id,op=el.dataset.op;let r;
  if(op==='tf'){if(!confirm('Remove two-factor for this person? They will be signed out and can set it up again.'))return;r=await apiFetch('POST',`/api/users/${id}/2fa-reset`,{});toast(r.ok?'Two-factor removed':r.data.error,r.ok?undefined:'bad')}
  else if(op==='reset'){r=await apiFetch('POST',`/api/users/${id}/reset`,{});if(r.ok&&r.data.resetToken)openModal({title:'Password reset link',body:`<p class="sm">A reset link was emailed if email is connected. Otherwise give this link to the person yourself. It works once and expires in 30 minutes.</p><div class="field"><label for="rl">Reset link</label><input class="input mono" id="rl" readonly value="${esc(location.origin+'/?reset='+r.data.resetToken)}"></div>`,foot:'<button class="btn pri" data-a="close">Done</button>'});else toast(r.ok?'Reset link sent':r.data.error,r.ok?undefined:'bad')}
  else{r=await apiFetch('PATCH','/api/users/'+id,op==='unlock'?{unlock:true}:{active:op==='on'});toast(r.ok?'Updated':r.data.error,r.ok?undefined:'bad')}
  admBust('users'+el.dataset.t);renderMain()};
ACT.usr_new=el=>{const t=el.dataset.t;openModal({size:'sm',titleText:'Add user',data:{name:'',email:'',role:t==='platform'?'admin':'reception',branch:'',staffId:''},
  title:()=>`<h2>Add a user</h2>`,
  body:()=>{const d=ui.modal.data;return `<div class="stack">${ui.modal.done?callout(`User created. Give them this temporary password (they must change it at first sign-in): <b class="mono">${esc(ui.modal.done)}</b>`,'good','check'):`${field('Full name',`<input class="input" id="nu-n" data-m="name" value="${esc(d.name)}">`)}${field('Email',`<input class="input" id="nu-e" type="email" data-m="email" value="${esc(d.email)}">`)}${field('Role',`<select class="select" id="nu-r" data-m="role">${opts(t==='platform'?[['admin','Platform Administrator']]:Object.entries(ROLES).filter(([k])=>k!=='admin').map(([k,r])=>[k,r.name]),d.role)}</select>`)}${field('Branch (reception and stylists are limited to one)',`<select class="select" id="nu-b" data-m="branch"><option value="">All branches</option>${BRANCHES.map(b=>`<option value="${b.id}" ${d.branch===b.id?'selected':''}>${esc(b.name)}</option>`).join('')}</select>`)}${d.role==='stylist'&&!t?field('Team member (their own diary and earnings)',`<select class="select" id="nu-s" data-m="staffId"><option value="">Choose…</option>${S.staff.filter(x=>x.active!==false&&x.bookable&&(!d.branch||x.branch===d.branch)).map(x=>`<option value="${x.id}" ${d.staffId===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`):''}${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}`}</div>`},
  foot:()=>ui.modal.done?`<button class="btn pri" data-a="close">Done</button>`:`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="usr_save" data-t="${t}">Create user</button>`})};
ACT.usr_save=async el=>{const d=ui.modal.data;if((d.role==='reception'||d.role==='stylist')&&!d.branch){ui.modal.err='Reception and stylists must be tied to a branch.';return renderModal()}
  if(d.role==='stylist'&&!el.dataset.t&&!d.staffId){ui.modal.err='Choose which team member this stylist login belongs to.';return renderModal()}
  const r=await apiFetch('POST','/api/users'+tq(el.dataset.t),{...d,tenant:el.dataset.t||undefined});if(!r.ok){ui.modal.err=r.data.error;return renderModal()}
  ui.modal.done=r.data.temporaryPassword||'(the password you chose)';admBust('users'+el.dataset.t);renderModal()};

/* ---- audit ---- */
function apiAuditCard(t){
  const d=adm('audit'+(t||''),'/api/audit'+tq(t));if(!d)return card('Audit log',loading());if(d.error)return card('Audit log',errCard(d));
  const v=d.verify;
  return card('Audit log',`<div style="padding:12px 16px">${v.ok?callout(`<b>Chain verified.</b> ${v.checked} entries, none altered or removed. Each entry is sealed with the one before it.`,'good','shield'):callout(`<b>Tampering detected</b> at entry ${v.at}: ${esc(v.reason)}.`,'bad','alert')}</div><div class="tbl-wrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>${d.rows.map(r=>`<tr><td class="xs" style="white-space:nowrap">${when(r.ts)}</td><td>${esc(r.who)}<div class="xs muted">${esc(r.role)}</div></td><td>${esc(r.action)}</td><td class="sm">${esc(r.detail||'')}</td></tr>`).join('')}</tbody></table></div>`,{right:btn('Re-check','adm_refresh',{c:'sm',d:{k:'audit'+(t||'')}}),flush:true});
}
ACT.adm_refresh=el=>{admBust(el.dataset.k);renderMain()};

/* ---- backups ---- */
function apiBackupsCard(t){
  const d=adm('backups'+(t||''),'/api/backups'+tq(t));if(!d)return card('Backups',loading());if(d.error)return card('Backups',errCard(d));
  return card('Backups and data export',`<p class="sm muted" style="padding:12px 16px 0;margin:0">A backup is taken automatically every night, and a safety copy is made just before any restore. Each backup is checked against its fingerprint before it can be restored.</p>${d.backups.length?`<div class="tbl-wrap"><table><thead><tr><th>Taken</th><th>Label</th><th class="num">Size</th><th>Fingerprint</th><th></th></tr></thead><tbody>${d.backups.map(b=>`<tr><td>${when(b.ts)}</td><td>${esc(b.label||'')}</td><td class="num">${(b.bytes/1024).toFixed(0)} KB</td><td class="mono xs">${b.sha.slice(0,12)}…</td><td class="num">${btn('Restore','bk_restore',{c:'sm bad',d:{id:b.id,t:t||''}})}</td></tr>`).join('')}</tbody></table></div>`:empty('No backups yet.')}`,{right:`${btn('Back up now','bk_now',{c:'pri sm',d:{t:t||''}})}${!t&&ui.role==='owner'?btn('Export all my data (JSON)','bk_export',{c:'sm'}):''}`,flush:true});
}
ACT.bk_now=async el=>{const r=await apiFetch('POST','/api/backups'+tq(el.dataset.t),{tenant:el.dataset.t||undefined,label:'Manual backup'});toast(r.ok?'Backup created':r.data.error,r.ok?undefined:'bad');admBust('backups'+el.dataset.t,'audit'+el.dataset.t);renderMain()};
ACT.bk_restore=el=>openModal({size:'sm',titleText:'Restore',title:()=>`<h2>Restore this backup?</h2>`,body:()=>callout('Everything entered since this backup was taken will be replaced. A safety copy of the current data is made first. Everyone signed in will see the restored data within seconds.','warn','alert'),foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn bad" data-a="bk_restore_ok" data-id="${el.dataset.id}" data-t="${el.dataset.t}">Restore</button>`});
ACT.bk_restore_ok=async el=>{closeModal();const r=await apiFetch('POST',`/api/backups/${el.dataset.id}/restore`,{});toast(r.ok?'Backup restored':r.data.error,r.ok?undefined:'bad');admBust('backups'+el.dataset.t,'audit'+el.dataset.t);if(r.ok&&ui.role!=='admin')await apiRefresh(true);else renderMain()};
ACT.bk_export=async()=>{const r=await apiFetch('GET','/api/export');if(!r.ok)return toast(r.data.error,'bad');
  const txt=JSON.stringify(r.data,null,1);try{await navigator.clipboard.writeText(txt);toast('Full export copied to your clipboard ('+(txt.length/1e6).toFixed(1)+' MB)')}catch(e){toast('Export is ready from /api/export (copy blocked by the browser)','bad')}};

/* ---- platform admin console ---- */
function viewAdmin(){
  const t=tabOf('ad','ov');
  return pageH('Platform Administration','Businesses, subscriptions, users, integrations, audit trail and system health',btn('New business','ad_new',{c:'pri',i:'plus'}))+
   tabs('ad',[['ov','Overview'],['biz','Businesses'],['usr','Users'],['aud','Audit & integrity'],['out','Messages & integrations'],['bak','Backups'],['chk','Plan checklist']],t)+'<div style="height:12px"></div>'+({ov:adOverview,biz:adBiz,usr:adUsers,aud:adAudit,out:adOutbox,bak:adBackups,chk:adChecklist}[t])();
}
const adTenant=()=>ui.f.adt||(ADM.c.overview&&ADM.c.overview.tenants[0]&&ADM.c.overview.tenants[0].id)||'';
function adPick(){const o=adm('overview','/api/admin/overview');if(!o||o.error)return '';
  return `<div class="row" style="margin-bottom:12px"><label class="muted sm" for="adt">Business</label><select class="select" style="width:auto" id="adt" data-f="adt">${opts([...o.tenants.map(t=>[t.id,t.name]),['platform','Platform (internal)']],adTenant())}</select></div>`}
function adOverview(){
  const o=adm('overview','/api/admin/overview');if(!o)return loading();if(o.error)return errCard(o);
  const out=o.outbox,bad=(out.dead||0)+(out.retry||0);
  return `<div class="grid g4" style="margin-bottom:14px">${kpi('Monthly recurring revenue',R(o.mrr),'<span class="muted">active subscriptions</span>')}${kpi('Businesses',String(o.tenants.length),`<span class="muted">${o.tenants.filter(t=>t.status==='active').length} active</span>`)}${kpi('Signed-in sessions',String(o.sessions),`<span class="${o.lockedUsers?'down':'muted'}">${o.lockedUsers} locked account${o.lockedUsers===1?'':'s'}</span>`)}${kpi('Failed messages',String(bad),'<span class="muted">need attention</span>')}</div>
  <div style="margin-bottom:14px">${monitorCard()}</div>
  <div class="grid g2">${card('System health',`<div class="kv"><span class="muted">Mode</span><b>${o.health.mode}</b></div><div class="kv"><span class="muted">Uptime</span><b>${Math.floor(o.health.uptime/3600)}h ${Math.floor(o.health.uptime/60)%60}m</b></div><div class="kv"><span class="muted">Database size</span><b>${(o.health.dbBytes/1048576).toFixed(1)} MB</b></div><div class="kv"><span class="muted">Runtime</span><b>${o.health.node}</b></div><div class="kv"><span class="muted">Audit chains intact</span><b class="${o.tenants.every(t=>t.auditOk)?'up':'down'}">${o.tenants.filter(t=>t.auditOk).length} of ${o.tenants.length}</b></div>`)}
  ${card('Message queue',Object.entries(out).map(([k,v])=>`<div class="kv"><span class="muted">${k}</span><b>${v}</b></div>`).join('')||empty('No messages yet.'))}</div>`;
}
function adBiz(){
  const o=adm('overview','/api/admin/overview');if(!o)return loading();if(o.error)return errCard(o);
  return card('Businesses',`<div class="tbl-wrap"><table><thead><tr><th>Business</th><th>Plan</th><th>Status</th><th class="num">Users</th><th class="num">MRR</th><th>WhatsApp</th><th>Last sign-in</th><th>Last backup</th><th>Audit</th><th></th></tr></thead><tbody>${o.tenants.map(t=>`<tr><td><b>${esc(t.name)}</b><div class="xs muted">${t.id} · ${(t.bytes/1024/1024).toFixed(1)} MB</div></td><td><select class="select" style="width:auto" data-a-change="ad_plan" data-id="${t.id}">${opts(['Trial','Starter','Growth','Pro'].map(p=>[p,p]),t.plan)}</select></td><td>${pill((t.status==='lapsed'?'not paid, owner can still pay':t.status.replace('_',' ')),t.status==='active'?'good':(t.status==='suspended'||t.status==='lapsed')?'bad':'warn')}<div class="xs muted">${esc(({trial:'free trial',active:'pays by card',comped:'complimentary',past_due:'payment late',cancelled:'cancelled',suspended:'suspended',legacy:'not billed'})[t.sub]||t.sub)}</div></td><td class="num">${t.users}</td><td class="num">${R(t.mrr)}</td><td class="xs">${t.wa.mode==='own'?(t.wa.status==='connected'?pill('Own number','good'):pill('Own number: needs attention','bad')):pill('Not connected','warn')}${t.waFailed?`<div class="xs muted">${t.waFailed} failed this week</div>`:''}</td><td class="xs">${when(t.lastLogin)}</td><td class="xs">${when(t.lastBackup)}</td><td>${t.auditOk?pill('Intact','good'):pill('Broken','bad')}</td><td class="num" style="white-space:nowrap">${['suspended','lapsed'].includes(t.status)?btn('Reactivate (7 days to pay)','ad_status',{c:'sm',d:{id:t.id,s:'active'}}):btn('Suspend','ad_status',{c:'sm bad',d:{id:t.id,s:'suspended'}})}${t.sub!=='comped'&&t.plan!=='Trial'?' '+btn('Make complimentary','ad_comp',{c:'sm',d:{id:t.id,p:t.plan}}):''}</td></tr>`).join('')}</tbody></table></div>`,{flush:true});
}
ACT.ad_comp=async el=>{const r=await apiFetch('PATCH','/api/admin/tenants/'+el.dataset.id,{comp:true,plan:el.dataset.p});toast(r.ok?'Now complimentary: never billed or suspended automatically':r.data.error,r.ok?undefined:'bad');admBust('overview');renderMain()};
ACT.ad_plan=async el=>{const r=await apiFetch('PATCH','/api/admin/tenants/'+el.dataset.id,{plan:el.value});toast(r.ok?'Plan updated':r.data.error,r.ok?undefined:'bad');admBust('overview');renderMain()};
ACT.ad_status=async el=>{const r=await apiFetch('PATCH','/api/admin/tenants/'+el.dataset.id,{status:el.dataset.s});toast(r.ok?(el.dataset.s==='suspended'?'Business suspended. Everyone has been signed out.':'Business reactivated'):r.data.error,r.ok?undefined:'bad');admBust('overview');renderMain()};
ACT.ad_new=()=>openModal({size:'sm',still:true,titleText:'New business',data:{name:'',plan:'trial',ownerName:'',ownerEmail:''},title:()=>`<h2>New business</h2>`,
  body:()=>{const d=ui.modal.data;return `<div class="stack">${ui.modal.done?callout(`Created. Owner temporary password: <b class="mono">${esc(ui.modal.done)}</b>. They must change it at first sign-in.`,'good','check'):`${field('Business name',`<input class="input" id="nb-n" data-m="name" value="${esc(d.name)}">`)}${field('Start as',`<select class="select" id="nb-p" data-m="plan">${opts([['trial','Free 14-day trial (they pay later)'],['Starter','Complimentary Starter (never billed)'],['Growth','Complimentary Growth (never billed)'],['Pro','Complimentary Pro (never billed)']],d.plan)}</select>`)}${field('Owner name',`<input class="input" id="nb-on" data-m="ownerName" value="${esc(d.ownerName)}">`)}${field('Owner email',`<input class="input" type="email" id="nb-oe" data-m="ownerEmail" value="${esc(d.ownerEmail)}">`)}${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}`}</div>`},
  foot:()=>ui.modal.done?`<button class="btn pri" data-a="close">Done</button>`:`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="ad_create">Create business</button>`});
ACT.ad_create=async()=>{const d0=ui.modal.data,r=await apiFetch('POST','/api/admin/tenants',{...d0,mode:d0.plan==='trial'?'trial':'comped',plan:d0.plan==='trial'?undefined:d0.plan});if(!r.ok){ui.modal.err=r.data.error;return renderModal()}ui.modal.done=r.data.ownerTemporaryPassword;admBust('overview');renderModal()};
const adUsers=()=>adPick()+apiUsersCard(adTenant());
const adAudit=()=>{const o=adm('overview','/api/admin/overview');const v=adm('verifyall','/api/admin/verify-all');
  return adPick()+apiAuditCard(adTenant())+`<div style="height:12px"></div>`+card('Integrity check across all businesses',v?v.results.map(r=>`<div class="list-i"><div class="grow"><b>${esc(r.name)}</b><span class="xs muted">${r.checked} entries</span></div>${r.ok?pill('Intact','good'):pill('Broken at '+r.at,'bad')}</div>`).join(''):loading())};
function adOutbox(){
  const t=adTenant(),d=adm('outbox'+t,'/api/outbox'+tq(t));
  const ints=adm('ints','/api/integrations');
  return adPick()+card('Integrations',ints?`<div class="tbl-wrap"><table><thead><tr><th>Integration</th><th>Mode</th><th>To go live you need</th></tr></thead><tbody>${ints.integrations.map(i=>`<tr><td><b>${esc(i.name)}</b></td><td>${pill(i.mode,i.mode.startsWith('simulated')?'warn':'good')}</td><td class="sm">${esc(i.needs)}</td></tr>`).join('')}</tbody></table></div>`:loading(),{flush:true})+'<div style="height:12px"></div>'+
   card('Message queue',d?`${d.error?errCard(d):`<div class="tbl-wrap"><table><thead><tr><th>Sent</th><th>Channel</th><th>To</th><th>Status</th><th class="num">Tries</th><th>Note</th><th></th></tr></thead><tbody>${d.messages.map(m=>`<tr><td class="xs">${when(m.created)}</td><td>${esc(m.channel)}</td><td class="sm">${esc(m.to_addr)}</td><td>${pill(m.status,m.status==='dead'?'bad':m.status==='retry'?'warn':'good')}</td><td class="num">${m.attempts}</td><td class="xs">${esc(m.err||'')}</td><td class="num">${m.status==='dead'||m.status==='retry'?btn('Retry','ad_retry',{c:'sm',d:{id:m.id}}):''}</td></tr>`).join('')||`<tr><td colspan="7">${empty('Nothing queued.')}</td></tr>`}</tbody></table></div>`}`:loading(),{right:btn('Process queue now','ad_pump',{c:'sm',d:{t}}),flush:true});
}
ACT.ad_retry=async el=>{const r=await apiFetch('POST',`/api/outbox/${el.dataset.id}/retry`,{});toast(r.ok?'Retried':r.data.error,r.ok?undefined:'bad');admBust('outbox'+adTenant(),'overview');renderMain()};
ACT.ad_pump=async el=>{const r=await apiFetch('POST','/api/outbox/pump',{tenant:el.dataset.t});toast(r.ok?`${r.data.processed} processed · ${r.data.sent} sent · ${r.data.failed} still failing`:r.data.error,r.ok?undefined:'bad');admBust('outbox'+adTenant(),'overview');renderMain()};
const adBackups=()=>adPick()+apiBackupsCard(adTenant());
function adChecklist(){return typeof planChecklistView==='function'?planChecklistView():empty('Checklist not bundled.')}

/* ---- monitoring: open alerts, queue and payment counters, recent problems ---- */
function monitorCard(){
  if(!API.on)return '';
  const d=adm('monitor','/api/monitor');if(!d)return card('Alerts and system checks',loading());if(d.error)return card('Alerts and system checks',errCard(d));
  const L={critical:'bad',error:'bad',warn:'warn',info:''},s=d.stats,admin=ui.role==='admin';
  const al=d.alerts.length?d.alerts.map(a=>`<div class="callout ${a.level==='warn'?'warn':'bad'}" style="margin:0 0 8px" role="${a.level==='warn'?'status':'alert'}">${ico(a.level==='warn'?'info':'alert')}<div class="sm"><b>${esc(a.level.toUpperCase())}</b> ${esc(a.message)}<div class="muted xs">Since ${esc(when(a.first_ts))}</div></div></div>`).join(''):`<div class="row">${pill('All clear','good')}<span class="sm muted">No problems found at the last check (every 5 minutes).</span></div>`;
  const kv=(k,v)=>`<div class="kv"><span class="muted">${k}</span><b>${v}</b></div>`;
  return card('Alerts and system checks',`<div class="stack">${al}
    <div class="grid g2">${kv('Messages waiting to send',s.messagesWaiting)}${kv('Messages that failed (24 h)',s.messagesDead24h)}${kv('Card payments failed (24 h)',s.paymentsFailed24h)}${kv('Card payments pending',s.paymentsPending)}${kv('Last restore point',esc(when(s.lastRestorePoint)))}${admin?kv('Last backup file',esc(when(s.lastFileBackup))):''}${admin?kv('Alerts sent to you',s.alertsConfigured?'Yes':'<span class="muted">Not set (BB_ALERT_WEBHOOK / BB_ALERT_EMAIL)</span>'):''}</div>
    ${d.events.length?`<details><summary class="sm">Recent problems (${d.events.length})</summary><div class="sm" style="margin-top:8px">${d.events.slice(0,12).map(e=>`<div class="kv"><span class="muted">${esc(when(e.ts))}</span><span>${pill(esc(e.level),L[e.level]||'')} ${esc(e.message)}</span></div>`).join('')}</div></details>`:''}
    ${admin?`<div class="row"><button class="btn" data-a="mon_check">Check now</button></div>`:''}</div>`);
}
ACT.mon_check=async()=>{const r=await apiFetch('POST','/api/monitor/check',{integrity:true});toast(r.ok?'Checked':r.data.error,r.ok?undefined:'bad');admBust('monitor');renderMain()};

/* ---- subscription (owner) ---- */
const SUBS={trial:'Free trial',active:'Active',past_due:'Payment late',cancelled:'Cancelled (runs to the end of the paid month)',suspended:'Suspended',comped:'Complimentary',legacy:'Active'};
function subBanner(){
  if(!API.on||ui.role==='admin')return '';
  const d=adm('sub','/api/subscription');if(!d||d.error)return '';
  if(d.status==='trial')return `<div class="callout" style="margin-bottom:12px" role="status">${ico('info')}<div class="sm"><b>Free trial: ${d.trialDaysLeft} day${d.trialDaysLeft===1?'':'s'} left.</b> ${ui.role==='owner'?btn('Choose a plan','sub_go',{c:'sm'}):'Ask the owner to choose a plan.'}</div></div>`;
  if(d.status==='past_due')return `<div class="callout bad" style="margin-bottom:12px" role="alert">${ico('alert')}<div class="sm"><b>Your subscription payment is overdue.</b> Access ends on ${esc(when(d.graceEnds))} unless it is paid. ${ui.role==='owner'?btn('Pay now','sub_go',{c:'sm'}):'Ask the owner to pay.'}</div></div>`;
  return '';
}
ACT.sub_go=()=>{ui.tab.su='sub';go('setup')};
function apiSubscriptionCard(){
  const d=adm('sub','/api/subscription');if(!d)return card('Subscription',loading());if(d.error)return card('Subscription',errCard(d));
  const lim=(n)=>n==null?'Unlimited':n,billed=d.status!=='comped';
  const cur=`<div class="kv"><span class="muted">Plan</span><b>${esc(d.label)}${d.price?` · ${R(d.price)} per month`:''}</b></div><div class="kv"><span class="muted">Status</span><b>${esc(SUBS[d.status]||d.status)}</b></div>
    ${d.status==='trial'?`<div class="kv"><span class="muted">Trial ends</span><b>${esc(when(d.trialEnds))}</b></div>`:''}
    ${d.lastPaid?`<div class="kv"><span class="muted">Last payment</span><b>${esc(when(d.lastPaid))}</b></div>`:''}
    ${d.status==='past_due'?`<div class="kv"><span class="muted">Access ends</span><b>${esc(when(d.graceEnds))}</b></div>`:''}
    <div class="kv"><span class="muted">Users</span><b>${d.usage.users} of ${lim(d.limits.users)}</b></div><div class="kv"><span class="muted">Branches</span><b>${d.usage.branches} of ${lim(d.limits.branches)}</b></div>
    <div class="kv"><span class="muted">WhatsApp/SMS messages this month</span><b>${d.usage.msgs} of ${lim(d.limits.msgs)}</b></div>`;
  const canCancel=billed&&ui.role==='owner'&&['active','past_due'].includes(d.status);
  const cancelRow=canCancel?`<div style="margin-top:14px"><button class="btn" data-a="sub_cancel">Cancel subscription</button></div>`:d.status==='cancelled'?`<p class="sm" style="margin-top:12px">Your subscription is cancelled. You keep full access until <b>${esc(when(d.paidUntil))}</b>. Choose a plan above if you change your mind.</p>`:'';
  const tiers=billed?`<div class="grid g3" style="margin-top:12px">${d.tiers.map(t=>`<div class="card"><div class="card-b stack"><b>${esc(t.label)}</b><div><span style="font-size:1.4em;font-weight:700">${R(t.price)}</span> <span class="muted sm">per month</span></div><div class="sm muted">${esc(t.blurb)}</div><ul class="sm" style="list-style:none;padding:0;margin:0;display:grid;gap:4px"><li>${t.users==null?'Unlimited users':t.users+' users'}</li><li>${t.branches==null?'Unlimited branches':t.branches+' branch'+(t.branches===1?'':'es')}</li><li>${t.msgs.toLocaleString('en-ZA')} WhatsApp/SMS messages a month</li>${Object.entries(d.featureNames).map(([k,n])=>`<li style="${t[k]?'':'opacity:.5'}"><span aria-hidden="true">${t[k]?'✔':'—'}</span> ${esc(n)}<span class="sr-only">${t[k]?' included':' not included'}</span></li>`).join('')}<li>${esc(t.support)} support</li></ul>${ui.role==='owner'?(d.plan===t.id&&d.status==='active'?pill('Your plan','good'):btn(d.plan===t.id?'Pay for this plan':'Choose '+t.label,'sub_buy',{c:'pri',d:{p:t.id}})):''}</div></div>`).join('')}</div>
    <p class="xs muted" style="margin-top:8px">Payment is by card through PayFast, taken automatically every month. ${d.billing==='off'?'<b>Online payment is not switched on yet.</b> Contact the platform administrator.':d.billing==='simulated'?'<b>Demo mode: no real card is charged.</b>':''} You can cancel below at any time; the plan then runs to the end of the month already paid.</p>`:'<p class="sm muted" style="margin-top:12px">Your account is complimentary, so there is nothing to pay.</p>';
  const iv=ui.role==='owner'&&billed?adm('inv','/api/subscription/invoices'):null;
  const invHtml=iv&&!iv.error?`<h3 style="margin:22px 0 6px">${iv.seller==='tax'?'Tax invoices':'Receipts'}</h3>
    ${iv.invoices.length?`<div class="tbl-wrap"><table><thead><tr><th>Number</th><th>Date</th><th>Plan</th><th class="num">Total</th><th></th></tr></thead><tbody>${iv.invoices.map(i=>`<tr><td>${esc(i.no)}</td><td>${esc(when(i.ts))}</td><td>${esc(i.plan)}</td><td class="num">${R(i.gross)}</td><td class="num"><button class="btn sm" data-a="inv_view" data-id="${esc(i.id)}">Open</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="sm muted">Your first one appears after your first payment.</p>'}
    <div class="kv" style="margin-top:10px"><span class="muted">Billed to</span><b>${esc(iv.billing.name||'Your business name')}${iv.billing.vat_no?' · VAT '+esc(iv.billing.vat_no):''}</b></div>
    <div style="margin-top:8px"><button class="btn sm" data-a="inv_billing">Edit invoice details</button></div>`:'';
  return card('Subscription',`<div style="padding:12px 16px">${cur}${tiers}${cancelRow}${invHtml}</div>`);
}
ACT.sub_cancel=()=>{const d=ADM.c.sub||{};openModal({size:'sm',titleText:'Cancel subscription',title:()=>'<h2>Cancel your subscription?</h2>',
  body:()=>`<div class="stack"><p>Your monthly PayFast payment will stop. ${d.paidUntil?`You keep full access until <b>${esc(when(d.paidUntil))}</b>, `:''}then the account closes. Your data is kept, and you can subscribe again at any time.</p>${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}</div>`,
  foot:()=>`<button class="btn" data-a="close">Keep my plan</button><button class="btn pri" data-a="sub_cancel_ok">Yes, cancel</button>`})};
ACT.sub_cancel_ok=async()=>{const r=await apiFetch('POST','/api/subscription/cancel',{});if(!r.ok){ui.modal.err=r.data.error;return renderModal()}
  closeModal();delete ADM.c.sub;toast('Subscription cancelled. Access continues until the end of the paid month.');renderMain()};
ACT.inv_view=async el=>{const r=await apiFetch('GET','/api/subscription/invoices/'+el.dataset.id);if(!r.ok)return toast(r.data.error,'bad');
  const u=URL.createObjectURL(new Blob([r.data.html],{type:'text/html'}));const w=window.open(u,'_blank');if(!w)toast('Allow pop-ups to open the document','bad');setTimeout(()=>URL.revokeObjectURL(u),60000)};
ACT.inv_billing=()=>{const b=((ADM.c.inv||{}).billing)||{};openModal({size:'sm',still:true,titleText:'Invoice details',data:{name:b.name||'',address:b.address||'',vatNo:b.vat_no||'',email:b.email||''},title:()=>'<h2>Invoice details</h2><small class="muted">Printed on your next invoice. Past invoices do not change.</small>',
  body:()=>{const d=ui.modal.data;return `<div class="stack">${field('Business name',`<input class="input" data-m="name" value="${esc(d.name)}" maxlength="120">`)}${field('Address',`<textarea class="input" data-m="address" rows="3" maxlength="300">${esc(d.address)}</textarea>`)}${field('VAT number (if you are VAT registered)',`<input class="input" data-m="vatNo" value="${esc(d.vatNo)}" maxlength="20">`)}${field('Email for invoices',`<input class="input" type="email" data-m="email" value="${esc(d.email)}" maxlength="120">`)}${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}</div>`},
  foot:()=>'<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="inv_billing_ok">Save</button>'})};
ACT.inv_billing_ok=async()=>{const r=await apiFetch('PUT','/api/subscription/billing',ui.modal.data);if(!r.ok){ui.modal.err=r.data.error;return renderModal()}closeModal();delete ADM.c.inv;toast('Invoice details saved');renderMain()};
ACT.sub_buy=async el=>{const r=await apiFetch('POST','/api/subscription/checkout',{plan:el.dataset.p});if(!r.ok)return toast(r.data.error,'bad');location.href=r.data.url};

/* ---- locked modules: what a plan does not include ---- */
const VIEW_FEATURE={care:'care',packages:'packages',payroll:'payroll',reports:'reports',accounting:'accounting'};
function planLock(view){
  if(!API.on||ui.role==='admin')return null;const f=VIEW_FEATURE[view]||(view==='audit'?'audit':null);if(!f)return null;
  const d=adm('sub','/api/subscription');if(!d||d.error||d.features[f])return null;return f;
}
function upsell(f){
  const d=adm('sub','/api/subscription'),name=(d.featureNames||{})[f]||f,min=(d.tiers.find(t=>t.id==='Starter'&&t[f])||d.tiers.find(t=>t.id==='Growth'&&t[f])||d.tiers.find(t=>t[f])||{label:'Pro',price:2490,id:'Pro'});
  return pageH(name,'Not part of your current plan')+card('',`<div style="padding:28px 20px;text-align:center;max-width:520px;margin:0 auto"><div style="font-size:2em" aria-hidden="true">${ico('lock')}</div><h2 style="margin:8px 0">${esc(name)}</h2><p class="muted">This is part of the <b>${esc(min.label)}</b> plan (${R(min.price)} per month) and above. You are on <b>${esc(d.label)}</b>.</p>${ui.role==='owner'?btn('See plans and upgrade','sub_go',{c:'pri'}):'<p class="sm muted">Ask the business owner to upgrade.</p>'}</div>`);
}
