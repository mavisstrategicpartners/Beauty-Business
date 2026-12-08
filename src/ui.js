/* ============ UI runtime ============ */
const ui={role:'owner',view:'dashboard',branch:'all',date:TODAY,modal:null,f:{},calMode:'day',tab:{},sel:{},ob:{step:0}};
const ACT={};
let _store=null;try{_store=window.localStorage}catch(e){}
const pref=(k,v)=>{try{if(v===undefined)return _store&&_store.getItem('bb.'+k);_store&&_store.setItem('bb.'+k,v)}catch(e){}return null};
const can=a=>(ACTIONS[a]||[]).includes(ui.role);
const allowed=v=>(S.perms[ui.role]||[]).includes(v);
const lockedBranch=()=>(ui.role==='reception'||ui.role==='stylist')?((API.on&&API.user&&API.user.branch)||homeBranch()):null;
const effBranch=()=>lockedBranch()||ui.branch;
const brLabel=()=>effBranch()==='all'?'All branches':brOf(effBranch()).name;
const me=()=>ROLES[ui.role];
const myStaff=()=>ui.role==='stylist'?staffOf((API.on&&API.user&&API.user.staffId)||'st1'):null;

/* ---- html helpers ---- */
const pill=(t,c='')=>`<span class="pill ${c}">${t}</span>`;
const statusPill=s=>pill(STATUS[s].l,STATUS[s].c);
const lumOf=(hex)=>{const c=[0,2,4].map(i=>parseInt(hex.substr(1+i,2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const darkenForWhite=(hex)=>{if(!/^#[0-9a-f]{6}$/i.test(hex||''))return hex;let h=hex,k=0;while(1.05/(lumOf(h)+.05)<4.6&&k++<20){h='#'+[1,3,5].map(i=>Math.round(parseInt(h.substr(i,2),16)*.93).toString(16).padStart(2,'0')).join('')}return h};
const onColor=()=>'#fff';
const av=(name,color,cls='')=>`<span class="avatar ${cls}" style="--c:${darkenForWhite(color)||'var(--accent)'}${(!color||String(color).startsWith('var('))?';color:var(--accent-fg)':''}">${esc(initials(name))}</span>`;
const stAv=(st,cls='')=>av(st.name,st.color,cls);
const kpi=(l,v,d,sub,drill)=>`<div class="card kpi"${drill?` ${drill} title="Select to see the records behind this figure"`:''}><span class="l">${l}</span><span class="v">${v}</span><span class="d">${d||''}${sub?`<span class="muted">${sub}</span>`:''}</span></div>`;
const delta=(cur,prev,inv)=>{if(!prev)return '';const p=(cur-prev)/prev*100;const good=inv?p<=0:p>=0;return `<span class="${good?'up':'down'}">${p>=0?'▲':'▼'} ${Math.abs(p).toFixed(0)}%</span>`};
const card=(title,body,o={})=>`<section class="card ${o.cls||''}"><div class="card-h"><div><h3>${title}</h3>${o.sub?`<small>${o.sub}</small>`:''}</div>${o.right||''}</div><div class="card-b ${o.flush?'flush':''}">${body}</div></section>`;
const pageH=(t,sub,right)=>`<div class="page-h"><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="row">${right||''}</div></div>`;
const btn=(label,act,o={})=>`<button class="btn ${o.c||''}" data-a="${act}" ${Object.entries(o.d||{}).map(([k,v])=>`data-${k}="${esc(v)}"`).join(' ')} ${o.dis?'disabled':''}>${o.i?ico(o.i):''}${label}</button>`;
const callout=(t,c='',i='info')=>`<div class="callout ${c}">${ico(i)}<div>${t}</div></div>`;
const field=(label,inner,cls='')=>{const m=/\bid="([^"]+)"/.exec(inner);return `<div class="field ${cls}"><label${m?` for="${m[1]}"`:''}>${label}</label>${inner}</div>`};
const opts=(arr,sel)=>arr.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(sel)?'selected':''}>${esc(l)}</option>`).join('');
const tabs=(key,items,cur)=>`<div class="tabs" role="tablist">${items.map(([id,l])=>`<button role="tab" aria-selected="${cur===id}" tabindex="${cur===id||!items.some(x=>x[0]===cur)&&id===items[0][0]?0:-1}" class="${cur===id?'on':''}" data-a="tab" data-k="${key}" data-v="${id}">${l}</button>`).join('')}</div>`;
const seg=(key,items,cur)=>`<div class="seg" role="group">${items.map(([id,l])=>`<button aria-pressed="${cur===id}" class="${cur===id?'on':''}" data-a="seg" data-k="${key}" data-v="${id}">${l}</button>`).join('')}</div>`;
const empty=(t)=>`<div class="empty">${t}</div>`;
const sw=(checked,attrs)=>`<label class="sw"><input type="checkbox" ${checked?'checked':''} ${attrs}><span></span></label>`;
const tabOf=(k,d)=>ui.tab[k]||d;
const greeting=()=>{const h=Math.floor(CLOCK/60);return h<12?'Good morning':h<17?'Good afternoon':'Good evening'};

/* ---- charts ---- */
let _cid=0;
function lineChart({labels,series,h=210,fmt=Rk,tickEvery}){
  const W=700,H=h,pl=44,pr=12,pt=12,pb=26,iw=W-pl-pr,ih=H-pt-pb;
  const all=series.flatMap(s=>s.values),max=Math.max(1,...all)*1.1,n=labels.length;
  const x=i=>pl+(n<2?iw/2:i*iw/(n-1)), y=v=>pt+ih-(v/max)*ih;
  const nice=(()=>{const raw=max/4,p=Math.pow(10,Math.floor(Math.log10(raw))),m=raw/p;return (m<=1?1:m<=2?2:m<=5?5:10)*p})();
  let g='',t=0;for(let v=0;v<=max;v+=nice){g+=`<line x1="${pl}" x2="${W-pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1" ${v?'stroke-dasharray="3 4"':''}/><text x="${pl-8}" y="${y(v)+4}" text-anchor="end">${fmt(v)}</text>`;if(++t>8)break}
  const ev=tickEvery||Math.ceil(n/7);
  let xl='';labels.forEach((l,i)=>{if(i%ev===0||i===n-1)xl+=`<text x="${x(i)}" y="${H-6}" text-anchor="middle">${l}</text>`});
  let body='';
  series.forEach((s,si)=>{
    const id='lg'+(++_cid), pts=s.values.map((v,i)=>[x(i),y(v)]);
    const d=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
    if(si===0&&series.length===1)body+=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${s.color}" stop-opacity=".28"/><stop offset="100%" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${x(n-1)} ${y(0)} L${x(0)} ${y(0)} Z" fill="url(#${id})"/>`;
    body+=`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" ${s.dash?'stroke-dasharray="5 5"':''}/>`;
    const lp=pts[pts.length-1];body+=`<circle cx="${lp[0]}" cy="${lp[1]}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`;
  });
  let hov='';const bw=iw/Math.max(1,n);
  labels.forEach((l,i)=>{const tip=`${l}: `+series.map(s=>(series.length>1?s.name+' ':'')+fmt(s.values[i])).join(' · ');hov+=`<rect x="${x(i)-bw/2}" y="${pt}" width="${bw}" height="${ih}" fill="transparent" data-tip="${esc(tip)}"/>`});
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">${g}${xl}${body}${hov}</svg>`;
}
function hbars(rows,fmt=R,max){
  max=max||Math.max(1,...rows.map(r=>r.v));
  return rows.map(r=>`<div class="list-i" style="padding:7px 0"><div style="width:34%;min-width:90px;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(r.l)}">${r.drill?`<button class="linkbtn" ${r.drill}>${r.l}</button>`:r.l}</div><div class="bar" style="flex:1;height:9px"><i style="width:${Math.max(2,r.v/max*100)}%;background:${r.c||'var(--accent)'}"></i></div><div class="num sm" style="width:74px;text-align:right;font-weight:600">${fmt(r.v)}</div></div>`).join('');
}
function spark(values,color='var(--accent)',w=90,h=26){
  const max=Math.max(1,...values),n=values.length,pts=values.map((v,i)=>[i*(w-4)/(n-1)+2,h-3-(v/max)*(h-6)]);
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts[n-1][0]}" cy="${pts[n-1][1]}" r="2.6" fill="${color}"/></svg>`;
}
function donut(items,size=150){
  const tot=sum(items,i=>i.v)||1,r=size/2-10,c=2*Math.PI*r;let off=0;
  const seg=items.map(i=>{const len=i.v/tot*c;const s=`<circle r="${r}" cx="${size/2}" cy="${size/2}" fill="none" stroke="${i.c}" stroke-width="18" stroke-dasharray="${Math.max(0,len-2)} ${c-Math.max(0,len-2)}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size/2} ${size/2})" data-tip="${esc(i.l+': '+R(i.v)+' ('+Math.round(i.v/tot*100)+'%)')}"/>`;off+=len;return s}).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Donut chart"><circle r="${r}" cx="${size/2}" cy="${size/2}" fill="none" stroke="var(--line-2)" stroke-width="18"/>${seg}</svg>`;
}

