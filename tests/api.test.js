// API integration tests (no browser). Run: node --test tests/
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const {createApp}=require('../server/server.js');
const Audit=require('../server/audit.js'),INT=require('../server/integrations.js');
let app,base;
const call=async(m,u,b,t)=>{const r=await fetch(base+u,{method:m,headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:b?JSON.stringify(b):undefined});let j={};try{j=await r.json()}catch{}return {s:r.status,j}};
const login=async(e,p='Salon#2026')=>{const r=await call('POST','/api/auth/login',{email:e,password:p});return r.j.token};
test.before(async()=>{app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:10000});await app.bootstrap();base='http://localhost:'+await app.listen()});
test.after(()=>app.close());

test('sign-in: success, wrong password, unknown user give the same style of answer',async()=>{
  assert.equal((await call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:'Salon#2026'})).s,200);
  const a=await call('POST','/api/auth/login',{email:'naomi@ubuhle.example',password:'nope'}),b=await call('POST','/api/auth/login',{email:'ghost@x.co.za',password:'nope'});
  assert.equal(a.s,401);assert.equal(b.s,401);assert.match(b.j.error,/incorrect/i);
});
test('account locks after 5 wrong passwords, even for the right password; owner can unlock',async()=>{
  for(let i=0;i<5;i++)await call('POST','/api/auth/login',{email:'kagiso@ubuhle.example',password:'bad'+i});
  const r=await call('POST','/api/auth/login',{email:'kagiso@ubuhle.example',password:'Salon#2026'});assert.equal(r.s,423);
  const t=await login('naomi@ubuhle.example');const users=(await call('GET','/api/users',null,t)).j.users;const k=users.find(u=>u.email==='kagiso@ubuhle.example');assert.equal(k.locked,true);
  assert.equal((await call('PATCH','/api/users/'+k.id,{unlock:true},t)).s,200);assert.ok(await login('kagiso@ubuhle.example'));
});
test('tokens: tampered, missing and logged-out tokens are rejected',async()=>{
  const t=await login('ruth@ubuhle.example');assert.equal((await call('GET','/api/me',null,t)).s,200);
  assert.equal((await call('GET','/api/me',null,t.slice(0,-3)+'abc')).s,401);assert.equal((await call('GET','/api/me')).s,401);
  await call('POST','/api/auth/logout',{},t);assert.equal((await call('GET','/api/me',null,t)).s,401);
});
test('password reset: one-time token, policy enforced, old sessions revoked, no account enumeration',async()=>{
  const t0=await login('busisiwe@ubuhle.example');
  const unknown=await call('POST','/api/auth/forgot',{email:'nobody@x.co.za'});const known=await call('POST','/api/auth/forgot',{email:'busisiwe@ubuhle.example'});
  assert.equal(unknown.j.message,known.j.message);assert.equal(unknown.j.devToken,undefined);assert.ok(known.j.devToken);
  assert.equal((await call('POST','/api/auth/reset',{token:known.j.devToken,password:'short'})).s,400);
  assert.equal((await call('POST','/api/auth/reset',{token:known.j.devToken,password:'Brand#New2026x'})).s,200);
  assert.equal((await call('POST','/api/auth/reset',{token:known.j.devToken,password:'Another#New2026'})).s,400,'token is single use');
  assert.equal((await call('GET','/api/me',null,t0)).s,401,'old session ended');
  assert.ok(await login('busisiwe@ubuhle.example','Brand#New2026x'));assert.equal(await login('busisiwe@ubuhle.example'),undefined);
});
test('role matrix on reading data',async()=>{
  const get=async(e)=>(await call('GET','/api/state',null,await login(e))).j.state;
  const st=await get('thandi@ubuhle.example');assert.equal(st.journals.length,0);assert.equal(Object.keys(st.payruns).length,0);assert.ok(st.appts.every(a=>a.branch==='rb'));
  const stock=await get('kagiso@ubuhle.example');assert.equal(stock.invoices.length,0);assert.equal(stock.clients.length,0);assert.ok(stock.stock.length>5);
  const fin=await get('ruth@ubuhle.example');assert.ok(fin.journals.length>1000);assert.ok(Object.keys(fin.payruns).length>=1);
  assert.equal((await call('GET','/api/state',null,await login('platform@beautybusiness.example'))).s,403);
});
test('role matrix on writing data',async()=>{
  const patch=(t,k,p)=>call('PUT','/api/state',{patches:{[k]:p}},t);
  const rec=await login('nomsa@ubuhle.example'),sty=await login('thandi@ubuhle.example'),stk=await login('kagiso@ubuhle.example');
  assert.equal((await patch(rec,'settings',{merge:{salon:'x'}})).s,403);assert.equal((await patch(rec,'perms',{merge:{reception:['x']}})).s,403);
  assert.equal((await patch(stk,'invoices',{up:[],del:['x']})).s,403);assert.equal((await patch(sty,'payruns',{merge:{'2026-10':{}}})).s,403);
  assert.equal((await patch(rec,'bogus',{up:[]})).s,400);
});
test('stylists can only change their own appointments; reception only their own branch',async()=>{
  const owner=await login('naomi@ubuhle.example'),st=(await call('GET','/api/state',null,owner)).j.state;
  const other=st.appts.find(a=>a.staffId!=='st1'&&a.branch==='rb'&&a.type==='appt'),sdAppt=st.appts.find(a=>a.branch==='sd'&&a.type==='appt');
  const sty=await login('thandi@ubuhle.example'),rec=await login('nomsa@ubuhle.example');
  assert.equal((await call('PUT','/api/state',{patches:{appts:{up:[{...other,notes:'x'}],del:[]}}},sty)).s,403);
  assert.equal((await call('PUT','/api/state',{patches:{appts:{up:[{...sdAppt,notes:'x'}],del:[]}}},rec)).s,403);
  assert.equal((await call('PUT','/api/state',{patches:{appts:{up:[{...other,notes:'ok'}],del:[]}}},rec)).s,200);
});
test('approvals and refunds need the right role',async()=>{
  const owner=await login('naomi@ubuhle.example'),rec=await login('nomsa@ubuhle.example');
  const st=(await call('GET','/api/state',null,owner)).j.state,ap=st.approvals.find(a=>a.status==='pending');
  assert.equal((await call('PUT','/api/state',{patches:{approvals:{up:[{...ap,status:'approved'}],del:[]}}},rec)).s,403);
  assert.equal((await call('PUT','/api/state',{patches:{approvals:{up:[{...ap,status:'approved'}],del:[]}}},owner)).s,200);
});
test('ledger rules: unbalanced, negative, edited and deleted journals are refused; balanced ones accepted',async()=>{
  const t=await login('ruth@ubuhle.example'),st=(await call('GET','/api/state',null,t)).j.state;
  const P=(j,del)=>call('PUT','/api/state',{patches:{journals:{up:j,del:del||[]}}},t);
  const code=r=>r.j.errors&&r.j.errors[0].code;
  assert.equal(code(await P([{id:'JT1',date:'2026-11-17',memo:'x',src:'manual',lines:[{a:'1000',dr:10,cr:0},{a:'6900',dr:0,cr:9}]}])),'journal_unbalanced');
  assert.equal(code(await P([{id:'JT2',date:'2026-11-17',memo:'x',src:'manual',lines:[{a:'1000',dr:-10,cr:0},{a:'6900',dr:0,cr:-10}]}])),'journal_negative');
  assert.equal(code(await P([{...st.journals[3],memo:'edited'}])),'journal_immutable');
  assert.equal(code(await P([],[st.journals[3].id])),'journal_deleted');
  assert.equal((await P([{id:'JT3',date:'2026-11-17',memo:'ok',src:'manual',lines:[{a:'6900',dr:10,cr:0},{a:'1000',dr:0,cr:10}]}])).s,200);
  const mgr=await login('naomi@ubuhle.example');
  const kag=await login('kagiso@ubuhle.example');const kr=await call('PUT','/api/state',{patches:{journals:{up:[{id:'JT4',date:'2026-11-17',memo:'m',src:'manual',lines:[{a:'6900',dr:1,cr:0},{a:'1000',dr:0,cr:1}]}],del:[]}}},kag);assert.equal(kr.j.errors[0].code,'journal_forbidden','stock controller cannot post manual journals');
});
test('invoices are tax documents: amounts frozen, numbers unique, no deletion',async()=>{
  const t=await login('naomi@ubuhle.example'),st=(await call('GET','/api/state',null,t)).j.state,i=st.invoices[5];
  const P=(up,del)=>call('PUT','/api/state',{patches:{invoices:{up,del:del||[]}}},t);const code=r=>r.j.errors&&r.j.errors[0].code;
  assert.equal(code(await P([{...i,total:1}])),'invoice_immutable');assert.equal(code(await P([],[i.id])),'invoice_deleted');
  assert.equal(code(await P([{...i,id:'ZZ',lines:i.lines}])),'invoice_duplicate');
});
test('booking conflict is caught on the server',async()=>{
  const t=await login('nomsa@ubuhle.example'),st=(await call('GET','/api/state',null,t)).j.state;
  const a=st.appts.find(x=>x.type==='appt'&&x.status==='booked'&&x.branch==='rb'&&x.date>='2026-11-17');
  const r=await call('PUT','/api/state',{patches:{appts:{up:[{...a,id:'A98765'}],del:[]}}},t);assert.equal(r.s,409);assert.equal(r.j.errors[0].code,'booking_conflict');
});
test('payroll is checked against the SARS tables',async()=>{
  const t=await login('ruth@ubuhle.example'),st=(await call('GET','/api/state',null,t)).j.state,run=JSON.parse(JSON.stringify(st.payruns['2026-10']));
  const row=run.rows.find(r=>r.emp==='employee'&&r.paye>0);row.paye=1;
  const r=await call('PUT','/api/state',{patches:{payruns:{merge:{'2026-10':run}}}},t);assert.equal(r.s,409);assert.equal(r.j.errors[0].code,'paye_mismatch');
});
test('stock can not go negative; package usage can not exceed what was sold',async()=>{
  const t=await login('kagiso@ubuhle.example'),st=(await call('GET','/api/state',null,t)).j.state,it={...st.stock[0],qty:{...st.stock[0].qty,rb:-3}};
  assert.equal((await call('PUT','/api/state',{patches:{stock:{up:[it],del:[]}}},t)).j.errors[0].code,'stock_negative');
  const o=await login('naomi@ubuhle.example'),pk=(await call('GET','/api/state',null,o)).j.state.pkgs[0];
  assert.equal((await call('PUT','/api/state',{patches:{pkgs:{up:[{...pk,used:pk.sessions+1}],del:[]}}},o)).j.errors[0].code,'package_overused');
});
test('invoice and journal numbers come from the server and never repeat under parallel requests',async()=>{
  const t=await login('nomsa@ubuhle.example'),rs=await Promise.all(Array.from({length:40},()=>call('POST','/api/seq',{key:'INV'},t)));
  const ns=rs.map(r=>r.j.n);assert.equal(new Set(ns).size,40);const sorted=[...ns].sort((a,b)=>a-b);assert.equal(sorted.at(-1)-sorted[0],39,'gap free');
});
test('tenant isolation: a second business can not see or change the first one\'s data',async()=>{
  const adm=await login('platform@beautybusiness.example');
  const c=await call('POST','/api/admin/tenants',{name:'Other Salon',plan:'Starter',ownerName:'Olive',ownerEmail:'olive@other.example'},adm);assert.equal(c.s,200);
  const t2=(await call('POST','/api/auth/login',{email:'olive@other.example',password:c.j.ownerTemporaryPassword})).j.token;
  const s2=(await call('GET','/api/state',null,t2)).j.state;assert.equal(s2.clients.length,0);assert.equal(s2.invoices.length,0);assert.equal(s2.journals.length,0);assert.equal(s2.settings.salon,'Other Salon');
  const o=await login('naomi@ubuhle.example'),s1=(await call('GET','/api/state',null,o)).j.state;
  assert.equal((await call('PUT','/api/state',{patches:{clients:{up:[{...s1.clients[0],name:'Mine now'}],del:[]}}},t2)).s,200); // allowed: it lands in HER business only
  const s1b=(await call('GET','/api/state',null,o)).j.state;assert.notEqual(s1b.clients[0].name,'Mine now');assert.equal(s1b.clients.length,s1.clients.length);
  const u=(await call('GET','/api/users',null,t2)).j.users;assert.equal(u.length,1);
  const bk=(await call('POST','/api/backups',{},o)).j;assert.equal((await call('POST',`/api/backups/${bk.id}/restore`,{},t2)).s,404);
  assert.equal((await call('POST','/api/auth/login',{email:'olive@other.example',password:c.j.ownerTemporaryPassword})).s,200);
});
test('suspended businesses are signed out and can not sign in',async()=>{
  const adm=await login('platform@beautybusiness.example'),ov=(await call('GET','/api/admin/overview',null,adm)).j;const ten=ov.tenants.find(t=>t.name==='Other Salon');
  const olive=(await call('POST','/api/users/'+ (await call('GET','/api/users?tenant='+ten.id,null,adm)).j.users[0].id+'/reset',{},adm));assert.ok(olive.j.devToken);
  await call('POST','/api/auth/reset',{token:olive.j.devToken,password:'Olive#Pass2026x'});const t=await login('olive@other.example','Olive#Pass2026x');assert.ok(t);
  await call('PATCH','/api/admin/tenants/'+ten.id,{status:'suspended'},adm);assert.equal((await call('GET','/api/me',null,t)).s,401);assert.equal(await login('olive@other.example','Olive#Pass2026x'),undefined);
  await call('PATCH','/api/admin/tenants/'+ten.id,{status:'active'},adm);assert.ok(await login('olive@other.example','Olive#Pass2026x'));
});
test('users: owner manages own business only; can not make admins; can not demote or disable self',async()=>{
  const o=await login('naomi@ubuhle.example');
  assert.equal((await call('POST','/api/users',{email:'x@y.co.za',name:'X',role:'admin'},o)).s,400);
  const r=await call('POST','/api/users',{email:'newrec@ubuhle.example',name:'New Rec',role:'reception',branch:'sd'},o);assert.equal(r.s,200);assert.ok(r.j.temporaryPassword);
  assert.equal((await call('POST','/api/users',{email:'newrec@ubuhle.example',name:'Dup',role:'reception'},o)).s,409);
  const me=(await call('GET','/api/me',null,o)).j.user;assert.equal((await call('PATCH','/api/users/'+me.id,{role:'stylist'},o)).s,400);assert.equal((await call('PATCH','/api/users/'+me.id,{active:false},o)).s,400);
  assert.equal((await call('GET','/api/users',null,await login('nomsa@ubuhle.example'))).s,403);
});
test('audit log is hash-chained: editing or deleting a row is detected',async()=>{
  const o=await login('naomi@ubuhle.example');await call('POST','/api/backups',{label:'audit test'},o);
  assert.equal((await call('GET','/api/audit/verify',null,o)).j.ok,true);
  const row=app.db.prepare("SELECT seq FROM audit WHERE tenant_id='t1' ORDER BY seq LIMIT 1 OFFSET 2").get();
  app.db.prepare('UPDATE audit SET detail=? WHERE seq=?').run('forged',row.seq);
  const v=(await call('GET','/api/audit/verify',null,o)).j;assert.equal(v.ok,false);assert.equal(v.at,row.seq);
  app.db.prepare('UPDATE audit SET detail=? WHERE seq=?').run('',row.seq); // restore, then try a deletion
  const r2=app.db.prepare("SELECT * FROM audit WHERE tenant_id='t1' ORDER BY seq LIMIT 1 OFFSET 3").get();app.db.prepare('DELETE FROM audit WHERE seq=?').run(r2.seq);
  assert.equal((await call('GET','/api/audit/verify',null,o)).j.ok,false);
});
test('every save is audited with the real identity of the person',async()=>{
  const rec=await login('nomsa@ubuhle.example'),o=await login('ruth@ubuhle.example');
  await call('PUT','/api/state',{patches:{tasks:{up:[{id:'TK_T1',type:'x',text:'audit me',due:'2026-11-18'}],del:[]}},events:[{action:'Task added',detail:'audit me',who:'Spoofed Name'}]},rec);
  const rows=(await call('GET','/api/audit?limit=20',null,await login('naomi@ubuhle.example'))).j.rows;
  const e=rows.find(r=>r.action==='Task added');assert.equal(e.who,'Nomsa Zulu');assert.ok(rows.find(r=>r.action==='Data saved'&&/tasks \+1/.test(r.detail)));
});
test('messages: duplicate prevention, invalid numbers fail permanently, retries with back-off then dead letter',async()=>{
  const t=await login('nomsa@ubuhle.example');
  const a=await call('POST','/api/outbox',{channel:'whatsapp',to:'+27825550101',body:'Hi',idem:'reminder24|A1'},t),b=await call('POST','/api/outbox',{channel:'whatsapp',to:'+27825550101',body:'Hi',idem:'reminder24|A1'},t);
  assert.ok(a.j.message);assert.equal(b.j.duplicate,true);
  const bad=await call('POST','/api/outbox',{channel:'whatsapp',to:'12',body:'Hi',idem:'k2'},t);assert.equal(bad.j.message.status,'dead');
  // find an id the simulated provider times out on, to exercise retry + dead letter
  const crypto=require('node:crypto');let id;const hashN=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h};
  const now=Date.now();for(let i=0;i<2000;i++){const cand='o_flaky'+i;if(hashN(cand)%23===0){id=cand;break}}
  app.db.prepare("INSERT INTO outbox(id,tenant_id,channel,to_addr,body,idem,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?)").run(id,'t1','whatsapp','+27825550101','x','flaky','queued',now,now);
  let m=await INT.deliver(app.db,id);assert.equal(m.status,'retry');assert.equal(m.attempts,1);assert.ok(m.next_at>now);
  for(let k=0;k<5;k++){app.db.prepare('UPDATE outbox SET next_at=0 WHERE id=?').run(id);m=await INT.deliver(app.db,id)}
  assert.equal(m.status,'dead');assert.equal(m.attempts,4);
  const r=await call('POST','/api/outbox/'+id+'/retry',{},await login('naomi@ubuhle.example'));assert.equal(r.s,200);
  assert.equal((await call('POST','/api/webhooks/receipt',{providerId:'x',status:'read'})).s,401);
  const ok=await call('POST','/api/outbox',{channel:'email',to:'a@b.co.za',body:'x',idem:'e1'},t);
  assert.equal((await call('POST','/api/webhooks/receipt',{providerId:ok.j.message.provider_id,status:'delivered'},null)).s,401);
  const wr=await fetch(base+'/api/webhooks/receipt',{method:'POST',headers:{'content-type':'application/json','x-webhook-key':'dev-webhook-key'},body:JSON.stringify({providerId:ok.j.message.provider_id,status:'delivered'})});assert.equal(wr.status,200);
});
test('the simulated card gateway is gone (cards go through PayFast); bank CSV import parses and de-duplicates ids',async()=>{
  const t=await login('nomsa@ubuhle.example');assert.equal((await call('POST','/api/payments/charge',{ref:'INV-1',amount:100},t)).s,404);
  const f=await login('ruth@ubuhle.example'),csv='date,description,amount\n2026-11-10,"EFT Thandi",1500.50\n2026-11-11,Card settlement,-200\nbad row';
  const l1=(await call('POST','/api/bank/import',{csv},f)).j.lines,l2=(await call('POST','/api/bank/import',{csv},f)).j.lines;assert.equal(l1.length,2);assert.deepEqual(l1.map(x=>x.id),l2.map(x=>x.id));
  assert.equal((await call('POST','/api/bank/import',{csv},t)).s,403);
});
test('backup then restore returns the data to that point; a safety copy is made first',async()=>{
  const o=await login('naomi@ubuhle.example'),bk=(await call('POST','/api/backups',{label:'before'},o)).j;
  const st=(await call('GET','/api/state',null,o)).j.state;await call('PUT','/api/state',{patches:{tasks:{up:[{id:'TK_R1',type:'x',text:'after backup',due:'2026-11-20'}],del:[]}}},o);
  assert.ok((await call('GET','/api/state',null,o)).j.state.tasks.some(x=>x.id==='TK_R1'));
  const n0=(await call('GET','/api/backups',null,o)).j.backups.length;assert.equal((await call('POST',`/api/backups/${bk.id}/restore`,{},o)).s,200);
  assert.ok(!(await call('GET','/api/state',null,o)).j.state.tasks.some(x=>x.id==='TK_R1'));assert.equal((await call('GET','/api/backups',null,o)).j.backups.length,n0+1);
  app.db.prepare('UPDATE backups SET sha=? WHERE id=?').run('0'.repeat(64),bk.id);assert.equal((await call('POST',`/api/backups/${bk.id}/restore`,{},o)).s,400,'corrupt backup refused');
});
test('full data export is owner only',async()=>{
  assert.equal((await call('GET','/api/export',null,await login('ruth@ubuhle.example'))).s,403);const r=await call('GET','/api/export',null,await login('naomi@ubuhle.example'));assert.equal(r.s,200);assert.ok(r.j.data.clients.length>100);
});
test('change password: needs current password, enforces policy, ends other sessions',async()=>{
  const t=await login('ruth@ubuhle.example');assert.equal((await call('POST','/api/auth/change',{old:'wrong',password:'Fresh#Pass2026'},t)).s,400);
  assert.equal((await call('POST','/api/auth/change',{old:'Salon#2026',password:'weak'},t)).s,400);assert.equal((await call('POST','/api/auth/change',{old:'Salon#2026',password:'Fresh#Pass2026'},t)).s,200);
  assert.equal((await call('GET','/api/me',null,t)).s,401);assert.ok(await login('ruth@ubuhle.example','Fresh#Pass2026'));
});
test('malformed and oversized requests get clean errors, not crashes',async()=>{
  const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:'{bad json'});assert.equal(r.status,400);
  assert.equal((await call('GET','/api/nope')).s,404);assert.equal((await call('POST','/api/seq',{key:'../etc'},await login('naomi@ubuhle.example'))).s,400);
  const html=await fetch(base+'/');assert.equal(html.status,200);assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal((await fetch(base+'/../server.js')).status,404);
});
test('rate limiting on sign-in',async()=>{
  const a2=createApp({port:0,dbFile:':memory:',demo:true,rate:5});await a2.bootstrap();const p=await a2.listen();let last;
  for(let i=0;i<8;i++){last=(await fetch('http://localhost:'+p+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'a@b.co',password:'x'})})).status}
  assert.equal(last,429);await a2.close();
});
