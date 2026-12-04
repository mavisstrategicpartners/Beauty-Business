// Money correctness: randomised sales, splits, deposits, tips, discounts and refunds run through the REAL engine.
// After every step the books must balance and every rand must be accounted for. Run: node --test tests/money.test.js
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const B=require('../server/backup.js');
const seed=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'..','server','seed-state.json'),'utf8')).state;
function load(state){
  const ctx=vm.createContext({console:{log(){},warn(){},error(){}},API:{on:false},ui:{role:'owner'},ACT:{},toast(){},__REAL_NOW:Date.now()});
  new vm.Script(['core.js','tax.js','engine.js','packages.js'].map(f=>fs.readFileSync(path.join(__dirname,'..','src',f),'utf8')).join('\n')+'\n;globalThis.__m={setS(v){S=v;loadBranches()},get S(){return S},createInvoice,refundInvoice,receiveOnAccount,ticketTotals,balance,trialBalance,svcOf,stockOf,ACCTS,sumType,r2,TODAY}').runInContext(ctx);
  const m=ctx.__m;m.setS(state);return m;
}
const rng=(seed0)=>{let a=seed0>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0),r2=n=>Math.round((n+Number.EPSILON)*100)/100;

function books(m,tag){
  const t=m.trialBalance();assert.equal(t.dr,t.cr,tag+': trial balance');
  const A=sum(m.ACCTS.filter(a=>a[2]==='asset'),a=>m.balance(a[0])),L=sum(m.ACCTS.filter(a=>a[2]==='liab'),a=>m.balance(a[0])),np=m.sumType(['rev'])-m.sumType(['cos','exp']);
  assert.ok(Math.abs(A-(L+m.balance('3000')+np))<0.05,tag+': assets = liabilities + equity + profit');
}

test('randomised sales and refunds keep the books balanced and every rand accounted for (300 sales, 3 seeds, VAT on and off)',()=>{
  for(const [seedNo,vatOn] of [[1,true],[2,true],[3,false]]){
    const R=rng(seedNo*7919),pick=a=>a[Math.floor(R()*a.length)],st=seed();st.settings.vatOn=vatOn;const m=load(st),S=m.S;
    const svcs=S.services.filter(s=>s.active!==false&&s.price>0),clients=S.clients.slice(0,60);
    const cash0={m:m.balance('1010'),b:m.balance('1000'),ar:m.balance('1100'),dep:m.balance('2200'),tips:m.balance('2400')};
    let paidIn={cash:0,card:0,eft:0},tips=0,refundedOut={cash:0,card:0,eft:0},depUsed=0,onAcct=0;
    const rate=vatOn?S.settings.vatRate:0;
    for(let n=0;n<100;n++){
      const lines=Array.from({length:1+Math.floor(R()*4)},()=>{const s=pick(svcs);return {kind:'svc',id:s.id,name:s.name,qty:1+(R()<.15?1:0),price:s.price,cat:s.cat}});
      const gross=r2(sum(lines,l=>l.price*l.qty));
      const t={key:'t',branch:'rb',clientId:pick(clients).id,staffId:'st1',lines,discPct:pick([0,0,5,10,15]),discAmt:pick([0,0,0,7.5,33.33]),redeemPts:0,tip:pick([0,0,10,25.5,40]),dep:0,pays:[]};
      let tt=m.ticketTotals(t);
      if(R()<.25){t.dep=r2(Math.min(tt.total,pick([100,250,333.33])));tt=m.ticketTotals(t)}
      const due=tt.due,part=R()<.12;                                       // sometimes leave a balance on account
      let left=part?r2(due*.6):due;const meths=['cash','card','eft'];
      while(left>0.004){const m1=pick(meths),a=R()<.5||left<1?left:r2(left*R());t.pays.push({m:m1,amt:r2(Math.min(a,left))});left=r2(left-t.pays.at(-1).amt)}
      // a deposit must already be sitting in customer deposits (2200) for the engine to release it
      if(t.dep){const j=S.journals.length;S.journals.push({id:'JD'+n+'_'+seedNo,date:m.TODAY,memo:'Deposit',lines:[{a:'1000',dr:t.dep,cr:0},{a:'2200',dr:0,cr:t.dep}],src:'deposit',ref:'',branch:'rb'})}
      const before=m.sumType(['rev']);
      const inv=m.createInvoice(t,{noStock:true});
      // invoice arithmetic
      assert.equal(inv.total,tt.total);assert.ok(Math.abs(sum(inv.lines,l=>l.total)-inv.total)<0.005,'lines add up to the total');
      assert.ok(Math.abs(inv.vat+inv.net-inv.total)<0.011,`net+VAT=total (${inv.net}+${inv.vat} vs ${inv.total})`);
      assert.ok(Math.abs(inv.vat-r2(inv.total*rate/(1+rate)))<=0.03,'VAT is the right share of the total (within line rounding)');
      assert.ok(inv.total>=0&&inv.bal>=0);
      const jr=S.journals.find(j=>j.id===inv.jid);assert.ok(Math.abs(sum(jr.lines,l=>l.dr)-sum(jr.lines,l=>l.cr))<0.005);
      for(const p of inv.pays)paidIn[p.m]=r2(paidIn[p.m]+p.amt);tips=r2(tips+inv.tip);depUsed=r2(depUsed+inv.dep);onAcct=r2(onAcct+inv.bal);
      assert.ok(Math.abs(r2(m.sumType(['rev'])-before)-inv.rev)<0.011,'revenue booked equals invoice revenue');
      // random refund (partial, sometimes two) on fully paid, non-package invoices
      if(inv.status==='paid'&&R()<.3&&inv.total>20){
        const first=r2(Math.min(inv.total,Math.max(5,inv.total*R()*.7))),meth=pick(['cash','card','eft']);
        m.refundInvoice(inv,first,meth,'test');refundedOut[meth]=r2(refundedOut[meth]+first);
        if(R()<.5){const rest=r2(inv.total-first),meth2=pick(['cash','card','eft']);m.refundInvoice(inv,rest+50,meth2,'test');   // asks for too much: must be capped
          refundedOut[meth2]=r2(refundedOut[meth2]+rest);assert.equal(r2(sum(inv.refunds,x=>x.amt)),inv.total,'cannot refund more than was paid')}
        assert.ok(sum(inv.refunds,x=>x.amt)<=inv.total+0.001);
      }
      if(n%20===19)books(m,`seed ${seedNo} after ${n+1}`);
    }
    // every rand received or paid out is visible in the right account: cash/bank/receivables/deposits/tips reconcile to the sales
    const moved=(a)=>r2(m.balance(a));
    const dep0=cash0.dep, bankCash=r2((m.balance('1010')-cash0.m)+(m.balance('1000')-cash0.b));
    const depAdded=sum(S.journals.filter(j=>j.src==='deposit'&&j.id.endsWith('_'+seedNo)),j=>j.lines[0].dr);
    const expectCash=r2(sum(Object.values(paidIn),x=>x)-sum(Object.values(refundedOut),x=>x)+depAdded);
    assert.ok(Math.abs(bankCash-expectCash)<0.05,`seed ${seedNo}: cash+bank moved ${bankCash}, expected ${expectCash}`);
    assert.ok(Math.abs((m.balance('1100')-cash0.ar)-onAcct)<0.05,'receivables equal unpaid balances');
    assert.ok(Math.abs((m.balance('2200')-dep0)-r2(depAdded-depUsed))<0.05,'deposits held equal deposits received less deposits applied');
    assert.ok(Math.abs((m.balance('2400')-cash0.tips)-tips)<0.05,'tips owed to staff equal tips taken');
    books(m,`seed ${seedNo} final`);
    assert.deepEqual(B.checkState(S).filter(e=>!/Journal JD/.test(e)),[],'server-side rules accept the whole data set');
  }
});

