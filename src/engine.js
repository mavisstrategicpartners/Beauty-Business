/* ============ state + business engine ============ */
let S={}; // filled by seed()
const svcOf=id=>S.services.find(s=>s.id===id), staffOf=id=>S.staff.find(s=>s.id===id), clientOf=id=>S.clients.find(c=>c.id===id), stockOf=id=>S.stock.find(s=>s.id===id);
const invOf=id=>S.invoices.find(i=>i.id===id), apptOf=id=>S.appts.find(a=>a.id===id);
const nextId=(k,w=0)=>{S.seq[k]=(API.on&&!S._seeding&&API.token)?apiSeq(k):(S.seq[k]||0)+1;return k+(w?String(S.seq[k]).padStart(w,'0'):S.seq[k])};
const priceFor=(svc,branch)=>Math.round(svc.price*(brOf(branch)?.priceAdj||1)/5)*5;
const practitioners=b=>S.staff.filter(s=>s.bookable&&s.active!==false&&(!b||b==='all'||s.branch===b));
const apptLines=a=>(a.lines||[]).map(l=>svcOf(l.svcId)).filter(Boolean);
const apptDur=a=>a.type==='block'?a.dur:sum(apptLines(a),s=>s.dur);
const apptPrice=a=>sum(apptLines(a),s=>priceFor(s,a.branch));
const apptEnd=a=>a.start+a.dur;
const depositFor=total=>total>=S.settings.depositMinPrice?Math.round(total*S.settings.depositPct/10)*10:0;
const isLive=a=>a.status!=='cancelled'&&a.status!=='no_show';
function log(action,detail){ if(S._seeding)return; if(API.on){API.events.push({action,detail});S.audit.unshift({ts:Date.now(),who:ROLES[ui.role].who,role:ROLES[ui.role].name,action,detail});if(S.audit.length>300)S.audit.length=300;return} S.audit.unshift({ts:Date.now(),who:ROLES[ui.role].who,role:ROLES[ui.role].name,action,detail}); if(S.audit.length>300)S.audit.length=300 }

