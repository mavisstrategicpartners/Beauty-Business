/* ============ packages (prepaid bundles) & memberships (recurring) ============
   Accounting:
   - Package sold:      Dr bank/cash  Cr 2250 Unearned revenue (net)  Cr 2100 VAT output   (VAT is due on payment)
   - Credit redeemed:   Dr 2250       Cr 4000 Service revenue          (value per session = net price paid / sessions)
   - Credit expired:    Dr 2250       Cr 4300 Package breakage income
   - Membership billed: Dr bank/1100  Cr 4200 Membership revenue       Cr 2100 VAT output
*/
const addMonthsDate=(s,n)=>{const [y,m,d]=s.split('-').map(Number);const last=new Date(y,m-1+n+1,0).getDate();return ds(new Date(y,m-1+n,Math.min(d,last)))};
const pkgDefOf=id=>S.pkgDefs.find(p=>p.id===id), memDefOf=id=>S.memDefs.find(m=>m.id===id);
const vatRateNow=()=>S.settings.vatOn?S.settings.vatRate:0;
const pkgLeft=p=>p.sessions-p.used;
const pkgRemainingValue=p=>r2(p.paidNet-sum(p.uses,u=>u.value));
const clientPkgs=(clientId,onlyActive=true)=>S.pkgs.filter(p=>p.clientId===clientId&&(!onlyActive||p.status==='active'));
const memberOf=clientId=>S.members.find(m=>m.clientId===clientId&&(m.status==='active'));
/* Why a credit can't be used (null = fine). `pending` = credits already placed on the same ticket. */
function pkgCreditProblem(p,svcId,clientId,date,pending=0){
  if(!p)return 'Package not found';
  if(p.clientId!==clientId)return 'This package belongs to a different client';
  if(p.status!=='active')return `Package is ${p.status}`;
  if(p.expires&&date>p.expires)return 'Package has expired';
  if(p.used+pending>=p.sessions)return 'No sessions left on this package';
  if(p.svcIds.length&&!p.svcIds.includes(svcId))return 'This package does not cover that service';
  return null;
}
const eligiblePkgs=(clientId,svcId,date,pendingMap={})=>clientPkgs(clientId).filter(p=>!pkgCreditProblem(p,svcId,clientId,date,pendingMap[p.id]||0));
function activateSoldLines(inv,t){
  for(const l of inv.lines){
    if(l.kind==='pkg'){
      const d=pkgDefOf(l.id);
      for(let k=0;k<l.qty;k++)S.pkgs.push({id:nextId('PK',4),clientId:inv.clientId,defId:d.id,name:d.name,sessions:d.sessions,used:0,svcIds:[...d.svcIds],paidNet:r2(l.net/l.qty),valuePer:l.net/l.qty/d.sessions,bought:inv.date,expires:d.validDays?addD(inv.date,d.validDays):'',status:'active',invNo:inv.no,uses:[]});
    }else if(l.kind==='mem'){
      const d=memDefOf(l.id);
      S.members.push({id:nextId('MB',4),clientId:inv.clientId,defId:d.id,name:d.name,fee:d.fee,discPct:d.discPct,start:inv.date,nextBill:addMonthsDate(inv.date,1),status:'active',pay:d.autoCard?'card':'invoice',history:[{date:inv.date,inv:inv.no,amt:l.total,ok:true}],failures:0,branch:inv.branch});
    }else if(l.credit){
      const p=S.pkgs.find(x=>x.id===l.credit);p.used+=l.qty;p.uses.push({date:inv.date,inv:inv.no,svc:l.name,qty:l.qty,value:l.rev});
      if(p.used>=p.sessions)p.status='used';
    }
  }
}
/* Unused sessions on expired packages move from unearned revenue to breakage income. */
function expirePackages(date=TODAY){
  const out=[];
  for(const p of S.pkgs){if(p.status!=='active'||!p.expires||p.expires>=date)continue;
    const val=pkgRemainingValue(p);
    if(val>0)post(date,`Package expired – ${p.name} (${p.id}), ${pkgLeft(p)} unused`,[{a:'2250',dr:val},{a:'4300',cr:val}],'package',p.id,'');
    p.status='expired';p.expiredOn=date;out.push({p,val});
  }
  if(out.length)log('Packages expired',`${out.length} package${out.length>1?'s':''} · ${R2(sum(out,x=>x.val))} to breakage income`);
  return out;
}
/* Simulated card-on-file gateway: ~1 in 9 charges declines, deterministically so tests are repeatable. */
function simulateCharge(key){let h=0;for(const c of key)h=(h*31+c.charCodeAt(0))>>>0;return h%9!==0}
function runMembershipBilling(date=TODAY){
  const res={billed:0,paid:0,failed:0,amount:0};
  for(const m of S.members){
    if(m.status!=='active'&&m.status!=='past_due')continue;
    while(m.nextBill<=date&&(m.status==='active'||m.status==='past_due')){
      const st=practitioners(m.branch)[0]||S.staff[0];
      const ok=m.pay==='card'&&simulateCharge(m.id+m.nextBill);
      const t={key:'mb',branch:m.branch,clientId:m.clientId,staffId:st.id,lines:[{kind:'mem',id:m.defId,name:m.name+' – '+monthLbl(monthOf(m.nextBill)),qty:1,price:m.fee,cat:'member'}],discPct:0,redeemPts:0,tip:0,dep:0,pays:ok?[{m:'card',amt:m.fee}]:[]};
      const inv=createInvoice(t,{date:m.nextBill,noStock:true});
      m.history.push({date:m.nextBill,inv:inv.no,amt:inv.total,ok:!!ok});
      res.billed++;res.amount+=inv.total;
      if(ok){res.paid++;m.failures=0;if(m.status==='past_due')m.status='active'}
      else if(m.pay==='card'){res.failed++;m.failures++;if(m.failures>=2)m.status='past_due'}
      m.nextBill=addMonthsDate(m.nextBill,1);
    }
  }
  if(res.billed)log('Membership billing run',`${res.billed} invoices · ${R2(res.amount)} · ${res.failed} card decline${res.failed===1?'':'s'}`);
  return res;
}
function setMemberStatus(m,status){m.status=status;log('Membership '+status,`${clientOf(m.clientId)?.name} · ${m.name}`)}
/* Control totals: ledger liability must equal the value of unused sessions on active packages. */
const packageLiabilityBook=()=>balance('2250');
const packageLiabilityCalc=()=>r2(sum(S.pkgs.filter(p=>p.status==='active'),pkgRemainingValue));

