'use strict';
/* Invoices and receipts for the platform's own subscription charges (what a salon pays BeautyBusiness).
   If PLATFORM_VAT_NUMBER is set the document is a TAX INVOICE and the price is treated as VAT-INCLUSIVE; otherwise it is a RECEIPT with no VAT.
   Seller details come from the environment so they never sit in code:
     PLATFORM_COMPANY_NAME, PLATFORM_COMPANY_ADDRESS, PLATFORM_COMPANY_REG, PLATFORM_VAT_NUMBER, PLATFORM_VAT_RATE (default 15), PLATFORM_COMPANY_EMAIL */
const {rid}=require('./db');
const Store=require('./store');
const r2=(n)=>Math.round((+n+Number.EPSILON)*100)/100;
const esc=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const seller=()=>({name:process.env.PLATFORM_COMPANY_NAME||'BeautyBusiness',address:process.env.PLATFORM_COMPANY_ADDRESS||'',reg:process.env.PLATFORM_COMPANY_REG||'',vatNo:process.env.PLATFORM_VAT_NUMBER||'',email:process.env.PLATFORM_COMPANY_EMAIL||''});
const vatRate=()=>{const n=+(process.env.PLATFORM_VAT_RATE||15);return n>=0&&n<=30?n:15};
function split(gross){const s=seller();if(!s.vatNo)return {kind:'receipt',gross:r2(gross),vat:0,net:r2(gross),rate:0};
  const rate=vatRate(),vat=r2(gross*rate/(100+rate));return {kind:'tax_invoice',gross:r2(gross),vat,net:r2(gross-vat),rate}}
module.exports=function(db){
  const billing=(t)=>db.prepare('SELECT * FROM sub_billing WHERE tenant_id=?').get(t)||{};
  function saveBilling(t,b){
    const clean=(v,n)=>String(v||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
    const vatNo=clean(b.vatNo,20);if(vatNo&&!/^[0-9A-Za-z \-]{5,20}$/.test(vatNo))throw Object.assign(new Error('That VAT number does not look right.'),{code:400});
    const e=clean(b.email,120);if(e&&!/^\S+@\S+\.\S+$/.test(e))throw Object.assign(new Error('Enter a valid email address for invoices.'),{code:400});
    db.prepare('INSERT INTO sub_billing(tenant_id,name,address,vat_no,email) VALUES(?,?,?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET name=excluded.name,address=excluded.address,vat_no=excluded.vat_no,email=excluded.email')
      .run(t,clean(b.name,120),clean(b.address,300),vatNo,e);
    return billing(t);
  }
  /* called inside the payment transaction; one document per PayFast payment id */
  function issue(tenantId,{plan,amount,pfId,ts=Date.now()}){
    if(pfId&&db.prepare('SELECT 1 FROM sub_invoices WHERE pf_id=?').get(pfId))return null;
    const t=db.prepare('SELECT name FROM tenants WHERE id=?').get(tenantId),b=billing(tenantId),o=db.prepare("SELECT email FROM users WHERE tenant_id=? AND role='owner' ORDER BY created LIMIT 1").get(tenantId)||{};
    const x=split(amount),n=Store.seqNext(db,'platform','INV'),no=`BB-${new Date(ts).getFullYear()}-${String(n).padStart(6,'0')}`,id=rid('inv_');
    db.prepare('INSERT INTO sub_invoices(id,tenant_id,no,ts,plan,kind,gross,vat,net,vat_rate,pf_id,seller,buyer) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id,tenantId,no,ts,plan,x.kind,x.gross,x.vat,x.net,x.rate,pfId||null,JSON.stringify(seller()),JSON.stringify({name:b.name||t.name,address:b.address||'',vatNo:b.vat_no||'',email:b.email||o.email||''}));
    return {id,no,kind:x.kind};
  }
  const list=(t)=>db.prepare('SELECT id,no,ts,plan,kind,gross,vat,net FROM sub_invoices WHERE tenant_id=? ORDER BY ts DESC LIMIT 100').all(t);
  const get=(t,id)=>db.prepare('SELECT * FROM sub_invoices WHERE id=? AND tenant_id=?').get(id,t);
  const money=(n)=>'R'+Number(n).toLocaleString('en-ZA',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/ /g,' ');
  function html(inv){
    const s=JSON.parse(inv.seller),b=JSON.parse(inv.buyer),tax=inv.kind==='tax_invoice',d=new Date(inv.ts).toISOString().slice(0,10);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${tax?'Tax invoice':'Receipt'} ${esc(inv.no)}</title>
<style>body{font:15px/1.5 system-ui,Arial,sans-serif;color:#1d1a1c;max-width:720px;margin:32px auto;padding:0 20px}h1{font-size:1.6em;margin:0 0 4px}.row{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap}
table{width:100%;border-collapse:collapse;margin:22px 0}th,td{padding:9px 8px;border-bottom:1px solid #ddd;text-align:left}th:last-child,td:last-child{text-align:right}.tot td{border:0;padding:3px 8px}.big td{font-weight:700;font-size:1.1em}
.muted{color:#6b6468}button{padding:9px 16px;font:inherit;cursor:pointer}@media print{button{display:none}}</style></head><body>
<div class="row"><div><h1>${tax?'Tax invoice':'Receipt'}</h1><div class="muted">No. ${esc(inv.no)}<br>Date: ${d}</div></div>
<div style="text-align:right"><b>${esc(s.name)}</b><br>${esc(s.address).replace(/\n/g,'<br>')}${s.reg?`<br>Reg. no. ${esc(s.reg)}`:''}${s.vatNo?`<br>VAT no. ${esc(s.vatNo)}`:''}${s.email?`<br>${esc(s.email)}`:''}</div></div>
<div style="margin-top:22px"><div class="muted">Billed to</div><b>${esc(b.name)}</b>${b.address?'<br>'+esc(b.address).replace(/\n/g,'<br>'):''}${b.vatNo?`<br>VAT no. ${esc(b.vatNo)}`:''}${b.email?`<br>${esc(b.email)}`:''}</div>
<table><thead><tr><th>Description</th><th>${tax?'Amount excl. VAT':'Amount'}</th></tr></thead><tbody><tr><td>BeautyBusiness ${esc(inv.plan)} plan, one month</td><td>${money(tax?inv.net:inv.gross)}</td></tr></tbody></table>
<table class="tot" style="width:60%;margin-left:auto">${tax?`<tr><td>Subtotal</td><td>${money(inv.net)}</td></tr><tr><td>VAT ${inv.vat_rate}%</td><td>${money(inv.vat)}</td></tr>`:''}<tr class="big"><td>Total paid</td><td>${money(inv.gross)}</td></tr></table>
<p class="muted">Paid by card through PayFast.${tax?'':' This business is not VAT registered, so no VAT is charged.'}</p><button onclick="print()">Print or save as PDF</button></body></html>`;
  }
  return {issue,list,get,html,billing,saveBilling,split,seller};
};