/* ---- availability ---- */
const openHours=(branch,date)=>brOf(branch).open[dow(date)]||null;
function onLeave(staffId,date){return S.leaves.find(l=>l.staffId===staffId&&l.status==='approved'&&date>=l.from&&date<=l.to)}
function shiftFor(st,date){
  if(!st||!st.days.includes(dow(date)))return null;
  const h=openHours(st.branch,date); if(!h)return null;
  if(onLeave(st.id,date))return null;
  return h;
}
const apptsOn=(date,branch)=>S.appts.filter(a=>a.date===date&&(!branch||branch==='all'||a.branch===branch));
function findConflict(a,ignoreId){
  const br=brOf(a.branch), end=a.start+a.dur, st=staffOf(a.staffId);
  const h=openHours(a.branch,a.date);
  if(!h)return {kind:'closed',msg:`${br.name} is closed on ${FULLDAYS[dow(a.date)]}s.`};
  if(a.start<h[0]||end>h[1])return {kind:'hours',msg:`Outside trading hours (${tm(h[0])}–${tm(h[1])}) at ${br.name}.`};
  if(!st)return {kind:'staff',msg:'Choose a practitioner.'};
  if(onLeave(st.id,a.date))return {kind:'leave',msg:`${st.name} is on approved leave on ${lblD(a.date)}.`};
  if(!st.days.includes(dow(a.date)))return {kind:'roster',msg:`${st.name} is not rostered on ${FULLDAYS[dow(a.date)]}s.`};
  if(a.type!=='block'){
    for(const l of a.lines||[]){const s=svcOf(l.svcId); if(s&&!s.addon&&!st.skills.includes(s.skill))return {kind:'skill',msg:`${st.name} is not skilled for ${s.name}.`};
      if(s&&!s.branches.includes(a.branch))return {kind:'branch',msg:`${s.name} is not offered at ${br.name}.`}}
  }
  const same=S.appts.filter(x=>x.id!==ignoreId&&x.date===a.date&&isLive(x));
  const clash=same.find(x=>x.staffId===a.staffId&&x.start<end&&apptEnd(x)>a.start);
  if(clash){const c=clash.type==='block'?clash.title:(clientOf(clash.clientId)?.name||'another client');return {kind:'double',msg:`${st.name} is already booked ${tm(clash.start)}–${tm(apptEnd(clash))} (${c}).`,with:clash}}
  if(a.clientId&&a.type!=='block'){const cc=same.find(x=>x.clientId===a.clientId&&x.start<end&&apptEnd(x)>a.start);
    if(cc)return {kind:'client',msg:`${clientOf(a.clientId).name} already has an appointment ${tm(cc.start)}–${tm(apptEnd(cc))}.`,with:cc}}
  if(a.type!=='block'){
    const need={};for(const l of apptLines(a)){need[l.res]=1}
    for(const r of Object.keys(need)){const cap=br.cap[r];
      const used=same.filter(x=>x.branch===a.branch&&x.type!=='block'&&x.start<end&&apptEnd(x)>a.start&&apptLines(x).some(s=>s.res===r)).length;
      if(used>=cap)return {kind:'resource',msg:`All ${cap} ${RES[r].toLowerCase()}${cap>1?'s are':' is'} in use at ${br.name} for that time.`}}
  }
  return null;
}
function freeSlots(date,branch,staffId,svcIds,ignoreId){
  const out=[],h=openHours(branch,date);if(!h)return out;
  const stf=staffId&&staffId!=='any'?[staffOf(staffId)]:practitioners(branch);
  const lines=svcIds.map(id=>({svcId:id}));
  const dur=sum(svcIds,id=>svcOf(id).dur);
  for(let t=h[0];t+dur<=h[1];t+=15){
    if(date===TODAY&&t<CLOCK+15)continue;
    for(const s of stf){
      const a={branch,date,start:t,dur,staffId:s.id,lines,status:'booked'};
      if(!findConflict(a,ignoreId)){out.push({t,staffId:s.id});if(staffId==='any'||!staffId)break; else break}
    }
  }
  return out;
}
function nextAvailable(branch,staffId,svcIds,fromDate){
  for(let i=0;i<21;i++){const d=addD(fromDate,i);const f=freeSlots(d,branch,staffId,svcIds);if(f.length)return {date:d,...f[0]}}
  return null;
}
function createAppt(d){
  const a={id:nextId('A',0),type:'appt',status:'booked',src:'phone',notes:'',depositPaid:false,depositDue:0,created:Date.now(),...d};
  a.id='A'+String(S.seq.A).padStart(5,'0');
  if(a.type!=='block'){a.dur=a.dur||apptDur(a);if(a.depositDue==null)a.depositDue=depositFor(apptPrice(a))}
  const c=findConflict(a); if(c)return {error:c};
  S.appts.push(a);return {appt:a};
}
function moveAppt(a,date,start,staffId){
  const t={...a,date,start,staffId:staffId||a.staffId};const c=findConflict(t,a.id);
  if(c)return {error:c};a.date=date;a.start=start;a.staffId=t.staffId;if(a.status==='booked'&&false)a.status='confirmed';return {ok:1};
}

/* ---- ledger ---- */
function post(date,memo,lines,src,ref,branch){
  lines=lines.filter(l=>(l.dr||0)||(l.cr||0)).map(l=>({...l,dr:r2(l.dr||0),cr:r2(l.cr||0)}));
  const dr=r2(sum(lines,l=>l.dr)),cr=r2(sum(lines,l=>l.cr));
  if(Math.abs(dr-cr)>0.005)throw new Error(`Journal out of balance: Dr ${dr} ≠ Cr ${cr} (${memo})`);
  const j={id:nextId('J',5),date,memo,lines,src:src||'manual',ref:ref||'',branch:branch||''};
  j.id='J'+String(S.seq.J).padStart(5,'0');
  S.journals.push(j);return j;
}
function balance(code,o={}){
  let d=0,c=0;
  for(const j of S.journals){ if(o.from&&j.date<o.from)continue; if(o.to&&j.date>o.to)continue; if(o.branch&&o.branch!=='all'&&j.branch&&j.branch!==o.branch)continue;
    for(const l of j.lines)if(l.a===code){d+=l.dr;c+=l.cr}}
  return isDebitNormal(acctType(code))?r2(d-c):r2(c-d);
}
const sumType=(types,o)=>r2(sum(ACCTS.filter(a=>types.includes(a[2])),a=>balance(a[0],o)));
const trialBalance=()=>{let d=0,c=0;for(const j of S.journals)for(const l of j.lines){d+=l.dr;c+=l.cr}return {dr:r2(d),cr:r2(c)}};