/* ---------- POS helpers ---------- */
const memberPctOf=t=>{const m=t.clientId?memberOf(t.clientId):null;return m?m.discPct:0};
ACT.tk_addpkg=el=>{if(!el.value)return;const d=getDraft(ui.sel.ticket);if(!d.clientId){toast('Pick the client first. Packages belong to a client.','bad');return}
  const p=pkgDefOf(el.value);d.lines.push({kind:'pkg',id:p.id,name:p.name,qty:1,price:p.price,cat:'member'});d.pays=[];renderMain()};
ACT.tk_addmem=el=>{if(!el.value)return;const d=getDraft(ui.sel.ticket);if(!d.clientId){toast('Pick the client first.','bad');return}
  if(memberOf(d.clientId)||d.lines.some(l=>l.kind==='mem')){toast('This client already has a membership.','bad');return}
  const m=memDefOf(el.value);d.lines.push({kind:'mem',id:m.id,name:m.name+' – first month',qty:1,price:m.fee,cat:'member'});d.pays=[];renderMain()};
ACT.tk_usecredit=el=>{const d=getDraft(ui.sel.ticket),i=+el.dataset.i,l=d.lines[i],p=S.pkgs.find(x=>x.id===el.dataset.p);
  const pend={};d.lines.forEach(x=>{if(x.credit)pend[x.credit]=(pend[x.credit]||0)+x.qty});
  const why=pkgCreditProblem(p,l.id,d.clientId,TODAY,pend[p.id]||0);if(why){toast(why,'bad');return}
  l.listPrice=l.price;l.price=0;l.credit=p.id;d.pays=[];renderMain()};
