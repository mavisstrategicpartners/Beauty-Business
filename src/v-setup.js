/* ============ Branch + team management (owner/manager) ============ */
const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const mmOf=s=>{const[a,b]=String(s||'0:0').split(':');return (+a||0)*60+(+b||0)};
const FD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function persistBranches(){S.branchesCfg=S.branchesCfg||{};if(!S.branchesCfg.list)S.branchesCfg.list=JSON.parse(JSON.stringify(BRANCHES_ALL.length?BRANCHES_ALL:DEFAULT_BRANCHES));loadBranches()}
ACT.editbranch=el=>{
  const id=el.dataset.id,b=id?BRANCHES_ALL.find(x=>x.id===id):null;
  const dflt={1:[480,1080],2:[480,1080],3:[480,1080],4:[480,1080],5:[480,1080],6:[480,960]};
  const data={name:b?.name||'',city:b?.city||'',address:b?.address||'',adj:String(Math.round(((b?.priceAdj||1)-1)*100)),allsvc:!b};
  Object.keys(RES).forEach(k=>data['c_'+k]=String(b?(b.cap[k]||0):(k==='chair'?2:k==='room'?1:k==='basin'?1:0)));
  for(let d=0;d<7;d++){const o=(b?b.open:dflt)[d];data['on'+d]=!!o;data['o'+d]=hhmm(o?o[0]:480);data['c'+d]=hhmm(o?o[1]:1080)}
  openModal({titleText:'Branch',data,
   title:()=>`<h2>${b?'Edit branch':'New branch'}</h2>`,
   body:()=>{const d=ui.modal.data;return `<div class="fgrid">${field('Branch name',`<input class="input" id="bm-n" data-m="name" value="${esc(d.name)}">`)}${field('City / area',`<input class="input" id="bm-c" data-m="city" value="${esc(d.city)}">`)}${field('Address',`<input class="input" id="bm-a" data-m="address" value="${esc(d.address)}">`,'full')}${field('Price adjustment vs. base menu (%)',`<input type="number" class="input" id="bm-p" data-m="adj" value="${d.adj}">`)}
   <div class="field full"><label>Capacity (how many can be served at once)</label><div class="row">${Object.entries(RES).map(([k,l])=>`<label class="row" for="bm-r-${k}">${l}<input type="number" min="0" class="input" style="width:70px" id="bm-r-${k}" data-m="c_${k}" value="${d['c_'+k]}"></label>`).join('')}</div></div>
   <div class="field full"><label>Trading hours</label><div class="stack" style="gap:6px">${[1,2,3,4,5,6,0].map(w=>`<div class="row nw"><label class="row" style="width:130px"><input type="checkbox" class="perm" data-m="on${w}" ${d['on'+w]?'checked':''}> ${FD[w]}</label><input type="time" class="input" style="width:110px" aria-label="${FD[w]} opens" data-m="o${w}" value="${d['o'+w]}" ${d['on'+w]?'':'disabled'}><span class="muted">to</span><input type="time" class="input" style="width:110px" aria-label="${FD[w]} closes" data-m="c${w}" value="${d['c'+w]}" ${d['on'+w]?'':'disabled'}></div>`).join('')}</div></div>
   ${b?'':`<div class="field full"><label class="row"><input type="checkbox" class="perm" data-m="allsvc" ${d.allsvc?'checked':''}> Offer every current service at this branch</label></div>`}</div>`},
   foot:()=>`${b&&b.active!==false&&BRANCHES.length>1?`<button class="btn bad" data-a="br_off" data-id="${b.id}" style="margin-right:auto">Close branch</button>`:b&&b.active===false?`<button class="btn" data-a="br_on" data-id="${b.id}" style="margin-right:auto">Reopen branch</button>`:''}<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="br_ok" data-id="${id||''}">Save branch</button>`});
};
ACT.br_ok=el=>{
  const d=ui.modal.data,id=el.dataset.id;if(!d.name.trim()){toast('Branch name is required','bad');return}
  const open={};for(let w=0;w<7;w++)if(d['on'+w]){const o=mmOf(d['o'+w]),c=mmOf(d['c'+w]);if(c<=o){toast(`${FD[w]}: closing time must be after opening`,'bad');return}open[w]=[o,c]}
  if(!Object.keys(open).length){toast('Open at least one day','bad');return}
  const cap={};Object.keys(RES).forEach(k=>cap[k]=Math.max(0,Math.min(50,Math.round(+d['c_'+k]||0))));
  if(!Object.values(cap).some(v=>v>0)){toast('Add at least one chair, desk or room','bad');return}
  persistBranches();const list=S.branchesCfg.list;let b=id?list.find(x=>x.id===id):null;
  const adj=1+clamp(+d.adj||0,-50,200)/100;
  if(b){Object.assign(b,{name:d.name.trim(),city:d.city.trim(),address:d.address.trim(),priceAdj:adj,cap,open});log('Branch changed',b.name)}
  else{b={id:'b'+(Date.now().toString(36)),name:d.name.trim(),city:d.city.trim(),address:d.address.trim(),priceAdj:adj,cap,open,active:true};list.push(b);
    if(d.allsvc)S.services.forEach(s=>{if(!s.branches.includes(b.id))s.branches.push(b.id)});log('Branch added',b.name)}
  loadBranches();closeModal();toast('Branch saved');rerender()};