/* ---- checkout / invoices ---- */
const payAcct=m=>m==='cash'?'1010':m==='voucher'?'2200':'1000';
function ticketTotals(t){
  const gross=r2(sum(t.lines,l=>l.price*l.qty));
  const memDisc=memberPctOf(t)?r2(sum(t.lines.filter(l=>l.kind==='svc'&&!l.credit),l=>l.price*l.qty)*memberPctOf(t)/100):0;
  let disc=t.discPct?r2(gross*t.discPct/100):0; disc=r2(disc+(t.discAmt||0)+memDisc);
  const redeem=r2((t.redeemPts||0)/100*S.settings.redeemPer100);
  disc=Math.min(gross,r2(disc+redeem));
  const total=r2(gross-disc);
  const rate=S.settings.vatOn?S.settings.vatRate:0;
  const vat=r2(total*rate/(1+rate));
  const dep=Math.min(t.dep||0,total);
  const paidNow=r2(sum(t.pays||[],p=>p.amt));
  const tip=t.tip||0;
  const due=r2(total-dep+tip-paidNow);
  return {gross,disc,memDisc,redeem,total,vat,net:r2(total-vat),dep,tip,paidNow,due};
}
function svcCost(svc){return r2(sum(svc.uses||[],([sid,q])=>(stockOf(sid)?.cost||0)*q))}
const lrev=l=>l.rev??l.net;
function createInvoice(t,o={}){
  const date=o.date||TODAY, tt=ticketTotals(t), rate=S.settings.vatOn?S.settings.vatRate:0;
  if(t.lines.some(l=>l.kind==='pkg'||l.kind==='mem')&&!t.clientId)throw new Error('Choose a client before selling a package or membership');
  const pend={};
  for(const l of t.lines)if(l.credit){const p=S.pkgs.find(x=>x.id===l.credit),why=pkgCreditProblem(p,l.id,t.clientId,date,pend[l.credit]||0);if(why)throw new Error(why);pend[l.credit]=(pend[l.credit]||0)+l.qty}
  const base=r2(tt.gross-tt.memDisc), factor=base>0?tt.total/base:0;
  let lines=t.lines.map(l=>{const g=r2(l.price*l.qty),md=(l.kind==='svc'&&!l.credit&&memberPctOf(t))?r2(g*memberPctOf(t)/100):0;const tot=r2((g-md)*factor);const vat=r2(tot*rate/(1+rate));
    return {kind:l.kind,id:l.id,name:l.name,qty:l.qty,gross:g,total:tot,vat,net:r2(tot-vat),cat:l.cat,credit:l.credit||undefined,cost:l.kind==='retail'?r2((stockOf(l.id)?.cost||0)*l.qty):(l.kind==='svc'?r2(svcCost(svcOf(l.id)||{})*l.qty):0)}});
  const fix=r2(tt.total-sum(lines,l=>l.total)); if(lines.length&&fix){const l=lines[lines.length-1];l.total=r2(l.total+fix);l.vat=r2(l.total*rate/(1+rate));l.net=r2(l.total-l.vat)}
  // recognised revenue: sold packages are deferred; redeemed credits recognise the prepaid value
  const taken={};
  for(const l of lines){if(l.kind==='pkg'){l.rev=0;continue}
    if(!l.credit){l.rev=l.net;continue}
    const p=S.pkgs.find(x=>x.id===l.credit),before=taken[p.id]||{q:0,v:0};
    const rem=r2(pkgRemainingValue(p)-before.v), last=(p.used+before.q+l.qty)>=p.sessions;
    l.rev=last?rem:r2(p.valuePer*l.qty);taken[p.id]={q:before.q+l.qty,v:r2(before.v+l.rev)}}
  const vatT=r2(sum(lines,l=>l.vat)), netT=r2(sum(lines,l=>l.net)), revT=r2(sum(lines,lrev));
  const paidSvc=r2(sum(t.pays,p=>p.amt)); const bal=Math.max(0,r2(tt.total-tt.dep+tt.tip-paidSvc));
  const inv={id:'',no:'',date,time:o.time??CLOCK,branch:t.branch,clientId:t.clientId,apptId:t.apptId||null,staffId:t.staffId,assistId:t.assistId||null,assistPct:t.assistPct||0,
    lines,gross:tt.gross,disc:tt.disc,redeem:t.redeemPts||0,total:tt.total,vat:vatT,net:netT,rev:revT,dep:tt.dep,tip:tt.tip,pays:(t.pays||[]).map(p=>({...p})),bal,status:bal>0.004?'part':'paid',refunds:[],walkin:!t.apptId};
  inv.id=nextId('INV',0);inv.no='INV-'+date.slice(0,4)+'-'+String(S.seq.INV).padStart(4,'0');inv.id=inv.no;
  const jl=[];
  for(const p of inv.pays)jl.push({a:payAcct(p.m),dr:p.amt,m:p.m});
  if(inv.dep)jl.push({a:'2200',dr:inv.dep});
  if(bal>0)jl.push({a:'1100',dr:bal});
  const credRv=sum(lines.filter(l=>l.credit),l=>l.rev);
  if(credRv)jl.push({a:'2250',dr:credRv});
  jl.push({a:'4000',cr:sum(lines.filter(l=>l.kind==='svc'),lrev)},{a:'4100',cr:sum(lines.filter(l=>l.kind==='retail'),l=>l.net)},{a:'2250',cr:sum(lines.filter(l=>l.kind==='pkg'),l=>l.net)},{a:'4200',cr:sum(lines.filter(l=>l.kind==='mem'),l=>l.net)},{a:'2100',cr:vatT},{a:'2400',cr:inv.tip});
  const j=post(date,`Sale ${inv.no} – ${clientOf(inv.clientId)?.name||'Walk-in'}`,jl,'invoice',inv.no,inv.branch);
  const cogs=r2(sum(lines,l=>l.cost));
  if(cogs>0)post(date,`Cost of sales ${inv.no}`,[{a:'5000',dr:cogs},{a:'1200',cr:cogs}],'cogs',inv.no,inv.branch);
  inv.jid=j.id;
  if(!o.noStock)for(const l of t.lines){
    if(l.kind==='pkg'||l.kind==='mem')continue;
    const uses=l.kind==='retail'?[[l.id,l.qty]]:(svcOf(l.id)?.uses||[]).map(([s,q])=>[s,q*l.qty]);
    for(const [sid,q] of uses){const it=stockOf(sid);if(it)it.qty[t.branch]=r2(Math.max(0,(it.qty[t.branch]||0)-q))}
  }
  S.invoices.push(inv);
  activateSoldLines(inv,t);
  return inv;
}
function refundInvoice(inv,amt,method,reason){
  const left=r2(inv.total-sum(inv.refunds,r=>r.amt)); amt=Math.min(amt,left);
  const pk=S.pkgs.filter(p=>p.invNo===inv.no);
  if(pk.some(p=>p.used>0))throw new Error('This package has been partly used. Void the unused sessions by agreement and post a manual journal instead.');
  if(inv.lines.some(l=>l.credit))throw new Error('This invoice was paid with package credit. Nothing was charged to refund.');
  const ratio=inv.total?amt/inv.total:0, tot=a=>sum(inv.lines.filter(l=>a(l)),l=>l.net)*ratio;
  const svcNet=tot(l=>l.kind==='svc'), retNet=tot(l=>l.kind==='retail'), pkNet=tot(l=>l.kind==='pkg'), mbNet=tot(l=>l.kind==='mem'), vat=inv.vat*ratio;
  const jl=[{a:'4000',dr:r2(svcNet)},{a:'4100',dr:r2(retNet)},{a:'2250',dr:r2(pkNet)},{a:'4200',dr:r2(mbNet)},{a:'2100',dr:r2(vat)}];
  const dr=sum(jl,l=>l.dr); const adj=jl.find(l=>l.dr>0)||jl[0]; adj.dr=r2(adj.dr+(amt-dr));
  jl.push({a:payAcct(method),cr:amt,m:method});
  const j=post(TODAY,`Refund on ${inv.no} – ${reason}`,jl,'refund',inv.no,inv.branch);
  inv.refunds.push({id:'RF'+(inv.refunds.length+1),date:TODAY,amt,method,reason,jid:j.id,by:ROLES[ui.role].who,rev:r2(svcNet+retNet+mbNet+(adj.a==='4000'||adj.a==='4100'||adj.a==='4200'?amt-dr:0))});
  if(pk.length&&amt>=left-0.004)pk.forEach(p=>{p.status='refunded'});
  log('Refund issued',`${R2(amt)} on ${inv.no} (${PAYM[method]}) – ${reason}`);
  return j;
}
function receiveOnAccount(inv,amt,method){
  amt=Math.min(amt,inv.bal);
  post(TODAY,`Payment received ${inv.no}`,[{a:payAcct(method),dr:amt,m:method},{a:'1100',cr:amt}],'receipt',inv.no,inv.branch);
  inv.pays.push({m:method,amt,late:true});inv.bal=r2(inv.bal-amt);if(inv.bal<=0.004){inv.bal=0;inv.status='paid'}
}