/* ---- toast, modal ---- */
function toast(msg,kind=''){
  const el=document.createElement('div');el.className='toast '+kind;el.setAttribute('role',kind==='bad'?'alert':'status');el.innerHTML=(kind==='bad'?ico('alert'):ico('check')).replace('<svg','<svg width="16" height="16"')+esc(msg);
  $('#toasts').appendChild(el);setTimeout(()=>el.remove(),kind==='bad'?4800:3000);
}
function keepFocus(root,fn){
  const a=document.activeElement;let id=null,s=null,e=null;
  if(a&&root.contains(a)&&a.id){id=a.id;try{s=a.selectionStart;e=a.selectionEnd}catch(x){}}
  fn();
  if(id){const n=document.getElementById(id);if(n){n.focus({preventScroll:true});try{if(s!=null)n.setSelectionRange(s,e)}catch(x){}}}
}
let _ret=null;
function openModal(m){if(!ui.modal)_ret=document.activeElement;ui.modal=m;renderModal();if(!m._f){m._f=1;const d=document.querySelector('#modal-root .modal');const f=d&&(d.querySelector('.modal-b input:not([type=hidden]):not([disabled]),.modal-b select,.modal-b textarea')||d.querySelector('.modal-f .btn.pri,.modal-b .btn')||d.querySelector('[data-a=close]'));if(f)f.focus({preventScroll:true})}}
function closeModal(){ui.modal=null;$('#modal-root').innerHTML='';document.body.style.overflow='';const r=_ret;_ret=null;if(r&&r.isConnected&&r!==document.body)try{r.focus({preventScroll:true})}catch(e){}}
function renderModal(){
  const root=$('#modal-root'),m=ui.modal;if(!m){root.innerHTML='';return}
  keepFocus(root,()=>{
    const sc=root.querySelector('.modal-b');const top=sc?sc.scrollTop:0;
    root.innerHTML=`<div class="scrim ${m.side?'side':''}" data-scrim><div class="modal ${m.size||''}" role="dialog" aria-modal="true" aria-label="${esc(m.titleText||'')}"><div class="modal-h"><div style="min-width:0">${m.title()}</div><button class="icon-btn" data-a="close" aria-label="Close">${ico('x')}</button></div><div class="modal-b">${m.body()}</div>${m.foot?`<div class="modal-f">${m.foot()}</div>`:''}</div></div>`;
    const nb=root.querySelector('.modal-b');if(nb)nb.scrollTop=top;
  });
}
function rerender(){renderMain();renderRail();if(ui.modal)renderModal()}