ACT.br_off=el=>{const b=BRANCHES_ALL.find(x=>x.id===el.dataset.id);if(BRANCHES.length<2){toast('You need at least one open branch','bad');return}
  const n=S.appts.filter(a=>a.branch===b.id&&a.date>=TODAY&&isLive(a)).length;if(n&&!confirm(`${n} future booking${n>1?'s':''} at ${b.name} will stay on the calendar. Close it anyway?`))return;
  persistBranches();S.branchesCfg.list.find(x=>x.id===b.id).active=false;loadBranches();log('Branch closed',b.name);closeModal();toast('Branch closed. History is kept.');rerender()};
ACT.br_on=el=>{persistBranches();const b=S.branchesCfg.list.find(x=>x.id===el.dataset.id);b.active=true;loadBranches();log('Branch reopened',b.name);closeModal();toast('Branch reopened');rerender()};

const STAFF_SKILLS=[['cut','Cut & style'],['blow','Blow-dry / press'],['colour','Colour'],['braid','Braiding'],['nails','Nails'],['lash','Lashes & brows'],['skin','Skin & makeup']];
const STAFF_COLORS=['#B83A66','#D08A1E','#7B5CC4','#2F7FB8','#1E8F9A','#D2562E','#2E9A74','#8C6B4F','#5A6BD0','#A04F9A'];
const RATE_CATS=[['hair','Hair'],['colour','Colour'],['braids','Braids'],['nails','Nails'],['lash','Lashes'],['skin','Skin'],['retail','Retail']];
ACT.editstaff=el=>{
  const id=el.dataset.id,s=id?staffOf(id):null;
  const data={name:s?.name||'',title:s?.title||'',branch:s?.branch||(effBranch()!=='all'?effBranch():homeBranch()),emp:s?.emp||'employee',base:String(s?.base||0),phone:s?.phone||'',email:s?.email||'',bookable:s?s.bookable!==false:true,color:s?.color||STAFF_COLORS[S.staff.length%STAFF_COLORS.length]};
  STAFF_SKILLS.forEach(([k])=>data['k_'+k]=s?s.skills.includes(k):false);
  for(let w=0;w<7;w++)data['d'+w]=s?s.days.includes(w):(w>=1&&w<=5);
  RATE_CATS.forEach(([k])=>data['r_'+k]=String(Math.round(((s?.rates?.[k])??(k==='retail'?.1:.35))*100)));
  openModal({titleText:'Team member',data,
   title:()=>`<h2>${s?'Edit team member':'Add team member'}</h2>`,
   body:()=>{const d=ui.modal.data;return `<div class="fgrid">${field('Full name',`<input class="input" id="sm-n" data-m="name" value="${esc(d.name)}">`)}${field('Job title',`<input class="input" id="sm-t" data-m="title" value="${esc(d.title)}" placeholder="e.g. Senior Stylist">`)}${field('Branch',`<select class="select" id="sm-b" data-m="branch">${opts(BRANCHES.map(b=>[b.id,b.name]),d.branch)}</select>`)}${field('Employment',`<select class="select" id="sm-e" data-m="emp">${opts([['employee','Employee (PAYE, UIF, SDL)'],['contractor','Independent contractor']],d.emp)}</select>`)}${field('Monthly basic salary (R)',`<input type="number" min="0" class="input" id="sm-s" data-m="base" value="${d.base}" ${d.emp==='contractor'?'disabled':''}>`)}${field('Mobile',`<input class="input" id="sm-p" data-m="phone" value="${esc(d.phone)}">`)}${field('Email (optional)',`<input type="email" class="input" id="sm-m" data-m="email" value="${esc(d.email)}">`)}
   <div class="field full"><label>Skills (decides which services they can be booked for)</label><div class="row">${STAFF_SKILLS.map(([k,l])=>`<label class="row"><input type="checkbox" class="perm" data-m="k_${k}" ${d['k_'+k]?'checked':''}> ${l}</label>`).join('')}</div></div>
   <div class="field full"><label>Works on</label><div class="row">${[1,2,3,4,5,6,0].map(w=>`<label class="row"><input type="checkbox" class="perm" data-m="d${w}" ${d['d'+w]?'checked':''}> ${DAYS[w]}</label>`).join('')}</div></div>
   <div class="field full"><label>Commission % by category</label><div class="row">${RATE_CATS.map(([k,l])=>`<label class="row" for="sm-r-${k}">${l}<input type="number" min="0" max="100" class="input" style="width:64px" id="sm-r-${k}" data-m="r_${k}" value="${d['r_'+k]}"></label>`).join('')}</div></div>
   <div class="field full"><label class="row"><input type="checkbox" class="perm" data-m="bookable" ${d.bookable?'checked':''}> Appears on the calendar and can be booked</label></div></div>`},
   foot:()=>`${s&&s.active!==false?`<button class="btn bad" data-a="st_off" data-id="${s.id}" style="margin-right:auto">Remove from team</button>`:''}<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="st_ok" data-id="${id||''}">Save</button>`});
};
ACT.st_ok=el=>{
  const d=ui.modal.data,id=el.dataset.id;if(!d.name.trim()){toast('Name is required','bad');return}
  const days=[0,1,2,3,4,5,6].filter(w=>d['d'+w]);if(!days.length){toast('Pick at least one working day','bad');return}
  const skills=STAFF_SKILLS.map(x=>x[0]).filter(k=>d['k_'+k]);if(d.bookable&&!skills.length){toast('Pick at least one skill for a bookable team member','bad');return}
  const rates={};RATE_CATS.forEach(([k])=>rates[k]=clamp((+d['r_'+k]||0)/100,0,1));
  const v={name:d.name.trim(),title:d.title.trim(),branch:d.branch,emp:d.emp,base:d.emp==='contractor'?0:Math.max(0,+d.base||0),phone:d.phone.trim(),email:d.email.trim(),bookable:!!d.bookable,color:d.color,days,skills,rates};
  if(id){Object.assign(staffOf(id),v);log('Team member changed',v.name)}
  else{const n=Math.max(0,...S.staff.map(x=>+String(x.id).replace(/\D/g,'')||0))+1;S.staff.push({id:'st'+n,paye:0,active:true,...v});log('Team member added',v.name)}
  closeModal();toast('Team member saved');rerender()};