/* ---- client analytics ---- */
function clientInvoices(id){return S.invoices.filter(i=>i.clientId===id)}
function clientStats(id){
  const inv=clientInvoices(id), c=clientOf(id);
  const spend=sum(inv,i=>i.total-sum(i.refunds,r=>r.amt)), visits=inv.length;
  const dates=inv.map(i=>i.date).sort(), last=dates[dates.length-1]||null;
  const next=S.appts.filter(a=>a.clientId===id&&a.date>=TODAY&&isLive(a)&&a.status!=='paid'&&a.status!=='completed').sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)[0]||null;
  const earned=Math.floor(sum(inv,i=>i.total)*S.settings.ptPerR);
  const redeemed=sum(inv,i=>i.redeem)+(c?.ptsAdj||0);
  const pts=Math.max(0,earned-redeemed);
  const tier=pts>=S.settings.tiers[2][1]?S.settings.tiers[2][0]:pts>=S.settings.tiers[1][1]?S.settings.tiers[1][0]:S.settings.tiers[0][0];
  const noshow=S.appts.filter(a=>a.clientId===id&&a.status==='no_show').length;
  return {spend,visits,last,next,pts,tier,noshow,days:last?diffD(TODAY,last):null,avg:visits?spend/visits:0};
}
function bdaySoon(c,days=10){
  if(!c.bday)return null;const [m,d]=c.bday.split('-').map(Number),y=pd(TODAY).getFullYear();
  for(const yy of [y,y+1]){const t=ds(new Date(yy,m-1,d));const n=diffD(t,TODAY);if(n>=0)return n<=days?n:null}return null;
}
function segmentsOf(c,st){
  const s=[];
  if(st.spend>=6000)s.push('VIP');
  if(st.days!=null&&st.days>60&&st.visits>=3)s.push('At risk');
  if(c.joined&&diffD(TODAY,c.joined)<=30)s.push('New');
  if(bdaySoon(c,14)!=null)s.push('Birthday soon');
  return s;
}

