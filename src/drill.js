/* ============ Drill-down reporting (plan §3.10: "KPIs and drill-down reporting") ============
   Every headline figure on Reports and the dashboard opens the records behind it. The total at the bottom always equals
   the figure that was clicked, because each drill uses the same definition and the same functions as the report itself. */
const drillAttr=(kind,key,from,to,b,label)=>`data-a="drill" data-kind="${kind}" data-key="${esc(key||'')}" data-from="${from}" data-to="${to}" data-b="${b||'all'}" ${label?`data-label="${esc(label)}"`:''}`;
const clientNm=id=>(S.clients.find(c=>c.id===id)||{}).name||'Walk-in';
const staffNm=id=>(S.staff.find(s=>s.id===id)||{}).name||'';
function drillRows(d){
  const inv=invsIn(d.from,d.to,d.b),R0=[];let title,measure='Revenue (excl. VAT)',cols=['Invoice','Date','Client','Practitioner'],kindN='invoice';
  const row=(i,amt,extra)=>R0.push({id:i.id,cells:[i.no,i.date,clientNm(i.clientId),staffNm(i.staffId)],amt:r2(amt),extra});
  switch(d.kind){
    case 'rev':title='Revenue';inv.forEach(i=>row(i,netOf(i)));break;
    case 'visits':title='Visits';measure='Visits';inv.forEach(i=>row(i,1));break;
    case 'avg':title='Average ticket';measure='Invoice total (incl. VAT)';inv.forEach(i=>row(i,i.total));break;
    case 'cat':{const c=(CATS.find(x=>x.id===d.key)||{}).name||d.key;title='Revenue: '+c;inv.forEach(i=>{const a=sum(i.lines.filter(l=>l.cat===d.key),lrev);if(i.lines.some(l=>l.cat===d.key))row(i,a)});break}
    case 'staff':title='Revenue: '+staffNm(d.key);inv.filter(i=>i.staffId===d.key).forEach(i=>row(i,netOf(i)));break;
    case 'svc':title='Revenue: '+d.key;inv.forEach(i=>{const ls=i.lines.filter(l=>l.kind==='svc'&&l.name===d.key);if(ls.length)row(i,sum(ls,lrev))});break;
    case 'pay':{const m={card:'Card',eft:'EFT',cash:'Cash'}[d.key]||d.key;title='Payments by '+m;measure='Paid by '+m+' (incl. VAT)';inv.forEach(i=>{const a=sum(i.pays.filter(p=>p.m===d.key),p=>p.amt);if(a)row(i,a)});break}
    case 'ret':{title='Returning clients';measure='Visits in this period';cols=['Client','Last visit','Phone',''];kindN='client';
      const by={};inv.forEach(i=>{if(i.clientId)(by[i.clientId]=by[i.clientId]||[]).push(i)});
      Object.entries(by).filter(([id])=>clientInvoices(id).some(i=>i.date<d.from)).forEach(([id,l])=>{const c=S.clients.find(x=>x.id===id)||{};R0.push({id,client:true,cells:[c.name||id,l.map(i=>i.date).sort().pop(),c.phone||'',''],amt:l.length})});break}
    default:title='Records'}
  R0.sort((a,b)=>String(b.cells[1]).localeCompare(String(a.cells[1])));
  const total=r2(sum(R0,r=>r.amt)),moneyKind=!['visits','ret'].includes(d.kind);
  return {title,measure,cols,rows:R0,total,count:R0.length,money:moneyKind,kindN,avg:d.kind==='avg'&&R0.length?r2(total/R0.length):null};
}
ACT.drill=el=>{const d={kind:el.dataset.kind,key:el.dataset.key,from:el.dataset.from,to:el.dataset.to,b:el.dataset.b};
  openModal({size:'lg',titleText:'Records behind this figure',data:{d},title:()=>`<h2>${esc(drillRows(d).title)}</h2><p class="sm muted" style="margin:2px 0 0">${esc(shortD(d.from))} to ${esc(shortD(d.to))} · ${d.b==='all'?'all branches':esc((BRANCHES_ALL.find(x=>x.id===d.b)||{}).name||d.b)}</p>`,
  body:()=>{const r=drillRows(d),f=v=>r.money?R(v):String(v),LIM=500;
    if(!r.rows.length)return '<p class="muted">Nothing in this period.</p>';
    return `<div class="tbl-wrap" style="max-height:52vh;overflow:auto"><table><caption class="sr-only">${esc(r.title)}</caption><thead><tr>${r.cols.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}<th scope="col" class="num">${esc(r.measure)}</th></tr></thead><tbody>${r.rows.slice(0,LIM).map(x=>`<tr>${x.cells.map((c,i)=>`<td>${i===0&&!x.client?`<button class="linkbtn" data-a="openinv" data-id="${esc(x.id)}">${esc(c)}</button>`:esc(c)}</td>`).join('')}<td class="num">${f(x.amt)}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row" colspan="${r.cols.length}">Total (${r.count} ${r.kindN}${r.count===1?'':'s'})${r.avg!=null?` · average ${R(r.avg)}`:''}</th><td class="num"><b>${f(r.total)}</b></td></tr></tfoot></table></div>${r.rows.length>LIM?`<p class="xs muted">Showing the newest ${LIM} of ${r.rows.length}. The total includes all of them.</p>`:''}<p class="xs muted" style="margin-top:8px">${['cat'].includes(d.kind)?'Category figures are before refunds, as on the report. ':''}${['rev','staff'].includes(d.kind)?'Refunds are already deducted. ':''}Select an invoice number to open it.</p>`},
  foot:()=>`<button class="btn" data-a="drill_csv">Download CSV</button><span class="grow"></span><button class="btn pri" data-a="close">Close</button>`})};
ACT.drill_csv=()=>{const d=ui.modal.data.d,r=drillRows(d),rows=[[...r.cols.filter(Boolean),r.measure],...r.rows.map(x=>[...x.cells.filter((c,i)=>r.cols[i]),x.amt]),['Total','','','',r.total]];
  const csv=toCSV(rows);try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=(r.title.replace(/[^\w]+/g,'-')+'.csv').toLowerCase();document.body.appendChild(a);a.click();a.remove();toast('Downloaded')}catch(e){toast('Could not download','bad')}};