ACT.tk_unusecredit=el=>{const d=getDraft(ui.sel.ticket),l=d.lines[+el.dataset.i];l.price=l.listPrice;delete l.credit;delete l.listPrice;d.pays=[];renderMain()};
function posPackagePanel(d){
  if(!d.clientId)return '';
  const c=clientOf(d.clientId),mem=memberOf(d.clientId),pend={};d.lines.forEach(x=>{if(x.credit)pend[x.credit]=(pend[x.credit]||0)+x.qty});
  const rows=[];
  d.lines.forEach((l,i)=>{if(l.kind!=='svc')return;
    if(l.credit){rows.push(`<div class="kv sm"><span>${pill('Package credit','acc')} ${esc(l.name)}</span><button class="btn sm ghost" data-a="tk_unusecredit" data-i="${i}">Pay normally</button></div>`);return}
    for(const p of eligiblePkgs(d.clientId,l.id,TODAY,pend))rows.push(`<div class="kv sm"><span>${esc(l.name)} · <b>${pkgLeft(p)-(pend[p.id]||0)}</b> left on ${esc(p.name)}</span><button class="btn sm" data-a="tk_usecredit" data-i="${i}" data-p="${p.id}">Use 1 credit</button></div>`)});
  if(!rows.length&&!mem)return '';
  return `<div class="divider"></div><div class="lbl" style="margin-bottom:6px">Packages & membership</div>${mem?`<div class="sm" style="margin-bottom:6px">${pill('Member','good')} ${esc(mem.name)} · ${mem.discPct}% off services applied</div>`:''}${rows.join('')}`;
}