/* ---- shell ---- */
function renderRail(){
  const groups={};VIEWS.forEach(v=>{if(allowed(v.id))(groups[v.grp]=groups[v.grp]||[]).push(v)});
  const al=alerts();const badge=id=>{const n=sum(al.filter(a=>a.view===id),a=>a.cnt);return n&&['calendar','stock','checkout','care','accounting','staff'].includes(id)&&ui.role!=='stylist'?`<span class="badge">${n}</span>`:''};
  $('#rail').innerHTML=`<div class="brand"><div class="logo">B</div><div><b>BeautyBusiness</b><small>${esc(S.settings.salon)}</small></div></div><div class="show-m stack" style="padding:0 6px 8px;gap:8px"><select class="select" id="role-sw-m" data-a-change="role" aria-label="View as role">${Object.entries(ROLES).map(([k,r])=>`<option value="${k}" ${ui.role===k?'selected':''}>View as: ${r.name}</option>`).join('')}</select><select class="select" id="br-sw-m" data-a-change="branch" aria-label="Branch" ${lockedBranch()||ui.role==='admin'?'disabled':''}>${opts([['all','All branches'],...BRANCHES.map(b=>[b.id,b.name])],lockedBranch()||ui.branch)}</select></div><nav class="nav" aria-label="Main">${Object.entries(groups).map(([g,vs])=>`<div class="nav-h">${g}</div>${vs.map(v=>`<a href="#${v.id}" class="${ui.view===v.id?'on':''}" data-a="nav" data-v="${v.id}">${ico(v.icon)}<span>${v.name}</span>${badge(v.id)}</a>`).join('')}`).join('')}</nav><div class="rail-foot"><div>Demo workspace · sample data</div><div style="margin-top:4px">${lblD(TODAY)} · ${tm(CLOCK)}</div></div>`;
}
function renderTop(){
  const al=alerts();const lb=lockedBranch();
  $('#top').innerHTML=`<button class="icon-btn hamb" data-a="navtoggle" aria-label="Menu">${ico('menu')}</button>
  <div class="search grow">${ico('search')}<input id="gs" type="search" placeholder="Search clients, invoices, bookings…" autocomplete="off" value="${esc(ui.f.gs||'')}" data-f="gs" data-norender="1"><div id="gsr"></div></div>
  ${API.on?`<span class="muted xs hide-m" id="syncstate" data-s="saved" role="status" style="min-width:72px">Saved</span><span class="grow"></span>`:''}<div class="field hide-m" style="min-width:150px;${API.on?'display:none':''}"><select class="select" id="role-sw" data-a-change="role" aria-label="View as role" title="Demo: switch role to see what each person sees">${Object.entries(ROLES).map(([k,r])=>`<option value="${k}" ${ui.role===k?'selected':''}>View as: ${r.name}</option>`).join('')}</select></div>
  <select class="select hide-m" id="br-sw" data-a-change="branch" aria-label="Branch" style="width:auto" ${lb||ui.role==='admin'?'disabled':''}>${opts([['all','All branches'],...BRANCHES.map(b=>[b.id,b.name])],lb||ui.branch)}</select>
  <button class="icon-btn" data-a="alerts" aria-label="Alerts">${ico('bell')}${al.length&&ui.role!=='admin'?'<span class="dot"></span>':''}</button>
  <button class="icon-btn" data-a="theme" aria-label="Toggle theme">${ico(curTheme()==='dark'?'sun':'moon')}</button>
  ${API.on?`<button class="btn hide-m" data-a="sec_open">Security</button><button class="icon-btn show-m" data-a="sec_open" aria-label="Security">${ico('shield')}</button>`:''}<button class="btn hide-m" data-a="logout" title="Signed in as ${esc(me().who)}">${av(me().who,'var(--accent)','sm')}Sign out</button><button class="icon-btn show-m" data-a="logout" aria-label="Sign out">${ico('lock')}</button>`;
  keepFocus($('#top'),()=>{});
}
function curTheme(){const t=document.documentElement.getAttribute('data-theme');if(t)return t;return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}
function renderMain(){
  const root=$('#main');
  if(!allowed(ui.view)){ui.view=S.perms[ui.role][0]||'dashboard'}
  const v=VIEWMAP[ui.view];
  keepFocus(root,()=>{
    const y=window.scrollY;
    let h='';try{h=(typeof subBanner==='function'?subBanner():'')+((typeof planLock==='function'&&planLock(ui.view))?upsell(planLock(ui.view)):v())}catch(e){console.error(e);h=`<div class="card"><div class="card-b"><b>Something went wrong rendering this view.</b><pre class="mono">${esc(e.stack||e)}</pre></div></div>`}
    root.innerHTML=h;
    if(ui._keepScroll){window.scrollTo(0,y)}
  });
  ui._keepScroll=false;
}
function go(view,extra){ui.view=view;if(extra)Object.assign(ui,extra);if(location.hash!=='#'+view)history.replaceState(null,'','#'+view);document.body.classList.remove('nav-open');renderRail();renderMain();window.scrollTo(0,0)}

