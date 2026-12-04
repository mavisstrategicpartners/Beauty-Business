'use strict';
/* Business rules the server re-checks on every save, so a buggy or tampered browser can't corrupt the books. */
const {payeMonthly,ageOn}=require('../src/tax.js');
const r2=(n)=>Math.round((n+Number.EPSILON)*100)/100;
const sum=(a,f)=>a.reduce((t,x)=>t+(+f(x)||0),0);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const LIVE=(a)=>a.status!=='cancelled'&&a.status!=='no_show';
const INV_FROZEN=['id','no','date','branch','clientId','lines','gross','disc','total','vat','net','rev','dep','tip','jid','staffId'];

/* cur = state before, next = state after, changed = {key:Set(ids)}, user = acting user */
function check(cur,next,changed,user,tax){
  const errs=[];const E=(code,message)=>errs.push({code,message});
  // 1. double entry: every journal balances, and posted journals are never edited or removed
  const curJ=new Map((cur.journals||[]).map(j=>[j.id,j]));
  for(const j of next.journals||[]){
    const dr=r2(sum(j.lines||[],l=>l.dr)),cr=r2(sum(j.lines||[],l=>l.cr));
    if(Math.abs(dr-cr)>0.005)E('journal_unbalanced',`Journal ${j.id} does not balance (Dr ${dr} vs Cr ${cr}).`);
    if((j.lines||[]).some(l=>(l.dr||0)<0||(l.cr||0)<0))E('journal_negative',`Journal ${j.id} has a negative amount.`);
    const old=curJ.get(j.id);
    if(old&&!same(old,j))E('journal_immutable',`Journal ${j.id} is already posted and can't be changed. Post a correcting journal instead.`);
    if(!old&&j.src==='manual'&&!tax.manualJournal.includes(user.role))E('journal_forbidden','Only the owner or finance can post manual journals.');
  }
  const nextIds=new Set((next.journals||[]).map(j=>j.id));
  for(const id of curJ.keys())if(!nextIds.has(id))E('journal_deleted',`Journal ${id} can't be deleted.`);
  // 2. invoices: unique numbers, frozen amounts
  const curI=new Map((cur.invoices||[]).map(i=>[i.id,i])),nos=new Set();
  for(const i of next.invoices||[]){
    if(nos.has(i.no))E('invoice_duplicate',`Invoice number ${i.no} is used twice.`);nos.add(i.no);
    const o=curI.get(i.id);if(o)for(const f of INV_FROZEN)if(!same(o[f],i[f])){E('invoice_immutable',`Invoice ${i.no} is a tax document and its ${f} can't be changed.`);break}
  }
  for(const id of curI.keys())if(!(next.invoices||[]).some(i=>i.id===id))E('invoice_deleted',`Invoice ${id} can't be deleted.`);
  // 3. booking conflicts (staff double-booking)
  if(changed.appts&&changed.appts.size){
    const by={};for(const a of next.appts||[])if(LIVE(a)&&a.staffId&&a.staffId!=='any')(by[a.staffId+'|'+a.date]??=[]).push(a);
    for(const id of changed.appts){
      const a=(next.appts||[]).find(x=>x.id===id);if(!a||!LIVE(a)||!a.staffId)continue;
      for(const b of by[a.staffId+'|'+a.date]||[])if(b.id!==a.id&&a.start<b.start+b.dur&&b.start<a.start+a.dur){E('booking_conflict',`That slot clashes with another booking for the same practitioner (${a.date}, ${Math.floor(b.start/60)}:${String(b.start%60).padStart(2,'0')}).`);break}
    }
  }
  // 4. stock can't go negative
  for(const it of next.stock||[])for(const [b,q] of Object.entries(it.qty||{}))if(q<0)E('stock_negative',`${it.name} would go below zero at ${b}.`);
  // 5. packages
  for(const p of next.pkgs||[]){if(p.used>p.sessions)E('package_overused',`Package ${p.id} has more sessions used than sold.`);if(p.used<0)E('package_negative',`Package ${p.id} has negative usage.`)}
  // 6. payroll must match the SARS tables
  for(const [per,run] of Object.entries(next.payruns||{})){
    if(cur.payruns&&same(cur.payruns[per],run))continue;
    for(const r of run.rows||[]){
      if(r.emp!=='employee')continue;
      const want=payeMonthly(r.taxable,{age:r.age,medMembers:r.med||0});
      if(Math.abs(want-r.paye)>0.02)E('paye_mismatch',`PAYE for ${r.staffId} in ${per} is ${r.paye} but the SARS tables give ${want}.`);
    }
  }
  // 7. control totals
  let d=0,c=0;for(const j of next.journals||[])for(const l of j.lines||[]){d+=l.dr||0;c+=l.cr||0}
  if(Math.abs(d-c)>0.05)E('trial_balance',`The trial balance is out by ${r2(d-c)}.`);
  const bal=(code)=>{let x=0;for(const j of next.journals||[])for(const l of j.lines||[])if(l.a===code)x+=(l.cr||0)-(l.dr||0);return r2(x)};
  if((next.pkgs||[]).length){const calc=r2(sum((next.pkgs||[]).filter(p=>p.status==='active'),p=>p.paidNet-sum(p.uses||[],u=>u.value)));
    if(Math.abs(bal('2250')-calc)>0.5)E('package_liability',`Unearned package revenue in the ledger (${bal('2250')}) differs from unused sessions (${calc}).`)}
  return errs;
}
module.exports={check};