/* ---- commissions & payroll ---- */
function commissions(period){
  const out={};const get=id=>out[id]||(out[id]={sales:0,commission:0,tips:0,retail:0,shared:0,services:0});
  for(const inv of S.invoices){ if(monthOf(inv.date)!==period)continue; const main=staffOf(inv.staffId); if(!main)continue;
    for(const l of inv.lines){
      if(l.kind==='pkg'||l.kind==='mem')continue; const key=l.cat==='retail'?'retail':l.cat; const rate=main.rates[key]??.3; const lv=lrev(l); const com=r2(lv*rate);
      if(inv.assistId&&l.kind==='svc'&&staffOf(inv.assistId)){const as=r2(com*inv.assistPct/100);get(inv.assistId).commission+=as;get(inv.assistId).shared+=as;get(inv.staffId).commission+=com-as;
        get(inv.staffId).sales+=lv;get(inv.staffId).services++}
      else{get(inv.staffId).commission+=com;get(inv.staffId).sales+=lv;if(l.kind==='retail')get(inv.staffId).retail+=lv;else get(inv.staffId).services++}
    }
    get(inv.tipTo||inv.staffId).tips+=inv.tip;
  }
  for(const k in out){for(const f in out[k])out[k][f]=r2(out[k][f])}
  return out;
}
function payroll(period){
  const com=commissions(period),end=lastDayOf(period);
  const base=S.staff.filter(s=>s.paid!==false&&(s.active!==false||((com[s.id]||{}).sales>0))).map(s=>{
    const c=com[s.id]||{sales:0,commission:0,tips:0};
    const baseP=s.emp==='employee'&&s.active!==false?s.base:0, gross=r2(baseP+c.commission), taxable=r2(gross+c.tips);
    return {s,c,baseP,gross,taxable};
  });
  const annualPayroll=sum(base.filter(x=>x.s.emp==='employee'),x=>x.taxable)*12;
  const sdlOn=annualPayroll>TAX.sdlThreshold;
  return base.map(({s,c,baseP,gross,taxable})=>{
    const emp=s.emp==='employee';
    const uif=emp?uifMonthly(taxable):0;
    const age=ageOn(s.dob,end);
    const paye=emp?payeMonthly(taxable,{age,medMembers:s.med||0}):0;
    const sdl=emp&&sdlOn?r2(taxable*TAX.sdlRate):0;
    return {staffId:s.id,emp:s.emp,base:baseP,sales:c.sales,commission:c.commission,tips:c.tips,gross,taxable,uif,erUif:uif,paye,sdl,age,med:s.med||0,net:r2(gross-uif-paye),total:r2(gross-uif-paye+c.tips),cost:r2(gross+c.tips*0+uif+sdl)};
  });
}
function postPayroll(period){
  const rows=payroll(period);
  const gross=sum(rows,r=>r.gross),uif=sum(rows,r=>r.uif),er=sum(rows,r=>r.erUif),paye=sum(rows,r=>r.paye),sdl=sum(rows,r=>r.sdl),net=sum(rows,r=>r.net),tips=sum(rows,r=>r.tips);
  const date=period===monthOf(TODAY)?TODAY:lastDayOf(period);
  const j=post(date,`Payroll ${monthLbl(period)}`,[{a:'5100',dr:gross+er+sdl},{a:'2300',cr:uif+er+paye+sdl},{a:'1000',cr:net,m:'eft'}],'payroll',period);
  if(tips>0)post(date,`Tips paid out ${monthLbl(period)}`,[{a:'2400',dr:tips},{a:'1000',cr:tips,m:'eft'}],'payroll',period);
  S.payruns[period]={status:'paid',date,jid:j.id,rows,gross,net,tips,paye,uif:uif+er,sdl};
  log('Payroll posted',`${monthLbl(period)} · gross ${R2(gross)} · net ${R2(net)}`);
}

