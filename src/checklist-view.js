/* In-app plan checklist (Platform admin console). Data comes from src/checklist.js, generated from tools/checklist-data.js. */
function planChecklistView(){
  const cnt=k=>CHECKLIST.filter(i=>i[2]===k).length,f=ui.f.ckf||'all',q=(ui.f.ckq||'').toLowerCase();
  const rows=CHECKLIST.filter(i=>(f==='all'||i[2]===f)&&(!q||(i[0]+' '+i[1]+' '+i[3]).toLowerCase().includes(q)));
  const body=rows.map(r=>`<tr><td><span title="${CK_LABEL[r[2]]}">${CK_ICON[r[2]]}</span><span class="sr-only"> ${CK_LABEL[r[2]]}</span></td><td class="xs">${esc(r[0])}</td><td>${esc(r[1])}</td><td class="sm muted">${esc(r[3]||'')}</td></tr>`).join('');
  return `<div class="grid g4" style="margin-bottom:14px">${kpi('Requirements',String(CHECKLIST.length))}${kpi('Built and tested',String(cnt('done')))}${kpi('Simulated provider / partly built',String(cnt('sim')+cnt('part')))}${kpi('Needs the client',String(cnt('client')))}</div>
  <div class="row" style="margin-bottom:12px"><input class="input" style="max-width:260px" id="ckq" type="search" placeholder="Search requirements" aria-label="Search requirements" data-f="ckq" value="${esc(ui.f.ckq||'')}">${seg('ckf',[['all','All'],['done','Built'],['sim','Simulated'],['part','Partly'],['client','Client']],f)}</div>
  ${card('',`<div class="tbl-wrap"><table><thead><tr><th>Status</th><th>Section</th><th>Requirement</th><th>Where / how</th></tr></thead><tbody>${body}</tbody></table></div>`,{flush:true})}`;
}
