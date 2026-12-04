'use strict';
/* The business records as relational tables.
   Each record type has its own table with real, typed columns for the fields the business reasons about and queries on
   (dates, amounts, statuses, who and which branch), uniqueness and foreign-key rules, and lines (invoice lines, journal lines,
   appointment services, purchase-order lines) in child tables. Fields that are only descriptive (preferences, consent detail,
   skills, per-branch stock quantities) are kept together in a small JSON "extra" column on the same row.
   Types: text, ref (non-empty text), num, bool (stored 0/1). A field that does not fit its column type stays in "extra", so nothing is lost. */
const ENT={
  clients:{c:{name:'text',phone:'text',email:'text',bday:'text',joined:'text',branch:'text',src:'text',w:'num',ptsAdj:'num',vip:'bool'},idx:['phone']},
  staff:{c:{name:'text',title:'text',branch:'text',emp:'text',base:'num',paye:'num',bookable:'bool',phone:'text',dob:'text',color:'text',active:'bool'}},
  services:{c:{name:'text',cat:'text',skill:'text',res:'text',dur:'num',price:'num',w:'num',active:'bool',addon:'bool'}},
  appts:{c:{type:'text',branch:'text',date:'text',start:'num',dur:'num',staffId:'text',clientId:'ref',status:'text',src:'text',invId:'text',notes:'text',depositDue:'num',depositPaid:'bool',created:'num'},
    fk:{clientId:'clients'},idx:['date','staff_id,date','client_id'],
    kids:{lines:{table:'appt_lines',c:{svcId:'text'}}},
    unique:{name:'appts_no_double_booking',cols:'staff_id,date,start',where:`"type"='appt' AND "status" NOT IN ('cancelled','no_show') AND "staff_id" IS NOT NULL AND "staff_id"<>'any'`}},
  invoices:{c:{no:'ref',date:'text',time:'num',branch:'text',clientId:'ref',apptId:'text',staffId:'text',assistId:'text',assistPct:'num',gross:'num',disc:'num',redeem:'num',total:'num',vat:'num',net:'num',rev:'num',dep:'num',tip:'num',bal:'num',status:'text',walkin:'bool',jid:'text'},
    fk:{clientId:'clients'},idx:['date','client_id'],uniq:[['no']],
    kids:{lines:{table:'invoice_lines',c:{kind:'text',name:'text',qty:'num',gross:'num',total:'num',vat:'num',net:'num',cat:'text',cost:'num',rev:'num'}},pays:{table:'invoice_pays',c:{m:'text',amt:'num'}},refunds:{table:'invoice_refunds',c:{}}}},
  journals:{c:{date:'text',memo:'text',src:'text',ref:'text',branch:'text'},idx:['date'],
    kids:{lines:{table:'journal_lines',c:{a:'text',dr:'num',cr:'num',m:'text'},check:'"dr">=0 AND "cr">=0'}}},
  expenses:{c:{date:'text',payee:'text',acct:'text',pay:'text',branch:'text',jid:'text',note:'text',amt:'num',vat:'num'}},
  payables:{c:{payee:'text',ref:'text',date:'text',due:'text',exid:'text',amt:'num',paid:'num'}},
  pos:{c:{branch:'text',supId:'text',date:'text',status:'text',receivedOn:'text',total:'num'},kids:{lines:{table:'po_lines',c:{stockId:'text',qty:'num',cost:'num'}}}},
  stockLog:{noid:true,c:{date:'text',item:'text',branch:'text',reason:'text',by:'text',delta:'num'}},
  leaves:{c:{staffId:'text',from:'text',to:'text',type:'text',status:'text',note:'text'}},
  attendance:{c:{staffId:'text',date:'text',in:'num',out:'num',status:'text',approved:'bool'}},
  msgs:{c:{ts:'num',clientId:'text',channel:'text',kind:'text',key:'text',text:'text',status:'text',apptId:'text'},idx:['key']},
  tasks:{c:{type:'text',clientId:'text',text:'text',due:'text',status:'text',assignee:'text'}},
  notes:{c:{clientId:'text',date:'text',staffId:'text',kind:'text',text:'text'}},
  complaints:{c:{clientId:'text',date:'text',text:'text',status:'text',owner:'text'}},
  waitlist:{c:{clientId:'text',svcId:'text',staffId:'text',date:'text',note:'text',status:'text'}},
  approvals:{c:{type:'text',text:'text',by:'text',at:'num',status:'text',clientId:'text',pct:'num',amt:'num',invId:'text'}},
  campaigns:{c:{name:'text',seg:'text',date:'text',tpl:'text',reach:'num',sent:'num',booked:'num',revenue:'num'}},
  statements:{c:{date:'text',desc:'text',type:'text',amt:'num',rec:'bool',fee:'num',feePosted:'bool'}},
  integrations:{c:{name:'text',desc:'text',status:'text',health:'text'}},
  suppliers:{c:{name:'text',contact:'text',phone:'text',terms:'text'}},
  stock:{c:{name:'text',type:'text',unit:'text',sup:'text',min:'num',par:'num',cost:'num',price:'num'}},
  autos:{c:{name:'text',trigger:'text',channel:'text',tpl:'text',note:'text',on:'bool',sent:'num'}},
  pkgs:{c:{clientId:'text',defId:'text',name:'text',status:'text',invNo:'text',bought:'text',expires:'text',sessions:'num',used:'num',paidNet:'num',valuePer:'num'}},
  members:{c:{clientId:'text',defId:'text',name:'text',status:'text',pay:'text',start:'text',nextBill:'text',branch:'text',fee:'num',discPct:'num',failures:'num'}},
  pkgDefs:{c:{name:'text',sessions:'num',price:'num',validDays:'num',active:'bool'}},
  memDefs:{c:{name:'text',fee:'num',discPct:'num',autoCard:'bool',active:'bool'}},
};
const snake=(s)=>s.replace(/[A-Z]/g,m=>'_'+m.toLowerCase());
const q=(s)=>'"'+s+'"';
const SQLT={text:'TEXT',ref:'TEXT',num:'DOUBLE PRECISION',bool:'INTEGER'};
for(const [name,e] of Object.entries(ENT)){e.table=name.toLowerCase();e.cols=Object.entries(e.c).map(([f,t])=>({f,t,col:snake(f)}));
  for(const k of Object.values(e.kids||{}))k.cols=Object.entries(k.c).map(([f,t])=>({f,t,col:snake(f)}))}
