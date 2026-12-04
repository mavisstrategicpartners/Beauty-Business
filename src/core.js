'use strict';
/* ============ utilities ============ */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const API={on:false,user:null,events:[]};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NB=' ';
const R=n=>{n=+n||0;const neg=n<0;const r=Math.abs(Math.round(n*100)/100);const [i,d]=r.toFixed(2).split('.');return (neg?'-':'')+'R'+i.replace(/\B(?=(\d{3})+(?!\d))/g,NB)+(d==='00'?'':'.'+d)};
const R2=n=>{n=+n||0;const neg=n<0;const [i,d]=Math.abs(Math.round(n*100)/100).toFixed(2).split('.');return (neg?'-':'')+'R'+i.replace(/\B(?=(\d{3})+(?!\d))/g,NB)+'.'+d};
const Rk=n=>Math.abs(n)>=10000?'R'+(Math.round(n/100)/10).toLocaleString('en-US')+'k':R(n);
const r2=n=>Math.round((+n+Number.EPSILON)*100)/100;
const pad=n=>String(n).padStart(2,'0');
const ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const dow=s=>pd(s).getDay();
const diffD=(a,b)=>Math.round((pd(a)-pd(b))/864e5);
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const FULLDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const lblD=s=>{const d=pd(s);return DAYS[d.getDay()]+' '+d.getDate()+' '+MONTHS[d.getMonth()]};
const lblLong=s=>{const d=pd(s);return FULLDAYS[d.getDay()]+', '+d.getDate()+' '+MONTHS[d.getMonth()]+' '+d.getFullYear()};
const shortD=s=>{const d=pd(s);return d.getDate()+' '+MONTHS[d.getMonth()]};
const tm=m=>pad(Math.floor(m/60))+':'+pad(Math.round(m)%60);
const monthOf=s=>s.slice(0,7);
const addM=(ym,n)=>{const [y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+n,1);return d.getFullYear()+'-'+pad(d.getMonth()+1)};
const monthLbl=ym=>{const [y,m]=ym.split('-').map(Number);return ['January','February','March','April','May','June','July','August','September','October','November','December'][m-1]+' '+y};
const lastDayOf=ym=>{const [y,m]=ym.split('-').map(Number);return ds(new Date(y,m,0))};
const sum=(a,f=x=>x)=>a.reduce((t,x)=>t+(+f(x)||0),0);
const uniq=a=>[...new Set(a)];
const initials=n=>n.split(' ').filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const wpick=(r,a,w)=>{let t=sum(a,w),x=r()*t;for(const i of a){x-=w(i);if(x<=0)return i}return a[a.length-1]};

const REALNOW=typeof __REAL_NOW!=='undefined';      // the server sets this so online booking uses the true date and time
let _t=REALNOW?new Date(__REAL_NOW):new Date(); if(!REALNOW&&_t.getDay()===0)_t.setDate(_t.getDate()+1);
const TODAY=ds(_t);
const CLOCK=(()=>{const n=REALNOW?_t:new Date();const m=n.getHours()*60+n.getMinutes();return REALNOW?m:((m>=570&&m<=990)?m:675)})();