ACT.st_off=el=>{const s=staffOf(el.dataset.id);const n=S.appts.filter(a=>a.staffId===s.id&&a.date>=TODAY&&isLive(a)).length;
  if(n){toast(`${s.name.split(' ')[0]} has ${n} future booking${n>1?'s':''}. Move or cancel them first.`,'bad');return}
  if(S.staff.filter(x=>x.active!==false&&x.bookable&&x.id!==s.id).length<1){toast('Keep at least one bookable team member','bad');return}
  s.active=false;log('Team member removed',s.name);closeModal();toast('Removed from the team. Their history is kept.');rerender()};

/* ============ Business-type presets ============ */
const BIZ_PRESETS={
 hair:{name:'Hair salon',cats:['hair','colour','braids'],svc:[['Ladies cut & style','hair',60,350,'cut','chair'],['Blow-dry','hair',45,220,'blow','chair'],['Full colour','colour',150,950,'colour','chair'],['Highlights','colour',180,1400,'colour','chair'],['Braids','braids',240,900,'braid','chair'],['Treatment','hair',30,280,'blow','basin']]},
 barber:{name:'Barbershop',cats:['hair'],svc:[['Gents cut','hair',30,180,'cut','chair'],['Fade & beard','hair',45,260,'cut','chair'],['Beard trim','hair',20,110,'cut','chair'],['Kids cut','hair',30,140,'cut','chair']]},
 nails:{name:'Nail & beauty bar',cats:['nails','lash','skin'],svc:[['Manicure','nails',45,220,'nails','nail'],['Gel overlay','nails',75,380,'nails','nail'],['Pedicure','nails',60,280,'nails','nail'],['Lash lift','lash',60,420,'lash','room'],['Brow tint & shape','lash',30,200,'lash','room']]},
 spa:{name:'Day spa',cats:['skin'],svc:[['Express facial','skin',45,450,'skin','room'],['Deep-cleanse facial','skin',75,750,'skin','room'],['Swedish massage','skin',60,650,'skin','room'],['Makeup application','skin',45,500,'skin','room']]},
 multi:{name:'Multi-service salon',cats:['hair','colour','nails','lash','skin'],svc:[]},
};
ACT.bizpreset=el=>{const p=BIZ_PRESETS[el.dataset.k];if(!p)return;
  const add=p.svc.filter(x=>!S.services.some(s=>s.name.toLowerCase()===x[0].toLowerCase()));
  if(!confirm(`Switch to "${p.name}"?${add.length?`\n\nThis adds ${add.length} starter service${add.length>1?'s':''} you can edit afterwards. Nothing existing is changed or removed.`:'\n\nNo services are added; only the label is saved.'}`))return;
  const n0=Math.max(0,...S.services.map(s=>+String(s.id).replace(/\D/g,'')||0));
  add.forEach((x,i)=>S.services.push({id:'sv'+(n0+i+1),name:x[0],cat:x[1],dur:x[2],price:x[3],skill:x[4],res:x[5],active:true,addon:false,w:1,branches:BRANCHES.map(b=>b.id),uses:[]}));
  S.settings.bizType=el.dataset.k;log('Business type',p.name);toast(add.length?`${add.length} starter services added`:'Saved');rerender()};

