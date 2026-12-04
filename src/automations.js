/* Automated client messages (plan 3.1 reminders, 3.9 birthday / thank-you / review / rebook, Phase 6).
   Shared: the staff app's "Run today's messages" button and the server's scheduled job both call runAutos().
   Duplicate prevention and consent are enforced inside queueMsg (ops.js), so running it twice never sends twice. */
function autoTargets(a,o={}){
  const b=o.branch||'all',inB=x=>b==='all'||x.branch===b,srv=o.nowMin!=null;
  if(a.id==='reminder24')return S.appts.filter(x=>x.date===addD(TODAY,1)&&['booked','confirmed'].includes(x.status)&&inB(x)&&x.type!=='block').map(x=>({appt:x,client:clientOf(x.clientId)}));
  if(a.id==='reminder2')return S.appts.filter(x=>x.date===TODAY&&['booked','confirmed'].includes(x.status)&&inB(x)&&x.type!=='block'&&(!srv||(x.start-o.nowMin>=0&&x.start-o.nowMin<=150))).map(x=>({appt:x,client:clientOf(x.clientId)}));
  if(a.id==='thanks'||a.id==='review')return S.appts.filter(x=>x.date===TODAY&&x.status==='paid'&&inB(x)).map(x=>({appt:x,client:clientOf(x.clientId)}));
  if(a.id==='noshow')return S.appts.filter(x=>x.date===TODAY&&x.status==='no_show'&&inB(x)).map(x=>({appt:x,client:clientOf(x.clientId)}));
  if(srv&&o.nowMin<540&&(a.id==='birthday'||a.id==='anniv'))return [];   // greetings go out from 09:00
  if(a.id==='birthday')return S.clients.filter(c=>bdaySoon(c,0)===0).map(c=>({client:c}));
  if(a.id==='anniv'){const md=TODAY.slice(5);return S.clients.filter(c=>{const f=S.invoices.filter(i=>i.clientId===c.id).map(i=>i.date).sort()[0];return f&&f.slice(5)===md&&f.slice(0,4)<TODAY.slice(0,4)}).map(c=>({client:c}))}
  if(a.id==='rebook')return S.clients.filter(c=>{const s=clientStats(c.id);return s.days>=42&&!s.next}).slice(0,6).map(c=>({client:c}));
  return [];
}
function runAutos(o={}){
  const r={sent:0,failed:0,dup:0,consent:0,msgs:[]};
  for(const a of S.autos.filter(x=>x.on))for(const t of autoTargets(a,o)){
    if(!t.client)continue;
    const q=queueMsg({kind:a.id,client:t.client,appt:t.appt,text:fillTpl(a.tpl,t.client,t.appt),channel:a.channel});
    if(q.msg){q.msg.status==='failed'?r.failed++:r.sent++;a.sent=(a.sent||0)+1;r.msgs.push(q.msg)}else if(q.skipped==='duplicate')r.dup++;else r.consent++;
  }
  return r;
}
