/* ============ Monthly revenue goals (per branch and for the whole business) ============ */
const goalOf=k=>+(((S.settings.goals||{}).monthly||{})[k])||0;
function goalRow(label,branch,t){
  const g=goalOf(branch);if(!g)return '';
  const ms=t.slice(0,8)+'01',elapsed=+t.slice(8),dim=new Date(+t.slice(0,4),+t.slice(5,7),0).getDate();
  const mtd=rev(ms,t,branch),pct=Math.min(100,Math.round(mtd/g*100)),proj=r2(mtd/Math.max(1,elapsed)*dim),on=proj>=g;
  return `<div style="margin-bottom:14px"><div class="row" style="justify-content:space-between;margin-bottom:4px"><b>${esc(label)}</b><span class="sm">${R(mtd)} of ${R(g)} ${pill(on?'On track':'Behind',on?'good':'warn')}</span></div><div class="bar" style="width:100%" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(label)} goal"><i style="width:${pct}%"></i></div><small class="muted">Projected month end: ${R(proj)} · ${R(Math.max(0,g-mtd))} to go</small></div>`;
}
function goalsCard(b,t){
  const ed=can('editSettings'),keys=b==='all'?[['all','All branches'],...BRANCHES.map(x=>[x.id,x.name])]:[[b,brOf(b).name]];
  const rows=keys.map(([k,l])=>goalRow(l,k,t)).join('');
  return card('Monthly goals (excl. VAT)',rows||`<p class="sm muted" style="margin:0">Set a monthly revenue goal for each branch to see progress and a month-end projection here.</p>`,{right:ed?btn(rows?'Change goals':'Set goals','goal_set',{c:'sm'}):''});
}
ACT.goal_set=()=>{
  if(!can('editSettings'))return;
  const keys=[['all','All branches'],...BRANCHES.map(x=>[x.id,x.name])],d={};keys.forEach(([k])=>d['g_'+k]=goalOf(k)?String(goalOf(k)):'');
  openModal({size:'sm',titleText:'Monthly goals',data:d,title:()=>`<h2>Monthly revenue goals</h2><small class="muted">Amounts exclude VAT. Leave empty for no goal.</small>`,
    body:()=>`<div class="stack">${keys.map(([k,l])=>field(esc(l),`<input class="input" type="number" min="0" step="1000" id="gl-${k}" data-m="g_${k}" value="${esc(ui.modal.data['g_'+k])}" placeholder="e.g. 150000">`)).join('')}${ui.modal.err?callout(esc(ui.modal.err),'bad','alert'):''}</div>`,
    foot:()=>`<button class="btn" data-a="close">Cancel</button><button class="btn pri" data-a="goal_ok">Save goals</button>`});
};
ACT.goal_ok=()=>{
  const d=ui.modal.data,m={};
  for(const [k,v] of Object.entries(d)){if(!k.startsWith('g_')||v==='')continue;const n=Math.round(+v);if(!(n>=0&&n<=1e8)){ui.modal.err='Goals must be amounts between 0 and 100 000 000.';return renderModal()}if(n>0)m[k.slice(2)]=n}
  S.settings.goals={monthly:m};log('Monthly goals changed',Object.keys(m).length?`${Object.keys(m).length} goal(s) set`:'goals cleared');closeModal();toast('Goals saved');rerender();
};