/* ============ Online booking settings (the public page itself is server/public/book.html) ============ */
const ONL_DEFAULT={enabled:false,leadMin:120,daysAhead:60,text:'',svcIds:null};
const onl=()=>({...ONL_DEFAULT,...(S.settings.online||{})});
function suOnline(){
  const o=onl(),ed=can('editSettings');
  if(API.on&&API.slug===undefined){API.slug=null;apiFetch('GET','/api/tenant').then(r=>{API.slug=r.ok?r.data.slug:'';if(ui.view==='setup')renderMain()})}
  const url=API.on&&API.slug?location.origin+'/book/'+API.slug:'';
  const bookable=S.services.filter(s=>s.active!==false&&!s.addon),sel=o.svcIds&&o.svcIds.length?new Set(o.svcIds):null;
  return `<div class="grid g-3-2">${card('Online booking page',`<div class="stack">
   <label class="row"><input type="checkbox" class="perm" data-a-toggle="onl_en" ${o.enabled?'checked':''} ${ed?'':'disabled'}> <b>Let clients book online</b></label>
   ${API.on?(url?`<div class="field"><label for="onl-slug">Your booking address</label><div class="row nw"><span class="muted sm">${esc(location.origin)}/book/</span><input class="input mono" id="onl-slug" value="${esc(API.slug)}" ${ed?'':'disabled'}>${ed?'<button class="btn" data-a="slug_save">Save</button>':''}</div></div><div class="field"><label for="onl-url">Your booking link</label><div class="row nw"><input class="input mono" id="onl-url" readonly value="${esc(url)}"><button class="btn" data-a="copy" data-text="${esc(url)}" data-msg="Link copied">Copy</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open</a></div><small class="muted">Put this link on Instagram, Google Business Profile and your WhatsApp status. Clients sign in to see their bookings at <span class="mono">${esc(location.origin+'/account/'+API.slug)}</span>.</small></div>`:'<p class="sm muted">Loading your link…</p>'):callout('The public page is served by the backend. Run the server (see README) and your link appears here. In this demo, preview the client experience under Bookings &amp; Calendar → Online booking.','','info')}
   <div class="fgrid">${field('Earliest booking from now',`<select class="select" id="onl-lead" data-a-change="onl_set" data-k="leadMin" ${ed?'':'disabled'}>${opts([[60,'1 hour'],[120,'2 hours'],[240,'4 hours'],[720,'12 hours'],[1440,'1 day']],o.leadMin)}</select>`)}${field('How far ahead',`<select class="select" id="onl-days" data-a-change="onl_set" data-k="daysAhead" ${ed?'':'disabled'}>${opts([[14,'2 weeks'],[30,'1 month'],[60,'2 months'],[90,'3 months'],[180,'6 months']],o.daysAhead)}</select>`)}</div>
   ${field('Message shown at the top (optional)',`<textarea class="input" id="onl-txt" rows="3" maxlength="300" data-a-toggle="onl_txt" ${ed?'':'disabled'}>${esc(o.text)}</textarea>`)}
   ${callout(`Bookings that need a deposit (${Math.round(S.settings.depositPct*100)}% from ${R(S.settings.depositMinPrice)}) are held as <b>unpaid</b> and a task appears for reception to collect the deposit. Once your card provider is connected, clients will pay on the page.`,'','info')}</div>`,{sub:'Clients see live availability from your calendar and cannot double-book anyone'})}
   ${card('Services offered online',`<div class="stack"><label class="row"><input type="checkbox" class="perm" data-a-toggle="onl_all" ${sel?'':'checked'} ${ed?'':'disabled'}> <b>All bookable services</b></label>${bookable.map(s=>`<label class="row"><input type="checkbox" class="perm" data-a-toggle="onl_svc" data-id="${s.id}" ${!sel||sel.has(s.id)?'checked':''} ${ed&&sel?'':'disabled'}> ${esc(s.name)} <span class="muted xs">${s.dur} min · ${R(s.price)}</span></label>`).join('')}</div>`,{sub:'Untick “All” to choose'})}</div>`;
}
ACT.onl_en=el=>{S.settings.online={...onl(),enabled:el.checked};log('Online booking',el.checked?'switched on':'switched off');toast(el.checked?'Online booking is on':'Online booking is off');renderMain()};
ACT.onl_set=el=>{S.settings.online={...onl(),[el.dataset.k]:+el.value};log('Online booking settings',el.dataset.k);toast('Saved')};
ACT.onl_txt=el=>{S.settings.online={...onl(),text:el.value.slice(0,300)};toast('Saved')};
ACT.onl_all=el=>{S.settings.online={...onl(),svcIds:el.checked?null:S.services.filter(s=>s.active!==false&&!s.addon).map(s=>s.id)};log('Online services',el.checked?'all':'custom');renderMain()};
ACT.onl_svc=el=>{const o=onl(),cur=new Set(o.svcIds||[]);el.checked?cur.add(el.dataset.id):cur.delete(el.dataset.id);if(!cur.size){toast('Keep at least one service online','bad');return renderMain()}S.settings.online={...o,svcIds:[...cur]};toast('Saved')};