/* ---- events ---- */
document.addEventListener('click',e=>{
  const sc=e.target.closest('[data-scrim]');
  if(sc&&e.target===sc){closeModal();return}
  const el=e.target.closest('[data-a]');
  if(el){
    if(el.tagName==='A')e.preventDefault();
    const fn=ACT[el.dataset.a];if(fn){ui._keepScroll=true;fn(el,e)}else console.warn('No action',el.dataset.a);return;
  }
  const gs=e.target.closest('.search');if(!gs){const r=$('#gsr');if(r&&r.innerHTML){r.innerHTML=''}}
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.f!==undefined){ui.f[el.dataset.f]=el.type==='checkbox'?el.checked:el.value;if(el.dataset.f==='gs'){globalSearch();return}if(!el.dataset.norender){ui._keepScroll=true;renderMain()}}
  if(el.dataset.m!==undefined&&ui.modal){const d=ui.modal.data;d[el.dataset.m]=el.type==='checkbox'?el.checked:el.value;if(ui.modal.onchange)ui.modal.onchange(el.dataset.m,d,el);if(!ui.modal.still)renderModal()}
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.aChange){ACT[el.dataset.aChange](el,e);return}
  if(el.dataset.aToggle){ACT[el.dataset.aToggle](el,e)}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Tab'&&ui.modal){const d=document.querySelector('#modal-root .modal');if(d){const f=[...d.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(x=>x.offsetParent!==null);if(f.length){const a=document.activeElement,i=f.indexOf(a);if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&(i===f.length-1||i<0)){e.preventDefault();f[0].focus()}}}}
  const tg=e.target;
  if((e.key==='Enter'||e.key===' ')&&tg&&tg.dataset&&tg.dataset.a&&!/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY|LABEL)$/.test(tg.tagName)){e.preventDefault();tg.click()}
  if((e.key==='ArrowRight'||e.key==='ArrowLeft'||e.key==='Home'||e.key==='End')&&tg&&tg.getAttribute&&tg.getAttribute('role')==='tab'){const tabs=[...tg.parentElement.querySelectorAll('[role=tab]')],i=tabs.indexOf(tg);let n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;e.preventDefault();tabs[n].focus();tabs[n].click();setTimeout(()=>{const k=document.querySelector('[role=tab][aria-selected=true]');k&&k.focus()},30)}
  if(e.key==='Escape'){if(ui.modal)closeModal();else{const r=$('#gsr');if(r)r.innerHTML=''}}
  if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){e.preventDefault();const g=$('#gs');if(g)g.focus()}
});
const tipEl=document.createElement('div');tipEl.className='tip';tipEl.hidden=true;
document.addEventListener('mouseover',e=>{const t=e.target.closest('[data-tip]');if(!t){tipEl.hidden=true;return}tipEl.textContent=t.dataset.tip;tipEl.hidden=false});
document.addEventListener('mousemove',e=>{if(!tipEl.hidden){tipEl.style.left=Math.min(innerWidth-tipEl.offsetWidth-8,e.clientX+12)+'px';tipEl.style.top=(e.clientY+16)+'px'}});