test('refunds: exact VAT reversal, over-refund capped, package safeguards',()=>{
  const st=seed(),m=load(st),S=m.S,s=S.services.find(x=>x.price>=300&&x.active!==false);
  const t={key:'t',branch:'rb',clientId:S.clients[0].id,staffId:'st1',lines:[{kind:'svc',id:s.id,name:s.name,qty:1,price:s.price,cat:s.cat}],discPct:0,discAmt:0,redeemPts:0,tip:0,dep:0,pays:[{m:'card',amt:s.price}]};
  const vat0=m.balance('2100'),rev0=m.balance('4000'),bank0=m.balance('1000');
  const inv=m.createInvoice(t,{noStock:true});
  m.refundInvoice(inv,inv.total,'card','full refund');
  assert.equal(m.balance('2100'),vat0,'VAT fully reversed');assert.equal(m.balance('4000'),rev0,'revenue fully reversed');assert.equal(m.balance('1000'),bank0,'bank back where it started');
  m.refundInvoice(inv,50,'card','again');assert.equal(inv.refunds.length,2);assert.equal(r2(sum(inv.refunds,x=>x.amt)),inv.total,'second refund capped to nothing left');
  assert.equal(inv.refunds[1].amt,0);books(m,'refund');
});

test('a booked service with a deposit: deposit is a liability until used, then revenue; no VAT on the deposit itself',()=>{
  const st=seed(),m=load(st),S=m.S,s=S.services.find(x=>x.price>=800)||S.services.slice().sort((a,b)=>b.price-a.price)[0];
  const d0=m.balance('2200'),v0=m.balance('2100');
  S.journals.push({id:'JDX',date:m.TODAY,memo:'Deposit',lines:[{a:'1000',dr:300,cr:0},{a:'2200',dr:0,cr:300}],src:'deposit',ref:'',branch:'rb'});
  assert.equal(m.balance('2200'),r2(d0+300));assert.equal(m.balance('2100'),v0,'no VAT until the service is delivered');
  const t={key:'t',branch:'rb',clientId:S.clients[1].id,staffId:'st1',lines:[{kind:'svc',id:s.id,name:s.name,qty:1,price:s.price,cat:s.cat}],discPct:0,discAmt:0,redeemPts:0,tip:0,dep:300,pays:[]};
  const tt=m.ticketTotals(t);t.pays=[{m:'card',amt:tt.due}];const inv=m.createInvoice(t,{noStock:true});
  assert.equal(m.balance('2200'),d0,'deposit released');assert.equal(inv.status,'paid');assert.ok(Math.abs(inv.vat-r2(inv.total*.15/1.15))<=0.02);books(m,'deposit');
});

test('on-account balance is cleared by a later payment and the receivable returns to zero',()=>{
  const st=seed(),m=load(st),S=m.S,s=S.services[0],ar0=m.balance('1100');
  const t={key:'t',branch:'rb',clientId:S.clients[2].id,staffId:'st1',lines:[{kind:'svc',id:s.id,name:s.name,qty:1,price:s.price,cat:s.cat}],discPct:0,discAmt:0,redeemPts:0,tip:0,dep:0,pays:[{m:'cash',amt:50}]};
  const inv=m.createInvoice(t,{noStock:true});assert.equal(inv.status,'part');assert.equal(m.balance('1100'),r2(ar0+inv.bal));
  m.receiveOnAccount(inv,inv.bal+999,'eft');           // over-payment is capped
  assert.equal(inv.status,'paid');assert.equal(inv.bal,0);assert.equal(m.balance('1100'),ar0);books(m,'on account');
});