/* ============ WhatsApp: shared BeautyBusiness number, or the salon's own number ============ */
const WAS={cfg:undefined};
function waCard(){
  if(!API.on||!['owner','manager'].includes(ui.role))return '';
  if(WAS.cfg===undefined){WAS.cfg=null;apiFetch('GET','/api/whatsapp/config').then(r=>{WAS.cfg=r.ok?r.data:{error:true};if(ui.view==='setup')renderMain()})}
  const c=WAS.cfg,ed=ui.role==='owner';
  if(!c)return `<div style="margin-bottom:14px">${card('WhatsApp','<p class="sm muted">Loading…</p>')}</div>`;
  if(c.error)return '';
  const own=c.mode==='own',st=c.status;
  return `<div style="margin-bottom:14px">${card('WhatsApp messages to your clients',`<div class="stack">
   <div class="row">${own?(st==='connected'?pill('Sending from your own number'+(c.display?': '+esc(c.display):''),'good'):pill('Your WhatsApp connection needs attention','bad')):pill(c.platformReady?'Sending from the shared BeautyBusiness number':'WhatsApp is not connected yet','warn')}${own&&st==='connected'&&c.verifiedName?`<span class="xs muted">${esc(c.verifiedName)}${c.nameStatus?' · name '+esc(String(c.nameStatus).toLowerCase().replace(/_/g,' ')):''}${c.quality?' · quality '+esc(String(c.quality).toLowerCase()):''}</span>`:''}</div>
   ${own&&st!=='connected'?`<div class="callout bad" style="margin:0">${ico('info')}<div class="sm"><b>Messages are not being sent.</b> ${esc(c.lastError||'')} Paste a fresh access token below and test the connection again. Messages will <b>not</b> go out from any other number meanwhile; failed ones appear in your message log.</div></div>`:''}
   <p class="sm muted" style="margin:0">Reminders, confirmations, birthday and aftercare messages go out from <b>your own verified WhatsApp Business number</b>: your clients see your salon, Meta bills you directly, and it does not use your plan's message allowance. Messages are only sent to clients who gave WhatsApp consent, are never sent twice, and any that fail are kept in your message log.${c.platformReady?' Until you connect your number, BeautyBusiness\'s shared number is used.':''}</p>
   ${ed?`<div class="row">${own?`${c.platformReady?'<button class="btn" data-a="wa_mode" data-m="platform">Use the shared number</button>':''}`:`<button class="btn pri" data-a="wa_mode" data-m="own"${st==='connected'?'':' disabled'}>Use my own number</button>`}</div>
   <details${st==='connected'||c.hasToken?' open':''}><summary class="sm"><b>Connect your own WhatsApp Business number</b> ${st==='connected'?pill('Connection tested','good'):st==='failed'?pill('Test failed','bad'):c.hasToken?pill('Not tested yet','warn'):''}</summary>
   <ol class="sm" style="margin:10px 0 12px 18px;padding:0;display:grid;gap:6px"><li>In Meta Business Suite create and verify your business, then add a number to the <b>WhatsApp Business Platform</b> (Cloud API). The number can't be in the normal WhatsApp app.</li>
   <li>Create a message template (category <b>Utility</b>) named <span class="mono">${esc(c.template)}</span> with exactly this text, then wait for Meta to approve it:<br><span class="mono" style="user-select:all">${esc(c.templateText)}</span></li>
   <li>Copy the <b>Phone number ID</b>, a permanent <b>access token</b> (create a System User token) and your Meta app's <b>App secret</b>, and paste them below.</li>
   <li>In your Meta app → WhatsApp → Configuration, set the <b>Callback URL</b> and <b>Verify token</b> below, and subscribe to <b>messages</b>. Replies from clients then arrive in your inbox.</li></ol>
   <div class="fgrid">${field('Phone number ID',`<input class="input" id="wa-ph" inputmode="numeric" autocomplete="off" value="${esc(c.phoneId||'')}" placeholder="e.g. 109876543210">`)}${field('Access token',`<input class="input" id="wa-tk" type="password" autocomplete="off" placeholder="${c.hasToken?'Saved. Leave blank to keep':'Paste the token'}">`)}${field('App secret',`<input class="input" id="wa-sc" type="password" autocomplete="off" placeholder="${c.hasSecret?'Saved. Leave blank to keep':'From your Meta app settings'}">`)}${field('Template name',`<input class="input" id="wa-tp" autocomplete="off" value="${esc(c.template)}">`)}${field('Template language',`<input class="input" id="wa-lg" autocomplete="off" value="${esc(c.lang)}" placeholder="en">`)}</div>
   <div class="row" style="margin-top:10px"><button class="btn pri" data-a="wa_save">Save</button><button class="btn" data-a="wa_test"${c.hasToken?'':' disabled'}>Test connection</button>${c.hasToken?'<button class="btn" data-a="wa_clear">Remove</button>':''}</div>
   ${c.lastError&&st!=='connected'?`<div class="callout bad" style="margin:10px 0 0">${ico('info')}<div class="sm">${esc(c.lastError)}</div></div>`:''}
   <div class="stack" style="margin-top:12px"><div class="kv"><span class="muted">Callback URL</span><span class="mono sm" style="user-select:all;word-break:break-all">${esc(c.webhookUrl||'Set BB_PUBLIC_URL and your booking address first')}</span></div><div class="kv"><span class="muted">Verify token</span><span class="mono sm" style="user-select:all">${esc(c.verifyToken)}</span></div></div></details>`:''}
   </div>`)}</div>`;
}
const waBody=()=>{const g=id=>($('#'+id)||{}).value||'';return {phoneId:g('wa-ph').trim(),token:g('wa-tk').trim()||'__keep__',appSecret:g('wa-sc').trim()||'__keep__',template:g('wa-tp').trim(),lang:g('wa-lg').trim()}};
ACT.wa_save=async()=>{const r=await apiFetch('PUT','/api/whatsapp/config',waBody());if(!r.ok)return toast(r.data.error||'Could not save','bad');WAS.cfg=r.data;toast('Saved. Now test the connection.');renderMain()};
ACT.wa_test=async()=>{const r=await apiFetch('POST','/api/whatsapp/test',{});if(r.ok){WAS.cfg=r.data.config;toast('Connected to '+(r.data.display||'WhatsApp'))}else{toast(r.data.error||'Test failed','bad');WAS.cfg=undefined}renderMain()};
ACT.wa_mode=async el=>{const r=await apiFetch('POST','/api/whatsapp/mode',{mode:el.dataset.m});if(!r.ok)return toast(r.data.error||'Could not change','bad');WAS.cfg=r.data;toast(el.dataset.m==='own'?'WhatsApp now sends from your own number':'WhatsApp now sends from the shared number');renderMain()};
ACT.wa_clear=async()=>{if(!confirm('Remove your WhatsApp details? Messages will use the shared number.'))return;const r=await apiFetch('DELETE','/api/whatsapp/config');if(r.ok){WAS.cfg=r.data;toast('Removed');renderMain()}};