ACT.nav=el=>go(el.dataset.v);
ACT.navtoggle=()=>document.body.classList.toggle('nav-open');
ACT.close=()=>closeModal();
ACT.tab=el=>{ui.tab[el.dataset.k]=el.dataset.v;renderMain()};
ACT.seg=el=>{ui.f[el.dataset.k]=el.dataset.v;renderMain()};
ACT.role=el=>{ui.role=el.value;pref('role',ui.role);if(ui.role==='stylist'||ui.role==='reception')ui.branch=homeBranch();
  const first=S.perms[ui.role][0];if(!allowed(ui.view))ui.view=first;
  closeModal();renderTop();renderRail();renderMain();history.replaceState(null,'','#'+ui.view);window.scrollTo(0,0);toast(`Viewing as ${me().name} (${me().who})`)};
ACT.branch=el=>{ui.branch=el.value;rerender()};
ACT.theme=()=>{const n=curTheme()==='dark'?'light':'dark';document.documentElement.setAttribute('data-theme',n);pref('theme',n);renderTop()};
ACT.alerts=()=>{const al=alerts();openModal({size:'sm',titleText:'Needs attention',title:()=>`<h2>Needs attention</h2><small class="muted">${me().name}</small>`,body:()=>al.length?al.map(a=>`<div class="list-i"><span class="pill ${a.sev}">${a.cnt}</span><div class="grow">${a.text}</div>${allowed(a.view)?`<button class="btn sm" data-a="alertgo" data-v="${a.view}">Open</button>`:''}</div>`).join(''):empty('You are all caught up.')})};
ACT.alertgo=el=>{closeModal();go(el.dataset.v)};
ACT.copy=el=>copyText(el.dataset.text||'',el.dataset.msg);
function copyText(txt,msg){
  const done=()=>toast(msg||'Copied to clipboard');
  const fallback=()=>{const ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(e){}ta.remove();done()};
  try{navigator.clipboard.writeText(txt).then(done,fallback)}catch(e){fallback()}
}
function globalSearch(){
  const q=(ui.f.gs||'').trim().toLowerCase(),r=$('#gsr');
  if(q.length<2){r.innerHTML='';return}
  const cl=S.clients.filter(c=>c.name.toLowerCase().includes(q)||c.phone.replace(/\s/g,'').includes(q.replace(/\s/g,''))).slice(0,5);
  const inv=S.invoices.filter(i=>i.no.toLowerCase().includes(q)||(clientOf(i.clientId)?.name||'').toLowerCase().includes(q)).slice(-5).reverse();
  const ap=S.appts.filter(a=>a.date>=TODAY&&a.type!=='block'&&(clientOf(a.clientId)?.name||'').toLowerCase().includes(q)&&isLive(a)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,4);
  let h='';
  if(allowed('clients')&&cl.length)h+=`<h5>Clients</h5>`+cl.map(c=>`<div class="sr" data-a="gsclient" data-id="${c.id}">${av(c.name,'var(--accent)','sm')}<div><b>${esc(c.name)}</b><div class="xs muted">${esc(c.phone)}</div></div></div>`).join('');
  if(allowed('calendar')&&ap.length)h+=`<h5>Upcoming bookings</h5>`+ap.map(a=>`<div class="sr" data-a="gsappt" data-id="${a.id}">${ico('cal')}<div><b>${esc(clientOf(a.clientId).name)}</b><div class="xs muted">${lblD(a.date)} ${tm(a.start)} · ${esc(apptLines(a).map(s=>s.name)[0]||'')}</div></div></div>`).join('');
  if(allowed('checkout')&&inv.length)h+=`<h5>Invoices</h5>`+inv.map(i=>`<div class="sr" data-a="gsinv" data-id="${i.id}">${ico('receipt')}<div><b>${i.no}</b><div class="xs muted">${esc(clientOf(i.clientId)?.name||'Walk-in')} · ${R(i.total)}</div></div></div>`).join('');
  r.innerHTML=h?`<div class="search-res">${h}</div>`:`<div class="search-res"><div class="empty">No matches for “${esc(q)}”</div></div>`;
}
ACT.gsclient=el=>{$('#gsr').innerHTML='';ui.f.gs='';$('#gs').value='';openClient(el.dataset.id)};
ACT.gsappt=el=>{$('#gsr').innerHTML='';const a=apptOf(el.dataset.id);ui.date=a.date;ui.f.gs='';$('#gs').value='';go('calendar');openAppt(a.id)};
ACT.gsinv=el=>{$('#gsr').innerHTML='';ui.f.gs='';$('#gs').value='';openInvoice(el.dataset.id)};

