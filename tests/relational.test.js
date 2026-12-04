// Relational storage: records live in real tables with real rules. Runs on SQLite, or on PostgreSQL with BB_TEST_PG=postgres://...
// Run: node --test tests/relational.test.js
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createApp}=require('../server/server.js'),Store=require('../server/store.js'),B=require('../server/backup.js');
const stable=(v)=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x);
const mk=async(o={})=>{const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:1e5,bookLimit:1e5,...o});await app.bootstrap();return app};
const refuses=(fn,re)=>assert.throws(fn,(e)=>re.test(e.message+' '+(e.code||'')+' '+(e.constraint||'')));

test('every record type reads back exactly as it was written, in the same order, with its lines',async()=>{
  const app=await mk();try{
    const seed=JSON.parse(fs.readFileSync(path.join(__dirname,'..','server','seed-state.json'),'utf8')).state;
    const st=Store.loadAll(app.db,'t1');
    for(const k of ['clients','appts','invoices','journals','services','staff','stock','msgs','members','pkgs'])assert.ok(st[k].length>0,k+' has records');
    assert.equal(Store.loadAll(app.db,'t1').appts.length,st.appts.length);
    const inv=st.invoices.find(i=>i.lines.length>1&&i.pays.length);assert.ok(inv,'an invoice with several lines and payments');
    const j=st.journals.find(x=>x.lines.length>=2);
    const rows=app.db.prepare('SELECT COUNT(*) c FROM invoice_lines WHERE tenant_id=? AND parent_id=?').get('t1',inv.id).c;assert.equal(rows,inv.lines.length,'invoice lines are rows of their own');
    assert.equal(app.db.prepare('SELECT COUNT(*) c FROM journal_lines WHERE tenant_id=? AND parent_id=?').get('t1',j.id).c,j.lines.length);
    // writing the same data again changes nothing; order is kept through insert at the front, in the middle, and removal
    Store.writeKeys(app.db,'t1',st,Store.ALL);assert.equal(stable(Store.loadAll(app.db,'t1')),stable(st));
    const next=Store.loadAll(app.db,'t1');
    const newest={...next.msgs[0],id:'M-new-front',key:'k-front'},mid={...next.msgs[5],id:'M-new-mid',key:'k-mid'};
    next.msgs.unshift(newest);next.msgs.splice(6,0,mid);const gone=next.msgs.splice(10,1)[0];
    Store.writeKeys(app.db,'t1',next,['msgs']);
    const back=Store.loadAll(app.db,'t1').msgs;assert.deepEqual(back.map(m=>m.id),next.msgs.map(m=>m.id));assert.ok(!back.find(m=>m.id===gone.id));
  }finally{await app.close()}});

test('only the rows that changed are rewritten',async()=>{
  const app=await mk();try{
    const before=new Map(app.db.prepare("SELECT id,h FROM clients WHERE tenant_id='t1'").all().map(r=>[r.id,r.h]));
    const st=Store.loadAll(app.db,'t1');st.clients[3].pref='Prefers mornings, no scented products';Store.writeKeys(app.db,'t1',st,['clients']);
    const after=app.db.prepare("SELECT id,h FROM clients WHERE tenant_id='t1'").all();
    assert.deepEqual(after.filter(r=>before.get(r.id)!==r.h).map(r=>r.id),[st.clients[3].id]);
    assert.equal(Store.loadAll(app.db,'t1').clients[3].pref,'Prefers mornings, no scented products');
  }finally{await app.close()}});