/* ---- reporting ---- */
const invsIn=(from,to,branch)=>S.invoices.filter(i=>i.date>=from&&i.date<=to&&(!branch||branch==='all'||i.branch===branch));
const netOf=i=>(i.rev??i.net)-sum(i.refunds,r=>r.rev??r.amt/(1+(S.settings.vatOn?S.settings.vatRate:0)));
function byDay(from,to,branch){
  const out={};for(let d=from;d<=to;d=addD(d,1))out[d]=0;
  for(const i of invsIn(from,to,branch))out[i.date]+=netOf(i);
  return out;
}
function byCat(from,to,branch){
  const o={};for(const i of invsIn(from,to,branch))for(const l of i.lines)o[l.cat]=(o[l.cat]||0)+lrev(l);return o;
}
function utilisation(staffId,from,to){
  let avail=0,booked=0;
  for(let d=from;d<=to;d=addD(d,1)){const st=staffOf(staffId);const h=shiftFor(st,d);if(!h)continue;avail+=h[1]-h[0];
    booked+=sum(S.appts.filter(a=>a.staffId===staffId&&a.date===d&&isLive(a)&&a.type!=='block'),a=>a.dur)}
  return avail?booked/avail:0;
}
function stockStatus(it,branch){
  const q=branch==='all'?sum(Object.values(it.qty)):(it.qty[branch]||0), min=branch==='all'?it.min*2:it.min;
  return q<=0?'out':q<=min?'low':'ok';
}
function alerts(){
  const a=[];
  const low=S.stock.filter(it=>BRANCHES.some(b=>stockStatus(it,b.id)!=='ok'));
  if(low.length)a.push({sev:'warn',text:`${low.length} stock items at or below reorder level`,view:'stock',cnt:low.length});
  const ap=S.approvals.filter(x=>x.status==='pending');if(ap.length)a.push({sev:'bad',text:`${ap.length} approval${ap.length>1?'s':''} waiting`,view:'checkout',cnt:ap.length});
  const unc=S.appts.filter(x=>x.date===addD(TODAY,1)&&x.status==='booked');if(unc.length)a.push({sev:'warn',text:`${unc.length} booking${unc.length>1?'s':''} for tomorrow not confirmed`,view:'calendar',cnt:unc.length});
  const lv=S.leaves.filter(l=>l.status==='pending');if(lv.length)a.push({sev:'info',text:`${lv.length} leave request${lv.length>1?'s':''} to review`,view:'staff',cnt:lv.length});
  const fm=S.msgs.filter(m=>m.status==='failed'&&!m.retried);if(fm.length)a.push({sev:'bad',text:`${fm.length} message${fm.length>1?'s':''} failed to send`,view:'care',cnt:fm.length});
  const ur=S.statements.filter(l=>!l.rec);if(ur.length)a.push({sev:'info',text:`${ur.length} bank lines to reconcile`,view:'accounting',cnt:ur.length});
  const op=S.invoices.filter(i=>i.bal>0);if(op.length)a.push({sev:'warn',text:`${op.length} invoice${op.length>1?'s':''} with a balance due`,view:'checkout',cnt:op.length});
  return a;
}
function toCSV(rows){return rows.map(r=>r.map(v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\n')}