/* ---- accessibility safety net: give every control a name and every scrolling area keyboard access ---- */
function a11yName(el){
  if(el.getAttribute('aria-label')||el.getAttribute('aria-labelledby')||el.type==='hidden'||el.type==='submit'||el.type==='button')return;
  if(el.id&&document.querySelector('label[for="'+CSS.escape(el.id)+'"]'))return;const wl=el.closest('label');if(wl&&wl.textContent.trim())return;
  const fld=el.closest('.field'),lab=fld&&fld.querySelector('label');
  if(lab&&lab.textContent.trim()){if(el.id&&!lab.htmlFor&&fld.querySelectorAll('input,select,textarea').length===1)lab.htmlFor=el.id;else el.setAttribute('aria-label',lab.textContent.trim());return}
  let t=el.getAttribute('placeholder')||el.getAttribute('title')||'';
  const td=el.closest('td,th');
  if(!t&&td){const tr=td.parentElement,idx=[...tr.children].indexOf(td),tbl=td.closest('table'),th=tbl&&tbl.querySelectorAll('thead th')[idx],first=tr.children[0]!==td?tr.children[0].textContent.trim().replace(/\s+/g,' ').slice(0,40):'';t=[first,th&&th.textContent.trim()].filter(Boolean).join(' – ')}
  if(!t){const row=el.closest('.row,.list-i,.kv,.chips,div');const prev=row&&(row.querySelector('.lbl,b,label,span'));t=prev?prev.textContent.trim().slice(0,50):''}
  if(!t)t=(el.dataset.k||el.dataset.f||el.id||el.name||'Field').replace(/[-_]/g,' ');
  el.setAttribute('aria-label',t);
}
function a11yFix(root){
  root.querySelectorAll('input,select,textarea').forEach(a11yName);
  root.querySelectorAll('[data-a]:not(button):not(a):not(input):not(select):not(textarea):not(label):not(summary):not([tabindex]):not([data-a=colclick]):not(:has(button,a[href],input,select,textarea))').forEach(el=>{el.setAttribute('tabindex','0');if(!el.getAttribute('role'))el.setAttribute('role','button');if(!el.getAttribute('aria-label')&&!el.textContent.trim())el.setAttribute('aria-label','Open')});
  root.querySelectorAll('.cal,.tbl-wrap,[style*="overflow-x:auto"],[style*="overflow:auto"]').forEach(el=>{
    if(el.hasAttribute('tabindex')||(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1))return;
    const h=el.closest('.card')&&el.closest('.card').querySelector('h3');el.setAttribute('tabindex','0');el.setAttribute('role','region');el.setAttribute('aria-label',(h?h.textContent.trim():el.classList.contains('cal')?'Calendar':'Scrollable table')+' (scrollable)')});
}
{let q=false;new MutationObserver(()=>{if(q)return;q=true;requestAnimationFrame(()=>{q=false;a11yFix(document.body)})}).observe(document.body,{childList:true,subtree:true});}