const colDefs=(cols)=>cols.map(c=>`${q(c.col)} ${SQLT[c.t]}`).join(',');
/* DDL written once in SQLite flavour; db.js translates it for PostgreSQL. */
function ddl(){
  const out=[];
  for(const [name,e] of Object.entries(ENT)){
    const fk=Object.entries(e.fk||{}).map(([f,to])=>`,FOREIGN KEY("tenant_id",${q(snake(f))}) REFERENCES ${q(ENT[to].table)}("tenant_id","id") DEFERRABLE INITIALLY DEFERRED`).join('');
    out.push(`CREATE TABLE IF NOT EXISTS ${q(e.table)}("tenant_id" TEXT NOT NULL REFERENCES tenants(id),"id" TEXT NOT NULL,"ord" DOUBLE PRECISION NOT NULL,"h" TEXT NOT NULL,${colDefs(e.cols)}${e.cols.length?',':''}"extra" TEXT NOT NULL DEFAULT '{}',PRIMARY KEY("tenant_id","id")${fk})`);
    for(const u of e.uniq||[])out.push(`CREATE UNIQUE INDEX IF NOT EXISTS ${q(e.table+'_u_'+u.join('_'))} ON ${q(e.table)}("tenant_id",${u.map(x=>q(snake(x))).join(',')})`);
    if(e.unique)out.push(`CREATE UNIQUE INDEX IF NOT EXISTS ${q(e.unique.name)} ON ${q(e.table)}("tenant_id",${e.unique.cols.split(',').map(q).join(',')}) WHERE ${e.unique.where}`);
    out.push(`CREATE INDEX IF NOT EXISTS ${q(e.table+'_ord')} ON ${q(e.table)}("tenant_id","ord")`);
    for(const ix of e.idx||[])out.push(`CREATE INDEX IF NOT EXISTS ${q(e.table+'_i_'+ix.replace(/,/g,'_'))} ON ${q(e.table)}("tenant_id",${ix.split(',').map(q).join(',')})`);
    for(const k of Object.values(e.kids||{}))out.push(`CREATE TABLE IF NOT EXISTS ${q(k.table)}("tenant_id" TEXT NOT NULL,"parent_id" TEXT NOT NULL,"n" INTEGER NOT NULL,${colDefs(k.cols)}${k.cols.length?',':''}"extra" TEXT NOT NULL DEFAULT '{}',PRIMARY KEY("tenant_id","parent_id","n"),FOREIGN KEY("tenant_id","parent_id") REFERENCES ${q(e.table)}("tenant_id","id") ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED${k.check?`,CHECK(${k.check})`:''})`);
  }
  return out;
}
/* PostgreSQL only: the database itself refuses an unbalanced journal when the transaction commits. */
const PG_ONLY=[
  `CREATE OR REPLACE FUNCTION bb_journal_balanced() RETURNS trigger AS $f$
   DECLARE t TEXT; j TEXT; d DOUBLE PRECISION; c DOUBLE PRECISION;
   BEGIN
     IF TG_OP='DELETE' THEN t:=OLD.tenant_id; j:=OLD.parent_id; ELSE t:=NEW.tenant_id; j:=NEW.parent_id; END IF;
     SELECT COALESCE(SUM("dr"),0),COALESCE(SUM("cr"),0) INTO d,c FROM journal_lines WHERE tenant_id=t AND parent_id=j;
     IF abs(d-c)>0.005 THEN RAISE EXCEPTION 'journal % does not balance (debits %, credits %)',j,d,c USING ERRCODE='23514'; END IF;
     RETURN NULL;
   END $f$ LANGUAGE plpgsql`,
  `DO $f$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='journal_lines_balanced' AND tgrelid='journal_lines'::regclass) THEN
     CREATE CONSTRAINT TRIGGER journal_lines_balanced AFTER INSERT OR UPDATE OR DELETE ON journal_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bb_journal_balanced();
   END IF; END $f$`,
];
module.exports={ENT,ddl,PG_ONLY,snake,q};
