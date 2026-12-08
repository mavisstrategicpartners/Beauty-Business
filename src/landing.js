/* ============ Public front page (shown before sign-in). Wording of the modules, roles and structure is taken
   word for word from the BeautyBusiness Dashboard planning document. ============ */
const PLAN_MODULES=[
 ['cal','Booking & Appointment Management','Online and staff-assisted bookings, calendar availability, deposits, rescheduling, cancellations, reminders, waiting lists, and prevention of double-booking.'],
 ['users','Client Management (CRM)','Client profiles, visit history, consultation notes, preferences, relevant allergies, consent and communication preferences, care follow-ups and complaints.'],
 ['scissors','Services, Pricing & Resources','Service menu, duration, pricing, add-ons, staff skills, rooms/chairs/equipment, and branch-specific settings'],
 ['badge','Staff & Attendance','Staff profiles, roles, skills, rosters, clock-in/out, leave, attendance approvals and availability'],
 ['receipt','Checkout, Invoices & Payments','Invoices, receipts, deposits, balances, cash/card/EFT/split payments, discounts, refunds and approval controls'],
 ['box','Stock & Purchasing','Retail and consumable stock, usage linked to services, suppliers, purchase orders, stock transfers, wastage and low-stock alerts'],
 ['wallet','Commissions & Payroll','Configurable commission rules, shared-service attribution, salary/commission arrangements, payroll runs and payslips'],
 ['book','Accounting & Financial Management','Integrated double-entry ledger, expenses, receivables/payables, bank reconciliation, tax configuration and financial statements'],
 ['heart','Client Care, Loyalty & Marketing','Birthday/anniversary greetings, post-visit thank-you messages, review links, loyalty, promotions, campaigns and follow-up tasks'],
 ['chart','Dashboards, Reports & Analytics','Role-based views for owner, manager, reception, finance, stock lead, client care and practitioners; KPIs and drill-down reporting'],
 ['gear','Settings, Integrations & Administration','Business onboarding, permissions, branches, messaging/email connections, subscription controls, audit logs, backups and platform administration'],
];
const PLAN_TILES=[0,4,8,9];                 // the four modules shown as large tiles
const PLAN_ORDER=['Bookings & Calendar','Clients & CRM','Services & Pricing','Staff & Attendance','Stock & Purchasing','Checkout & Payments','Payroll & Commissions','Accounting','Marketing & Client Care','Reports & Analytics','Settings & Integrations'];
function landingMock(){
  const cols=[['Thandi','#B83A66'],['Lerato','#7B5CC4'],['Sipho','#2F7FB8'],['Anele','#2E9A74']];
  const blocks=[[0,10,50,'Cut & style','Sample client'],[0,70,60,'Treatment','Sample client'],[1,30,90,'Full colour','Sample client'],[2,0,45,'Blow-dry','Sample client'],[2,60,70,'Braids','Sample client'],[3,20,60,'Manicure','Sample client'],[3,100,40,'Lash lift','Sample client']];
  return `<div class="lp-cal" role="img" aria-label="Sample calendar with four staff columns and colour-coded appointments"><div class="lp-cal-top"><span class="lp-pill">Add new</span><span class="lp-pill ghost">All staff</span><span class="lp-pill ghost">Today</span><span class="lp-seg"><b>Day</b><i>Week</i></span></div>
  <div class="lp-cols">${cols.map((c,i)=>`<div class="lp-col"><div class="lp-colh">${c[0]}</div><div class="lp-colb">${blocks.filter(b=>b[0]===i).map(b=>`<div class="lp-blk" style="top:${b[1]*1.1}px;height:${b[2]*1.1}px;--c:${c[1]}"><b>${b[3]}</b><span>${b[4]}</span></div>`).join('')}</div></div>`).join('')}</div></div>`;
}
function showLanding(){
  const L=$('#landing');if(!L)return showLogin('in');
  $('#login').hidden=true;document.body.classList.add('locked');L.hidden=false;
  const demo=!API.on;
  L.innerHTML=`<a class="skip-link" href="#lp-main" data-a="land_go" data-t="lp-main">Skip to content</a>
  <header class="lp-head"><div class="lp-w lp-nav"><div class="brand lp-brand" style="padding:0"><div class="logo">B</div><div><b>BeautyBusiness</b><small>Dashboard</small></div></div>
   <nav aria-label="Website"><a href="#lp-features" data-a="land_go" data-t="lp-features">Features</a><a href="#lp-modules" data-a="land_go" data-t="lp-modules">Modules</a><a href="#lp-roles" data-a="land_go" data-t="lp-roles">Roles</a><a href="#lp-why" data-a="land_go" data-t="lp-why">Why us</a></nav>
   <button class="btn lp-login" data-a="land_login">Login</button>${demo?'<button class="btn pri lp-cta" data-a="land_demo">Try the demo</button>':''}</div></header>
  <main id="lp-main" tabindex="-1">
  <section class="lp-hero lp-w"><h1>Everything the salon does, in one place.</h1><p class="lp-sub">A centralised salon management platform that brings daily salon operations into one system.</p>
   <div class="lp-actions">${demo?'<button class="btn pri lp-big" data-a="land_demo">Try the demo</button>':''}<button class="btn lp-big" data-a="land_login">Login</button></div>
   <div class="lp-shot">${landingMock()}<div class="lp-phone" aria-hidden="true"><div class="lp-phone-n"></div><div class="lp-ph-h">Today</div><div class="lp-ph-b" style="--c:#B83A66"><b>Cut & style</b><span>09:30</span></div><div class="lp-ph-b" style="--c:#7B5CC4"><b>Full colour</b><span>10:30</span></div><div class="lp-ph-b" style="--c:#2F7FB8"><b>Blow-dry</b><span>12:30</span></div></div></div><p class="lp-cap">Sample screen with made-up appointments.</p></section>
  <section class="lp-band" id="lp-what"><div class="lp-w lp-narrow"><h2>What do we do?</h2><span class="lp-rule"></span>
   <p>The goal is to develop a centralised salon management platform that brings daily salon operations into one system. The dashboard will help manage appointments, clients, staff, services, stock, payments, payroll, accounting, marketing, and business performance. The system will be designed to be clear, secure, mobile-friendly, and scalable.</p></div></section>
  <section class="lp-tiles" id="lp-features" aria-label="Highlights">${PLAN_TILES.map(i=>`<article><span class="lp-ic">${ico(PLAN_MODULES[i][0])}</span><h3>${PLAN_MODULES[i][1]}</h3><p>${PLAN_MODULES[i][2]}</p></article>`).join('')}</section>
  <section class="lp-w lp-modsec" id="lp-modules"><h2>Core Modules &amp; What They Will Do</h2><span class="lp-rule"></span>
   <div class="lp-mods">${PLAN_MODULES.map((m,i)=>`<article><span class="lp-ic soft">${ico(m[0])}</span><h3>${i+1}) ${m[1]}</h3><p>${m[2]}</p></article>`).join('')}</div></section>
  <section class="lp-w lp-struct" aria-label="System structure"><h2>Proposed System Structure</h2><span class="lp-rule"></span>
   <div class="lp-flow"><div class="lp-f1">BEAUTYBUSINESS DASHBOARD</div><div class="lp-f2">Business Owner / Platform Admin</div><div class="lp-f2">Main Dashboard &amp; Navigation</div><div class="lp-f2">Operational Modules</div>
    <div class="lp-f3">${PLAN_ORDER.map(n=>`<span>${n}</span>`).join('')}</div><div class="lp-f4">Shared Foundation: Database • Authentication • Permissions • Notifications • Audit Logs • Backups</div></div></section>
  <section class="lp-w" id="lp-roles"><h2>User Roles &amp; Access</h2><span class="lp-rule"></span>
   <div class="lp-tw"><table><thead><tr><th scope="col">Role</th><th scope="col">Typical Access</th></tr></thead><tbody>${['owner','manager','reception','stylist','finance','stock','admin'].map(k=>`<tr><th scope="row">${ROLES[k].name}</th><td>${ROLES[k].blurb}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="lp-w lp-why" id="lp-why"><h2>Why BeautyBusiness?</h2><span class="lp-rule"></span>
   <div class="lp-whyg"><div class="lp-mockwrap">${landingMock()}</div><ul class="lp-list">
    <li>Clients can book online, and the calendar prevents double-booking</li><li>Responsive on desktop, tablet and mobile</li><li>Secure sign-in, password recovery and role-based access permissions</li><li>Business and branch data isolation</li><li>Audit trails, backups, restore testing and data export</li></ul></div>
   <div class="lp-actions"><button class="btn pri lp-big" data-a="land_login">Login</button></div></section>
  </main>
  <footer class="lp-foot"><div class="lp-w"><b>BeautyBusiness Dashboard</b> · Salon management in one system · <a href="/legal/terms">Terms</a> · <a href="/legal/privacy">Privacy</a> · <a href="/legal/refunds">Refunds</a></div></footer>`;
  L.scrollTop=0;
}
ACT.land_go=el=>{const t=document.getElementById(el.dataset.t);if(t){t.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});if(el.dataset.t==='lp-main')t.focus({preventScroll:true})}};
ACT.land_login=()=>{$('#landing').hidden=true;showLogin('in')};
ACT.land_demo=()=>{$('#landing').hidden=true;showLogin('in');setTimeout(()=>{const b=document.querySelector('[data-a="preview_as"][data-r="owner"]');if(b)b.click()},0)};