/* ============ icons ============ */
const IC={
 dash:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
 cal:'<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18.5 14.8c1.8.7 2.8 2.3 3.2 5.2"/>',
 scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>',
 badge:'<circle cx="12" cy="8" r="4"/><path d="M4 21c.5-4.3 3.5-6.5 8-6.5s7.5 2.2 8 6.5"/><path d="M16.5 3.5l1 1.5 1.8.3"/>',
 receipt:'<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M8.5 8h7M8.5 12h7"/>',
 box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
 wallet:'<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H19v14H5.5A2.5 2.5 0 0 1 3 16.5z"/><path d="M3 8h16"/><circle cx="16" cy="13.5" r="1.2"/>',
 book:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
 heart:'<path d="M12 20s-7.5-4.6-9-9.5A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 3.5C19.5 15.4 12 20 12 20z"/>',
 chart:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12.5 16V8M17 16v-8"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 14a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 bell:'<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 alert:'<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.1"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/>',
 left:'<path d="m14.5 5-7 7 7 7"/>',right:'<path d="m9.5 5 7 7-7 7"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
 moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
 phone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
 msg:'<path d="M4 5h16v11H9l-5 4z"/>',
 tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
 truck:'<path d="M2 6h12v10H2zM14 9h4l4 4v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
 shield:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
 building:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
 star:'<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z"/>',
 gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8c-2.5 0-4-1-4-2.5S9.5 3 12 8zm0 0c2.5 0 4-1 4-2.5S14.5 3 12 8z"/>',
 refresh:'<path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"/>',
 card:'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 db:'<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 play:'<path d="m7 4 13 8-13 8z"/>',
 dollar:'<path d="M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.1-4 3 1.8 2.6 4 3.2 4 1.3 4 3.3-1.8 3-4 3-4-1.3-4-3"/>',
 zap:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
};
const ico=(n,cls='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="${cls}" aria-hidden="true">${IC[n]||''}</svg>`;

/* ============ static reference data ============ */
const CATS=[
 {id:'hair',name:'Hair',color:'#B83A66'},{id:'colour',name:'Colour',color:'#D08A1E'},{id:'braids',name:'Braids & Natural',color:'#7B5CC4'},
 {id:'nails',name:'Nails',color:'#2F7FB8'},{id:'lash',name:'Lashes & Brows',color:'#1E8F9A'},{id:'skin',name:'Skin & Waxing',color:'#2E9A74'},{id:'retail',name:'Retail',color:'#8C6B4F'},{id:'member',name:'Memberships & packages',color:'#5C7FA3'}
];
const catOf=id=>CATS.find(c=>c.id===id)||CATS[0];
const RES={chair:'Styling chair',basin:'Basin',nail:'Nail desk',room:'Treatment room'};
const ROLES={
 owner:{name:'Business Owner',who:'Naomi Sithole',blurb:'Full business overview, financial performance, approvals, settings and reports'},
 manager:{name:'Salon Manager',who:'Busisiwe Ndlovu',blurb:'Daily operations, staff schedules, service quality, approvals and issue tracking'},
 reception:{name:'Reception',who:'Nomsa Zulu',blurb:'Bookings, client check-in, deposits, checkout and client communications'},
 stylist:{name:'Stylist / Practitioner',who:'Thandi Mokoena',blurb:'Own appointments, assigned clients, attendance, services and permitted earnings'},
 finance:{name:'Finance / Accountant',who:'Ruth Naidoo',blurb:'Invoices, expenses, journals, reconciliation, payroll and financial reports'},
 stock:{name:'Stock Controller',who:'Kagiso Tau',blurb:'Stock levels, purchasing, deliveries, counts and authorised adjustments'},
 admin:{name:'Platform Administrator',who:'Platform Team',blurb:'Platform-level business accounts, subscriptions, integrations and technical monitoring'},
};
const VIEWS=[
 {id:'dashboard',name:'Dashboard',icon:'dash',grp:'Main Dashboard'},
 {id:'calendar',name:'Bookings & Calendar',icon:'cal',grp:'Operational Modules'},
 {id:'clients',name:'Clients & CRM',icon:'users',grp:'Operational Modules'},
 {id:'services',name:'Services & Pricing',icon:'scissors',grp:'Operational Modules'},
 {id:'staff',name:'Staff & Attendance',icon:'badge',grp:'Operational Modules'},
 {id:'stock',name:'Stock & Purchasing',icon:'box',grp:'Operational Modules'},
 {id:'checkout',name:'Checkout & Payments',icon:'receipt',grp:'Operational Modules'},
 {id:'payroll',name:'Payroll & Commissions',icon:'wallet',grp:'Operational Modules'},
 {id:'accounting',name:'Accounting',icon:'book',grp:'Operational Modules'},
 {id:'care',name:'Marketing & Client Care',icon:'heart',grp:'Operational Modules'},
 {id:'packages',name:'Packages & Memberships',icon:'gift',grp:'Operational Modules'},
 {id:'reports',name:'Reports & Analytics',icon:'chart',grp:'Operational Modules'},
 {id:'setup',name:'Settings & Integrations',icon:'gear',grp:'Operational Modules'},
 {id:'platform',name:'Platform Admin',icon:'globe',grp:'Platform Administrator'},
];
const DEFAULT_PERMS={
 owner:['dashboard','calendar','clients','services','staff','checkout','stock','payroll','accounting','packages','care','reports','setup'],
 manager:['dashboard','calendar','clients','services','staff','checkout','stock','packages','care','reports'],
 reception:['dashboard','calendar','clients','checkout','packages','care'],
 stylist:['dashboard','calendar','clients','staff'],
 finance:['dashboard','checkout','payroll','accounting','packages','reports'],
 stock:['dashboard','stock'],
 admin:['platform','setup'],
};
const ACTIONS={ // action permissions
 refund:['owner','manager','finance'], approve:['owner','manager'], discountBig:['owner','manager'], editPrices:['owner','manager'],
 seeMoney:['owner','manager','finance'], payrollRun:['owner','finance'], stockAdjust:['owner','manager','stock'], editSettings:['owner','admin'],
 postJournal:['owner','finance'], campaigns:['owner','manager','reception'], packagesManage:['owner','manager'],
};
const ACCTS=[
 ['1000','Bank – Current Account','asset'],['1010','Cash on Hand','asset'],['1100','Accounts Receivable','asset'],['1200','Inventory','asset'],['1300','VAT Input','asset'],
 ['2000','Accounts Payable','liab'],['2100','VAT Output','liab'],['2200','Customer Deposits','liab'],['2300','Payroll Liabilities (PAYE / UIF)','liab'],['2250','Unearned Revenue – Packages','liab'],['2400','Tips Payable','liab'],
 ['3000','Owner Equity','equity'],
 ['4000','Service Revenue','rev'],['4100','Retail Revenue','rev'],['4200','Membership Revenue','rev'],['4300','Package Breakage Income','rev'],
 ['5000','Cost of Sales – Products','cos'],['5100','Staff Costs – Salaries & Commission','exp'],
 ['6000','Rent','exp'],['6100','Utilities','exp'],['6200','Marketing','exp'],['6300','Bank & Card Fees','exp'],['6400','Consumables & Supplies','exp'],['6500','Insurance & Licences','exp'],['6600','Repairs & Maintenance','exp'],['6900','Sundry Expenses','exp'],
];
const acctName=c=>(ACCTS.find(a=>a[0]===c)||[0,c])[1];
const acctType=c=>(ACCTS.find(a=>a[0]===c)||[0,0,'exp'])[2];
const isDebitNormal=t=>['asset','exp','cos'].includes(t);
const PAYM={cash:'Cash',card:'Card',eft:'EFT',voucher:'Voucher'};
const STATUS={
 booked:{l:'Awaiting confirmation',c:'warn'},confirmed:{l:'Confirmed',c:'info'},checked_in:{l:'Checked in',c:'warn'},in_service:{l:'In service',c:'acc'},
 completed:{l:'Awaiting payment',c:'warn'},paid:{l:'Paid',c:'good'},cancelled:{l:'Cancelled',c:''},no_show:{l:'No-show',c:'bad'},
};
const DEFAULT_BRANCHES=[
 {id:'rb',name:'Rosebank',city:'Johannesburg',cap:{chair:3,basin:1,nail:3,room:2},priceAdj:1,open:{1:[480,1080],2:[480,1080],3:[480,1080],4:[480,1080],5:[480,1080],6:[480,960]},address:'Cradock Ave, Rosebank'},
 {id:'sd',name:'Sandton',city:'Johannesburg',cap:{chair:3,basin:2,nail:2,room:2},priceAdj:1.08,open:{1:[540,1080],2:[540,1080],3:[540,1080],4:[540,1080],5:[540,1080],6:[540,960]},address:'Maude St, Sandton'},
];
const BRANCHES=[],BRANCHES_ALL=[];            // BRANCHES = open branches; BRANCHES_ALL also keeps closed ones so history still resolves
const brOf=id=>BRANCHES_ALL.find(b=>b.id===id)||BRANCHES_ALL[0];
const homeBranch=()=>BRANCHES[0]?BRANCHES[0].id:(BRANCHES_ALL[0]?BRANCHES_ALL[0].id:'');
let GRID_START=480,GRID_END=1080;
/* Branches live in S.branchesCfg.list (owner-editable, synced like any other data). With nothing saved yet the two starter branches are used. */
function loadBranches(initial){
  const saved=(!initial&&S&&S.branchesCfg&&S.branchesCfg.list&&S.branchesCfg.list.length)?S.branchesCfg.list:DEFAULT_BRANCHES;
  BRANCHES_ALL.length=0;BRANCHES_ALL.push(...saved);BRANCHES.length=0;BRANCHES.push(...saved.filter(b=>b.active!==false));
  if(!BRANCHES.length&&BRANCHES_ALL.length)BRANCHES.push(BRANCHES_ALL[0]);
  const opens=BRANCHES.flatMap(b=>Object.values(b.open||{}));
  GRID_START=opens.length?Math.floor(Math.min(...opens.map(o=>o[0]))/60)*60:480;GRID_END=opens.length?Math.ceil(Math.max(...opens.map(o=>o[1]))/60)*60:1080;
}
loadBranches(true);