test('the database itself refuses a duplicate invoice number, a double-booked stylist, and records that point at nothing',async()=>{
  const app=await mk();try{
    const st=Store.loadAll(app.db,'t1'),db=app.db;
    // 1. two invoices with the same number
    const dup=JSON.parse(JSON.stringify(st.invoices[0]));dup.id='INV-DUP';
    refuses(()=>Store.writeKeys(db,'t1',{...st,invoices:[...st.invoices,dup]},['invoices']),/UNIQUE|unique|duplicate|23505/);
    assert.equal(Store.loadAll(db,'t1').invoices.length,st.invoices.length,'nothing was saved');
    // 2. the same stylist at the same time on the same day
    const a=st.appts.find(x=>x.type==='appt'&&!['cancelled','no_show'].includes(x.status)&&x.staffId&&x.staffId!=='any'),twin={...JSON.parse(JSON.stringify(a)),id:'A-TWIN'};
    refuses(()=>Store.writeKeys(db,'t1',{...st,appts:[...st.appts,twin]},['appts']),/UNIQUE|unique|duplicate|23505/);
    // a cancelled booking in the same slot is fine
    Store.writeKeys(db,'t1',{...st,appts:[...st.appts,{...twin,status:'cancelled'}]},['appts']);
    // 3. a booking for a client that does not exist
    const ghost={...JSON.parse(JSON.stringify(a)),id:'A-GHOST',clientId:'NO-SUCH-CLIENT',start:300};
    refuses(()=>Store.writeKeys(db,'t1',{...st,appts:[...Store.loadAll(db,'t1').appts,ghost]},['appts']),/FOREIGN|foreign|23503/);
    // 4. a negative journal amount
    const bad=Store.loadAll(db,'t1');bad.journals[0].lines[0].dr=-5;
    refuses(()=>Store.writeKeys(db,'t1',bad,['journals']),/CHECK|check|23514/);
  }finally{await app.close()}});

test('an older database (records as JSON documents) is converted once, with a safety copy, and nothing changes; an unconvertible one is left untouched',async(t)=>{
  if(process.env.BB_TEST_PG)return t.skip('SQLite file databases only');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bb-legacy-')),file=path.join(dir,'old.db');
  let app=await mk({dbFile:file,secret:'s'});const before=Store.loadAll(app.db,'t1');
  // turn it back into the old layout: one JSON document per record type, no rows in the new tables
  const {ENT}=require('../server/schema.js');
  for(const k of Object.keys(ENT)){app.db.prepare('UPDATE state SET json=? WHERE tenant_id=? AND key=?').run(JSON.stringify(before[k]),'t1',k);}
  app.db.tx(()=>{for(const e of Object.values(ENT))app.db.exec(`DELETE FROM "${e.table}"`)});
  await app.close();
  app=createApp({port:0,dbFile:file,secret:'s'});
  assert.equal(stable(Store.loadAll(app.db,'t1')),stable(before),'identical after conversion');
  assert.deepEqual(B.checkState(Store.loadAll(app.db,'t1')),[]);
  assert.ok(fs.readdirSync(dir).some(f=>/^old\.db\.before-relational-/.test(f)),'safety copy made first');
  assert.equal(app.db.prepare("SELECT COUNT(*) c FROM state WHERE tenant_id='t1' AND json!='\"@rel\"' AND key IN ('clients','appts','invoices','journals')").get().c,0);
  await app.close();
  // two bookings for the same stylist at the same time cannot be converted: the conversion stops, the old data stays as it was
  const file2=path.join(dir,'bad.db');let b=await mk({dbFile:file2,secret:'s'});const s2=Store.loadAll(b.db,'t1');
  const a=s2.appts.find(x=>x.type==='appt'&&!['cancelled','no_show'].includes(x.status)&&x.staffId!=='any');s2.appts.push({...a,id:'A-DOUBLE'});
  for(const k of Object.keys(ENT))b.db.prepare('UPDATE state SET json=? WHERE tenant_id=? AND key=?').run(JSON.stringify(s2[k]),'t1',k);
  b.db.tx(()=>{for(const e of Object.values(ENT))b.db.exec(`DELETE FROM "${e.table}"`)});await b.close();
  assert.throws(()=>createApp({port:0,dbFile:file2,secret:'s'}),/UNIQUE|unique|double/i);
  const raw=new (require('node:sqlite').DatabaseSync)(file2,{readOnly:true});assert.ok(JSON.parse(raw.prepare("SELECT json FROM state WHERE tenant_id='t1' AND key='appts'").get().json).some(x=>x.id==='A-DOUBLE'),'old data untouched');raw.close();
});