/* ============ view ============ */
function viewPackages(){
  const t=tabOf('pk','overview');
  const act=S.pkgs.filter(p=>p.status==='active'),mems=S.members.filter(m=>m.status==='active'||m.status==='past_due');
  return pageH('Packages & Memberships','Prepaid bundles and monthly membership plans. Revenue is recognised as credits are used.',can('packagesManage')?`${btn('New package','pk_newdef',{i:'plus'})}${btn('New membership plan','mb_newdef',{c:'pri',i:'plus'})}`:'')
   +tabs('pk',[['overview','Overview'],['pkgs',`Client packages (${act.length})`],['mems',`Members (${mems.length})`],['defs','Plans & prices']],t)
   +`<div style="height:12px"></div>`+({overview:pkOverview,pkgs:pkPackages,mems:pkMembers,defs:pkDefs}[t])();
}
function pkOverview(){
  const act=S.pkgs.filter(p=>p.status==='active'),mems=S.members.filter(m=>m.status==='active'),pd=S.members.filter(m=>m.status==='past_due');
  const liab=packageLiabilityBook(),calc=packageLiabilityCalc(),mrr=sum(mems,m=>m.fee),soon=act.filter(p=>p.expires&&p.expires<=addD(TODAY,30));
  const due=S.members.filter(m=>m.status==='active'&&m.nextBill<=addD(TODAY,7));
  return `<div class="grid g4" style="margin-bottom:14px">${kpi('Unearned package revenue',R(liab),'<span class="muted">owed to clients in services</span>')}${kpi('Active packages',String(act.length),`<span class="muted">${sum(act,pkgLeft)} sessions left</span>`)}${kpi('Active members',String(mems.length),`<span class="${pd.length?'down':'muted'}">${pd.length} past due</span>`)}${kpi('Monthly recurring (incl. VAT)',R(mrr),'<span class="muted">membership fees</span>')}</div>
  <div class="grid g2">${card('Needs attention',`${soon.length?soon.map(p=>`<div class="list-i"><div class="grow"><b>${esc(clientOf(p.clientId)?.name)}</b><span class="xs muted">${esc(p.name)} · ${pkgLeft(p)} left · expires ${lblD(p.expires)}</span></div>${pill('Expiring','warn')}</div>`).join(''):''}${pd.map(m=>`<div class="list-i"><div class="grow"><b>${esc(clientOf(m.clientId)?.name)}</b><span class="xs muted">${esc(m.name)} · ${m.failures} failed charges</span></div>${pill('Past due','bad')}</div>`).join('')}${!soon.length&&!pd.length?empty('Nothing needs attention.'):''}`)}
  ${card('Billing run',`<p class="sm muted" style="margin-top:0">${due.length} membership${due.length===1?'':'s'} due in the next 7 days. Card members are charged automatically; others get an invoice on account. Declined cards stay on the invoice and retry on the next run.</p><div class="row">${btn('Run billing for today','mb_run',{c:'pri',i:'refresh',dis:!can('packagesManage')})}${btn('Expire old packages','pk_expire',{dis:!can('packagesManage')})}</div><div class="divider"></div><div class="kv sm"><span class="muted">Ledger liability (2250)</span><span class="num">${R2(liab)}</span></div><div class="kv sm"><span class="muted">Value of unused sessions</span><span class="num">${R2(calc)}</span></div><div class="kv sm"><span class="muted">Difference</span><span class="num ${Math.abs(liab-calc)<.05?'up':'down'}">${R2(liab-calc)}</span></div>`)}</div>`;
}
function pkPackages(){
  const f=ui.f.pks||'active';
  const l=S.pkgs.filter(p=>f==='all'||p.status===f).sort((a,b)=>b.bought.localeCompare(a.bought));
  return `<div class="row" style="margin-bottom:12px">${seg('pks',[['active','Active'],['used','Used up'],['expired','Expired'],['refunded','Refunded'],['all','All']],f)}</div>`+card('',l.length?`<div class="tbl-wrap"><table><thead><tr><th>Client</th><th>Package</th><th class="num">Used</th><th>Bought</th><th>Expires</th><th>Status</th><th class="num">Unused value</th></tr></thead><tbody>${l.map(p=>`<tr><td><a href="#" data-a="openclient" data-id="${p.clientId}">${esc(clientOf(p.clientId)?.name||'')}</a></td><td>${esc(p.name)}</td><td class="num">${p.used} / ${p.sessions}</td><td>${lblD(p.bought)}</td><td>${p.expires?lblD(p.expires):'No expiry'}</td><td>${pill(p.status,p.status==='active'?'good':p.status==='expired'?'warn':'')}</td><td class="num">${p.status==='active'?R2(pkgRemainingValue(p)):'–'}</td></tr>`).join('')}</tbody></table></div>`:empty('No packages here.'),{flush:true});
}
function pkMembers(){
  const l=[...S.members].sort((a,b)=>a.status.localeCompare(b.status));
  return card('',l.length?`<div class="tbl-wrap"><table><thead><tr><th>Client</th><th>Plan</th><th class="num">Fee / month</th><th>Next bill</th><th>Pays by</th><th>Status</th><th></th></tr></thead><tbody>${l.map(m=>`<tr><td><a href="#" data-a="openclient" data-id="${m.clientId}">${esc(clientOf(m.clientId)?.name||'')}</a></td><td>${esc(m.name)}<div class="xs muted">${m.discPct}% off services</div></td><td class="num">${R2(m.fee)}</td><td>${m.status==='cancelled'?'–':lblD(m.nextBill)}</td><td>${m.pay==='card'?'Card on file':'Invoice'}</td><td>${pill(m.status.replace('_',' '),m.status==='active'?'good':m.status==='past_due'?'bad':'')}</td><td class="num">${can('packagesManage')?(m.status==='cancelled'?'':`${m.status==='paused'?btn('Resume','mb_set',{c:'sm',d:{id:m.id,s:'active'}}):btn('Pause','mb_set',{c:'sm',d:{id:m.id,s:'paused'}})} ${btn('Cancel','mb_set',{c:'sm bad',d:{id:m.id,s:'cancelled'}})}`):''}</td></tr>`).join('')}</tbody></table></div>`:empty('No members yet. Sell a membership at checkout.'),{flush:true});
}
function pkDefs(){
  return `<div class="grid g2">${card('Packages',S.pkgDefs.map(p=>`<div class="list-i"><div class="grow"><b>${esc(p.name)}</b><span class="xs muted">${p.sessions} sessions · ${p.svcIds.length?p.svcIds.map(i=>svcOf(i)?.name).join(', '):'any service'} · ${p.validDays?p.validDays+' days':'no expiry'}</span></div><b class="num">${R(p.price)}</b>${p.active?'':pill('Off')}${can('packagesManage')?btn('Edit','pk_editdef',{c:'sm ghost',d:{id:p.id}}):''}</div>`).join(''))}
  ${card('Membership plans',S.memDefs.map(m=>`<div class="list-i"><div class="grow"><b>${esc(m.name)}</b><span class="xs muted">${m.discPct}% off services · ${m.autoCard?'card on file':'invoiced monthly'}</span></div><b class="num">${R(m.fee)}/mo</b>${m.active?'':pill('Off')}${can('packagesManage')?btn('Edit','mb_editdef',{c:'sm ghost',d:{id:m.id}}):''}</div>`).join(''))}</div>`;
}
ACT.mb_run=()=>{const r=runMembershipBilling(TODAY);toast(r.billed?`${r.billed} invoices raised · ${r.paid} paid by card · ${r.failed} declined`:'Nothing due today');rerender()};
ACT.pk_expire=()=>{const r=expirePackages(TODAY);toast(r.length?`${r.length} package${r.length>1?'s':''} expired. ${R2(sum(r,x=>x.val))} moved to breakage income.`:'No packages to expire');rerender()};
ACT.mb_set=el=>{const m=S.members.find(x=>x.id===el.dataset.id);setMemberStatus(m,el.dataset.s);rerender()};
function defModal(kind,id){
  const isP=kind==='pkg',cur=id?(isP?pkgDefOf(id):memDefOf(id)):null;
  const d=isP?{name:cur?.name||'',price:String(cur?.price||''),sessions:String(cur?.sessions||5),validDays:String(cur?.validDays??180),svc:cur?.svcIds[0]||'',active:cur?cur.active:true}
            :{name:cur?.name||'',price:String(cur?.fee||''),discPct:String(cur?.discPct||10),autoCard:cur?cur.autoCard:true,active:cur?cur.active:true};
  openModal({size:'sm',titleText:isP?'Package':'Membership plan',data:d,title:()=>`<h2>${cur?'Edit':'New'} ${isP?'package':'membership plan'}</h2>`,
   body:()=>{const x=ui.modal.data;return `<div class="stack">${field('Name',`<input class="input" id="pd-n" data-m="name" value="${esc(x.name)}">`)}${field(isP?'Price incl. VAT (R)':'Monthly fee incl. VAT (R)',`<input type="number" min="0" class="input" id="pd-p" data-m="price" value="${esc(x.price)}">`)}
    ${isP?field('Sessions',`<input type="number" min="1" class="input" id="pd-s" data-m="sessions" value="${esc(x.sessions)}">`)+field('Valid for (days, 0 = no expiry)',`<input type="number" min="0" class="input" id="pd-v" data-m="validDays" value="${esc(x.validDays)}">`)+field('Service covered',`<select class="select" id="pd-sv" data-m="svc"><option value="">Any service</option>${opts(S.services.map(s=>[s.id,s.name]),x.svc)}</select>`)
    :field('Discount on services (%)',`<input type="number" min="0" max="50" class="input" id="pd-d" data-m="discPct" value="${esc(x.discPct)}">`)+field('Billing',`<select class="select" id="pd-c" data-m="autoCard">${opts([[true,'Card on file (auto-charge)'],[false,'Invoice monthly']],x.autoCard)}</select>`)}
    ${field('Status',`<select class="select" id="pd-a" data-m="active">${opts([[true,'On sale'],[false,'Off']],x.active)}</select>`)}</div>`},
   foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="pd_save" data-k="${kind}" data-id="${id||''}">Save</button>`})
}
ACT.pk_newdef=()=>defModal('pkg');ACT.pk_editdef=el=>defModal('pkg',el.dataset.id);ACT.mb_newdef=()=>defModal('mem');ACT.mb_editdef=el=>defModal('mem',el.dataset.id);
ACT.pd_save=el=>{const x=ui.modal.data,isP=el.dataset.k==='pkg',id=el.dataset.id;
  if(!x.name.trim()||!(+x.price>0)){toast('Add a name and a price','bad');return}
  const act=x.active===true||x.active==='true';
  if(isP){const o={name:x.name.trim(),price:+x.price,sessions:Math.max(1,+x.sessions|0),validDays:Math.max(0,+x.validDays|0),svcIds:x.svc?[x.svc]:[],active:act};
    if(id)Object.assign(pkgDefOf(id),o);else S.pkgDefs.push({id:nextId('PD',3),...o})}
  else{const o={name:x.name.trim(),fee:+x.price,discPct:Math.min(50,Math.max(0,+x.discPct||0)),autoCard:x.autoCard===true||x.autoCard==='true',active:act};
    if(id)Object.assign(memDefOf(id),o);else S.memDefs.push({id:nextId('MD',3),...o})}
  log('Package/membership plan saved',x.name);closeModal();toast('Saved');rerender()};