/* ============ PayFast settings (owner) and booking-page address ============ */
const PFS={cfg:undefined,busy:false};
function pfCard(){
  if(!API.on)return '';
  if(PFS.cfg===undefined){PFS.cfg=null;apiFetch('GET','/api/payfast/config').then(r=>{PFS.cfg=r.ok?r.data:{error:true};if(ui.view==='setup')renderMain()})}
  const c=PFS.cfg,ed=ui.role==='owner';
  if(!c)return card('Card payments (PayFast)','<p class="sm muted">Loading…</p>');
  if(c.error)return card('Card payments (PayFast)','<p class="sm muted">Only the owner and managers can see this.</p>');
  return `<div style="margin-bottom:14px">${card('Card payments (PayFast)',`<div class="stack">
   <div class="row">${pill(c.configured?(c.sandbox?'Connected: test mode':'Connected: live'):(c.mode==='simulated'?'Offline test mode':'Not connected'),c.configured&&!c.sandbox?'good':'warn')}<span class="xs muted">${c.source==='environment'?'Using server settings':c.source==='business'?'Saved for this business':''}</span></div>
   <p class="sm muted" style="margin:0">Clients pay deposits online and staff send payment links at the till. Money goes straight to your PayFast account. Use <b>Test mode</b> with your sandbox details first.</p>
   ${ed?`<div class="fgrid">${field('Merchant ID',`<input class="input" id="pf-id" data-m="pfid" inputmode="numeric" value="${esc(c.merchantId||'')}" placeholder="e.g. 10000100">`)}${field('Merchant key',`<input class="input" id="pf-key" type="password" autocomplete="off" placeholder="${c.configured?'Saved. Leave blank to keep':'From your PayFast account'}">`)}${field('Passphrase (must match PayFast → Settings → Security)',`<input class="input" id="pf-ph" type="password" autocomplete="off" placeholder="${c.hasPassphrase?'Saved. Leave blank to keep':'Recommended'}">`)}${field('Mode',`<select class="select" id="pf-mode"><option value="sandbox" ${c.sandbox!==false?'selected':''}>Test mode (sandbox, no real money)</option><option value="live" ${c.sandbox===false?'selected':''}>Live (real money)</option></select>`)}</div>
   <div class="row"><button class="btn pri" data-a="pf_save">Save PayFast settings</button>${c.source==='business'?'<button class="btn" data-a="pf_clear">Remove</button>':''}</div>`:''}
   <div class="callout info" style="margin:0">${ico('info')}<div class="sm">In PayFast, switch <b>ITN</b> on and set the notify address to <span class="mono">${esc(c.notifyUrl)}</span>. ${c.httpsOk?'':'PayFast can only reach a public <b>https</b> address, so card payments will not complete from localhost.'} Key and passphrase are stored encrypted and never shown again.</div></div></div>`)}</div>`;
}
ACT.pf_save=async()=>{const b={merchantId:$('#pf-id').value.trim(),merchantKey:$('#pf-key').value.trim(),mode:$('#pf-mode').value};const ph=$('#pf-ph').value;b.passphrase=ph===''?'__keep__':ph;
  if(b.mode==='live'&&!confirm('Switch to LIVE? Real cards will be charged. Make sure you tested in sandbox first.'))return;
  const r=await apiFetch('PUT','/api/payfast/config',b);if(!r.ok){toast(r.data.error||'Could not save','bad');return}PFS.cfg=r.data;toast('PayFast settings saved');renderMain()};
ACT.pf_clear=async()=>{if(!confirm('Remove the saved PayFast details for this business?'))return;const r=await apiFetch('DELETE','/api/payfast/config');if(r.ok){PFS.cfg=r.data;toast('Removed');renderMain()}};
ACT.slug_save=async()=>{const v=($('#onl-slug').value||'').trim().toLowerCase();const r=await apiFetch('PUT','/api/tenant',{slug:v});if(!r.ok){toast(r.data.error||'Could not save','bad');return}API.slug=r.data.slug;toast('Booking address saved');renderMain()};
