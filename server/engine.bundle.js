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


/* ============ South African payroll tax (SARS 2026/27 tax year: 1 Mar 2026 – 28 Feb 2027) ============
   Source: SARS "Rates of tax for individuals" (2027 tax year). Re-check every March when the Budget changes the tables. */
const TAX={
  year:'2026/27',
  // [upper bound, base tax, marginal rate, lower bound]
  brackets:[[245100,0,.18,0],[383100,44118,.26,245100],[530200,79998,.31,383100],[695800,125599,.36,530200],[887000,185215,.39,695800],[1878600,259783,.41,887000],[Infinity,666339,.45,1878600]],
  rebate:{primary:17820,secondary:9765,tertiary:3249},
  threshold:{under65:99000,over65:153250,over75:171300},
  medCredit:{main:376,first:376,extra:254}, // monthly medical scheme fees tax credit
  uifRate:.01, uifCeiling:17712,            // per month, employee and employer each
  sdlRate:.01, sdlThreshold:500000,         // employer levy when annual payroll exceeds R500 000
};
function annualTax(income){const b=TAX.brackets.find(x=>income<=x[0]);return (b[1]+(income-b[3])*b[2]);}
function ageOn(dob,date){if(!dob)return 30;const [y,m,d]=dob.split('-').map(Number),[Y,M,D]=date.split('-').map(Number);let a=Y-y;if(M<m||(M===m&&D<d))a--;return a}
function medCreditMonthly(members){if(!members||members<1)return 0;return TAX.medCredit.main+(members>1?TAX.medCredit.first:0)+Math.max(0,members-2)*TAX.medCredit.extra}
/* Standard monthly annualisation: monthly taxable pay x 12 -> tax -> less rebates -> /12 -> less monthly medical credit. */
function payeMonthly(monthlyTaxable,{age=30,medMembers=0}={}){
  const annual=Math.max(0,monthlyTaxable)*12,tax=annualTax(annual);
  let reb=TAX.rebate.primary;if(age>=65)reb+=TAX.rebate.secondary;if(age>=75)reb+=TAX.rebate.tertiary;
  return Math.round(Math.max(0,(tax-reb)/12-medCreditMonthly(medMembers))*100)/100;
}
const uifMonthly=rem=>Math.round(Math.min(Math.max(0,rem),TAX.uifCeiling)*TAX.uifRate*100)/100;
if(typeof module!=='undefined')module.exports={TAX,annualTax,payeMonthly,uifMonthly,ageOn,medCreditMonthly};

/* ============ state + business engine ============ */
let S={}; // filled by seed()
const svcOf=id=>S.services.find(s=>s.id===id), staffOf=id=>S.staff.find(s=>s.id===id), clientOf=id=>S.clients.find(c=>c.id===id), stockOf=id=>S.stock.find(s=>s.id===id);
const invOf=id=>S.invoices.find(i=>i.id===id), apptOf=id=>S.appts.find(a=>a.id===id);
const nextId=(k,w=0)=>{S.seq[k]=(API.on&&!S._seeding&&API.token)?apiSeq(k):(S.seq[k]||0)+1;return k+(w?String(S.seq[k]).padStart(w,'0'):S.seq[k])};
const priceFor=(svc,branch)=>Math.round(svc.price*(brOf(branch)?.priceAdj||1)/5)*5;
const practitioners=b=>S.staff.filter(s=>s.bookable&&s.active!==false&&(!b||b==='all'||s.branch===b));
const apptLines=a=>(a.lines||[]).map(l=>svcOf(l.svcId)).filter(Boolean);
const apptDur=a=>a.type==='block'?a.dur:sum(apptLines(a),s=>s.dur);
const apptPrice=a=>sum(apptLines(a),s=>priceFor(s,a.branch));
const apptEnd=a=>a.start+a.dur;
const depositFor=total=>total>=S.settings.depositMinPrice?Math.round(total*S.settings.depositPct/10)*10:0;
const isLive=a=>a.status!=='cancelled'&&a.status!=='no_show';
function log(action,detail){ if(S._seeding)return; if(API.on){API.events.push({action,detail});S.audit.unshift({ts:Date.now(),who:ROLES[ui.role].who,role:ROLES[ui.role].name,action,detail});if(S.audit.length>300)S.audit.length=300;return} S.audit.unshift({ts:Date.now(),who:ROLES[ui.role].who,role:ROLES[ui.role].name,action,detail}); if(S.audit.length>300)S.audit.length=300 }

/* ---- availability ---- */
const openHours=(branch,date)=>brOf(branch).open[dow(date)]||null;
function onLeave(staffId,date){return S.leaves.find(l=>l.staffId===staffId&&l.status==='approved'&&date>=l.from&&date<=l.to)}
function shiftFor(st,date){
  if(!st||!st.days.includes(dow(date)))return null;
  const h=openHours(st.branch,date); if(!h)return null;
  if(onLeave(st.id,date))return null;
  return h;
}
const apptsOn=(date,branch)=>S.appts.filter(a=>a.date===date&&(!branch||branch==='all'||a.branch===branch));
function findConflict(a,ignoreId){
  const br=brOf(a.branch), end=a.start+a.dur, st=staffOf(a.staffId);
  const h=openHours(a.branch,a.date);
  if(!h)return {kind:'closed',msg:`${br.name} is closed on ${FULLDAYS[dow(a.date)]}s.`};
  if(a.start<h[0]||end>h[1])return {kind:'hours',msg:`Outside trading hours (${tm(h[0])}–${tm(h[1])}) at ${br.name}.`};
  if(!st)return {kind:'staff',msg:'Choose a practitioner.'};
  if(onLeave(st.id,a.date))return {kind:'leave',msg:`${st.name} is on approved leave on ${lblD(a.date)}.`};
  if(!st.days.includes(dow(a.date)))return {kind:'roster',msg:`${st.name} is not rostered on ${FULLDAYS[dow(a.date)]}s.`};
  if(a.type!=='block'){
    for(const l of a.lines||[]){const s=svcOf(l.svcId); if(s&&!s.addon&&!st.skills.includes(s.skill))return {kind:'skill',msg:`${st.name} is not skilled for ${s.name}.`};
      if(s&&!s.branches.includes(a.branch))return {kind:'branch',msg:`${s.name} is not offered at ${br.name}.`}}
  }
  const same=S.appts.filter(x=>x.id!==ignoreId&&x.date===a.date&&isLive(x));
  const clash=same.find(x=>x.staffId===a.staffId&&x.start<end&&apptEnd(x)>a.start);
  if(clash){const c=clash.type==='block'?clash.title:(clientOf(clash.clientId)?.name||'another client');return {kind:'double',msg:`${st.name} is already booked ${tm(clash.start)}–${tm(apptEnd(clash))} (${c}).`,with:clash}}
  if(a.clientId&&a.type!=='block'){const cc=same.find(x=>x.clientId===a.clientId&&x.start<end&&apptEnd(x)>a.start);
    if(cc)return {kind:'client',msg:`${clientOf(a.clientId).name} already has an appointment ${tm(cc.start)}–${tm(apptEnd(cc))}.`,with:cc}}
  if(a.type!=='block'){
    const need={};for(const l of apptLines(a)){need[l.res]=1}
    for(const r of Object.keys(need)){const cap=br.cap[r];
      const used=same.filter(x=>x.branch===a.branch&&x.type!=='block'&&x.start<end&&apptEnd(x)>a.start&&apptLines(x).some(s=>s.res===r)).length;
      if(used>=cap)return {kind:'resource',msg:`All ${cap} ${RES[r].toLowerCase()}${cap>1?'s are':' is'} in use at ${br.name} for that time.`}}
  }
  return null;
}
function freeSlots(date,branch,staffId,svcIds,ignoreId){
  const out=[],h=openHours(branch,date);if(!h)return out;
  const stf=staffId&&staffId!=='any'?[staffOf(staffId)]:practitioners(branch);
  const lines=svcIds.map(id=>({svcId:id}));
  const dur=sum(svcIds,id=>svcOf(id).dur);
  for(let t=h[0];t+dur<=h[1];t+=15){
    if(date===TODAY&&t<CLOCK+15)continue;
    for(const s of stf){
      const a={branch,date,start:t,dur,staffId:s.id,lines,status:'booked'};
      if(!findConflict(a,ignoreId)){out.push({t,staffId:s.id});if(staffId==='any'||!staffId)break; else break}
    }
  }
  return out;
}
function nextAvailable(branch,staffId,svcIds,fromDate){
  for(let i=0;i<21;i++){const d=addD(fromDate,i);const f=freeSlots(d,branch,staffId,svcIds);if(f.length)return {date:d,...f[0]}}
  return null;
}
function createAppt(d){
  const a={id:nextId('A',0),type:'appt',status:'booked',src:'phone',notes:'',depositPaid:false,depositDue:0,created:Date.now(),...d};
  a.id='A'+String(S.seq.A).padStart(5,'0');
  if(a.type!=='block'){a.dur=a.dur||apptDur(a);if(a.depositDue==null)a.depositDue=depositFor(apptPrice(a))}
  const c=findConflict(a); if(c)return {error:c};
  S.appts.push(a);return {appt:a};
}
function moveAppt(a,date,start,staffId){
  const t={...a,date,start,staffId:staffId||a.staffId};const c=findConflict(t,a.id);
  if(c)return {error:c};a.date=date;a.start=start;a.staffId=t.staffId;if(a.status==='booked'&&false)a.status='confirmed';return {ok:1};
}

/* ---- ledger ---- */
function post(date,memo,lines,src,ref,branch){
  lines=lines.filter(l=>(l.dr||0)||(l.cr||0)).map(l=>({...l,dr:r2(l.dr||0),cr:r2(l.cr||0)}));
  const dr=r2(sum(lines,l=>l.dr)),cr=r2(sum(lines,l=>l.cr));
  if(Math.abs(dr-cr)>0.005)throw new Error(`Journal out of balance: Dr ${dr} ≠ Cr ${cr} (${memo})`);
  const j={id:nextId('J',5),date,memo,lines,src:src||'manual',ref:ref||'',branch:branch||''};
  j.id='J'+String(S.seq.J).padStart(5,'0');
  S.journals.push(j);return j;
}
function balance(code,o={}){
  let d=0,c=0;
  for(const j of S.journals){ if(o.from&&j.date<o.from)continue; if(o.to&&j.date>o.to)continue; if(o.branch&&o.branch!=='all'&&j.branch&&j.branch!==o.branch)continue;
    for(const l of j.lines)if(l.a===code){d+=l.dr;c+=l.cr}}
  return isDebitNormal(acctType(code))?r2(d-c):r2(c-d);
}
const sumType=(types,o)=>r2(sum(ACCTS.filter(a=>types.includes(a[2])),a=>balance(a[0],o)));
const trialBalance=()=>{let d=0,c=0;for(const j of S.journals)for(const l of j.lines){d+=l.dr;c+=l.cr}return {dr:r2(d),cr:r2(c)}};

/* ---- checkout / invoices ---- */
const payAcct=m=>m==='cash'?'1010':m==='voucher'?'2200':'1000';
function ticketTotals(t){
  const gross=r2(sum(t.lines,l=>l.price*l.qty));
  const memDisc=memberPctOf(t)?r2(sum(t.lines.filter(l=>l.kind==='svc'&&!l.credit),l=>l.price*l.qty)*memberPctOf(t)/100):0;
  let disc=t.discPct?r2(gross*t.discPct/100):0; disc=r2(disc+(t.discAmt||0)+memDisc);
  const redeem=r2((t.redeemPts||0)/100*S.settings.redeemPer100);
  disc=Math.min(gross,r2(disc+redeem));
  const total=r2(gross-disc);
  const rate=S.settings.vatOn?S.settings.vatRate:0;
  const vat=r2(total*rate/(1+rate));
  const dep=Math.min(t.dep||0,total);
  const paidNow=r2(sum(t.pays||[],p=>p.amt));
  const tip=t.tip||0;
  const due=r2(total-dep+tip-paidNow);
  return {gross,disc,memDisc,redeem,total,vat,net:r2(total-vat),dep,tip,paidNow,due};
}
function svcCost(svc){return r2(sum(svc.uses||[],([sid,q])=>(stockOf(sid)?.cost||0)*q))}
const lrev=l=>l.rev??l.net;
function createInvoice(t,o={}){
  const date=o.date||TODAY, tt=ticketTotals(t), rate=S.settings.vatOn?S.settings.vatRate:0;
  if(t.lines.some(l=>l.kind==='pkg'||l.kind==='mem')&&!t.clientId)throw new Error('Choose a client before selling a package or membership');
  const pend={};
  for(const l of t.lines)if(l.credit){const p=S.pkgs.find(x=>x.id===l.credit),why=pkgCreditProblem(p,l.id,t.clientId,date,pend[l.credit]||0);if(why)throw new Error(why);pend[l.credit]=(pend[l.credit]||0)+l.qty}
  const base=r2(tt.gross-tt.memDisc), factor=base>0?tt.total/base:0;
  let lines=t.lines.map(l=>{const g=r2(l.price*l.qty),md=(l.kind==='svc'&&!l.credit&&memberPctOf(t))?r2(g*memberPctOf(t)/100):0;const tot=r2((g-md)*factor);const vat=r2(tot*rate/(1+rate));
    return {kind:l.kind,id:l.id,name:l.name,qty:l.qty,gross:g,total:tot,vat,net:r2(tot-vat),cat:l.cat,credit:l.credit||undefined,cost:l.kind==='retail'?r2((stockOf(l.id)?.cost||0)*l.qty):(l.kind==='svc'?r2(svcCost(svcOf(l.id)||{})*l.qty):0)}});
  const fix=r2(tt.total-sum(lines,l=>l.total)); if(lines.length&&fix){const l=lines[lines.length-1];l.total=r2(l.total+fix);l.vat=r2(l.total*rate/(1+rate));l.net=r2(l.total-l.vat)}
  // recognised revenue: sold packages are deferred; redeemed credits recognise the prepaid value
  const taken={};
  for(const l of lines){if(l.kind==='pkg'){l.rev=0;continue}
    if(!l.credit){l.rev=l.net;continue}
    const p=S.pkgs.find(x=>x.id===l.credit),before=taken[p.id]||{q:0,v:0};
    const rem=r2(pkgRemainingValue(p)-before.v), last=(p.used+before.q+l.qty)>=p.sessions;
    l.rev=last?rem:r2(p.valuePer*l.qty);taken[p.id]={q:before.q+l.qty,v:r2(before.v+l.rev)}}
  const vatT=r2(sum(lines,l=>l.vat)), netT=r2(sum(lines,l=>l.net)), revT=r2(sum(lines,lrev));
  const paidSvc=r2(sum(t.pays,p=>p.amt)); const bal=Math.max(0,r2(tt.total-tt.dep+tt.tip-paidSvc));
  const inv={id:'',no:'',date,time:o.time??CLOCK,branch:t.branch,clientId:t.clientId,apptId:t.apptId||null,staffId:t.staffId,assistId:t.assistId||null,assistPct:t.assistPct||0,
    lines,gross:tt.gross,disc:tt.disc,redeem:t.redeemPts||0,total:tt.total,vat:vatT,net:netT,rev:revT,dep:tt.dep,tip:tt.tip,pays:(t.pays||[]).map(p=>({...p})),bal,status:bal>0.004?'part':'paid',refunds:[],walkin:!t.apptId};
  inv.id=nextId('INV',0);inv.no='INV-'+date.slice(0,4)+'-'+String(S.seq.INV).padStart(4,'0');inv.id=inv.no;
  const jl=[];
  for(const p of inv.pays)jl.push({a:payAcct(p.m),dr:p.amt,m:p.m});
  if(inv.dep)jl.push({a:'2200',dr:inv.dep});
  if(bal>0)jl.push({a:'1100',dr:bal});
  const credRv=sum(lines.filter(l=>l.credit),l=>l.rev);
  if(credRv)jl.push({a:'2250',dr:credRv});
  jl.push({a:'4000',cr:sum(lines.filter(l=>l.kind==='svc'),lrev)},{a:'4100',cr:sum(lines.filter(l=>l.kind==='retail'),l=>l.net)},{a:'2250',cr:sum(lines.filter(l=>l.kind==='pkg'),l=>l.net)},{a:'4200',cr:sum(lines.filter(l=>l.kind==='mem'),l=>l.net)},{a:'2100',cr:vatT},{a:'2400',cr:inv.tip});
  const j=post(date,`Sale ${inv.no} – ${clientOf(inv.clientId)?.name||'Walk-in'}`,jl,'invoice',inv.no,inv.branch);
  const cogs=r2(sum(lines,l=>l.cost));
  if(cogs>0)post(date,`Cost of sales ${inv.no}`,[{a:'5000',dr:cogs},{a:'1200',cr:cogs}],'cogs',inv.no,inv.branch);
  inv.jid=j.id;
  if(!o.noStock)for(const l of t.lines){
    if(l.kind==='pkg'||l.kind==='mem')continue;
    const uses=l.kind==='retail'?[[l.id,l.qty]]:(svcOf(l.id)?.uses||[]).map(([s,q])=>[s,q*l.qty]);
    for(const [sid,q] of uses){const it=stockOf(sid);if(it)it.qty[t.branch]=r2(Math.max(0,(it.qty[t.branch]||0)-q))}
  }
  S.invoices.push(inv);
  activateSoldLines(inv,t);
  return inv;
}
function refundInvoice(inv,amt,method,reason){
  const left=r2(inv.total-sum(inv.refunds,r=>r.amt)); amt=Math.min(amt,left);
  const pk=S.pkgs.filter(p=>p.invNo===inv.no);
  if(pk.some(p=>p.used>0))throw new Error('This package has been partly used. Void the unused sessions by agreement and post a manual journal instead.');
  if(inv.lines.some(l=>l.credit))throw new Error('This invoice was paid with package credit. Nothing was charged to refund.');
  const ratio=inv.total?amt/inv.total:0, tot=a=>sum(inv.lines.filter(l=>a(l)),l=>l.net)*ratio;
  const svcNet=tot(l=>l.kind==='svc'), retNet=tot(l=>l.kind==='retail'), pkNet=tot(l=>l.kind==='pkg'), mbNet=tot(l=>l.kind==='mem'), vat=inv.vat*ratio;
  const jl=[{a:'4000',dr:r2(svcNet)},{a:'4100',dr:r2(retNet)},{a:'2250',dr:r2(pkNet)},{a:'4200',dr:r2(mbNet)},{a:'2100',dr:r2(vat)}];
  const dr=sum(jl,l=>l.dr); const adj=jl.find(l=>l.dr>0)||jl[0]; adj.dr=r2(adj.dr+(amt-dr));
  jl.push({a:payAcct(method),cr:amt,m:method});
  const j=post(TODAY,`Refund on ${inv.no} – ${reason}`,jl,'refund',inv.no,inv.branch);
  inv.refunds.push({id:'RF'+(inv.refunds.length+1),date:TODAY,amt,method,reason,jid:j.id,by:ROLES[ui.role].who,rev:r2(svcNet+retNet+mbNet+(adj.a==='4000'||adj.a==='4100'||adj.a==='4200'?amt-dr:0))});
  if(pk.length&&amt>=left-0.004)pk.forEach(p=>{p.status='refunded'});
  log('Refund issued',`${R2(amt)} on ${inv.no} (${PAYM[method]}) – ${reason}`);
  return j;
}
function receiveOnAccount(inv,amt,method){
  amt=Math.min(amt,inv.bal);
  post(TODAY,`Payment received ${inv.no}`,[{a:payAcct(method),dr:amt,m:method},{a:'1100',cr:amt}],'receipt',inv.no,inv.branch);
  inv.pays.push({m:method,amt,late:true});inv.bal=r2(inv.bal-amt);if(inv.bal<=0.004){inv.bal=0;inv.status='paid'}
}

/* ---- client analytics ---- */
function clientInvoices(id){return S.invoices.filter(i=>i.clientId===id)}
function clientStats(id){
  const inv=clientInvoices(id), c=clientOf(id);
  const spend=sum(inv,i=>i.total-sum(i.refunds,r=>r.amt)), visits=inv.length;
  const dates=inv.map(i=>i.date).sort(), last=dates[dates.length-1]||null;
  const next=S.appts.filter(a=>a.clientId===id&&a.date>=TODAY&&isLive(a)&&a.status!=='paid'&&a.status!=='completed').sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)[0]||null;
  const earned=Math.floor(sum(inv,i=>i.total)*S.settings.ptPerR);
  const redeemed=sum(inv,i=>i.redeem)+(c?.ptsAdj||0);
  const pts=Math.max(0,earned-redeemed);
  const tier=pts>=S.settings.tiers[2][1]?S.settings.tiers[2][0]:pts>=S.settings.tiers[1][1]?S.settings.tiers[1][0]:S.settings.tiers[0][0];
  const noshow=S.appts.filter(a=>a.clientId===id&&a.status==='no_show').length;
  return {spend,visits,last,next,pts,tier,noshow,days:last?diffD(TODAY,last):null,avg:visits?spend/visits:0};
}
function bdaySoon(c,days=10){
  if(!c.bday)return null;const [m,d]=c.bday.split('-').map(Number),y=pd(TODAY).getFullYear();
  for(const yy of [y,y+1]){const t=ds(new Date(yy,m-1,d));const n=diffD(t,TODAY);if(n>=0)return n<=days?n:null}return null;
}
function segmentsOf(c,st){
  const s=[];
  if(st.spend>=6000)s.push('VIP');
  if(st.days!=null&&st.days>60&&st.visits>=3)s.push('At risk');
  if(c.joined&&diffD(TODAY,c.joined)<=30)s.push('New');
  if(bdaySoon(c,14)!=null)s.push('Birthday soon');
  return s;
}

/* ---- commissions & payroll ---- */
function commissions(period){
  const out={};const get=id=>out[id]||(out[id]={sales:0,commission:0,tips:0,retail:0,shared:0,services:0});
  for(const inv of S.invoices){ if(monthOf(inv.date)!==period)continue; const main=staffOf(inv.staffId); if(!main)continue;
    for(const l of inv.lines){
      if(l.kind==='pkg'||l.kind==='mem')continue; const key=l.cat==='retail'?'retail':l.cat; const rate=main.rates[key]??.3; const lv=lrev(l); const com=r2(lv*rate);
      if(inv.assistId&&l.kind==='svc'&&staffOf(inv.assistId)){const as=r2(com*inv.assistPct/100);get(inv.assistId).commission+=as;get(inv.assistId).shared+=as;get(inv.staffId).commission+=com-as;
        get(inv.staffId).sales+=lv;get(inv.staffId).services++}
      else{get(inv.staffId).commission+=com;get(inv.staffId).sales+=lv;if(l.kind==='retail')get(inv.staffId).retail+=lv;else get(inv.staffId).services++}
    }
    get(inv.tipTo||inv.staffId).tips+=inv.tip;
  }
  for(const k in out){for(const f in out[k])out[k][f]=r2(out[k][f])}
  return out;
}
function payroll(period){
  const com=commissions(period),end=lastDayOf(period);
  const base=S.staff.filter(s=>s.paid!==false&&(s.active!==false||((com[s.id]||{}).sales>0))).map(s=>{
    const c=com[s.id]||{sales:0,commission:0,tips:0};
    const baseP=s.emp==='employee'&&s.active!==false?s.base:0, gross=r2(baseP+c.commission), taxable=r2(gross+c.tips);
    return {s,c,baseP,gross,taxable};
  });
  const annualPayroll=sum(base.filter(x=>x.s.emp==='employee'),x=>x.taxable)*12;
  const sdlOn=annualPayroll>TAX.sdlThreshold;
  return base.map(({s,c,baseP,gross,taxable})=>{
    const emp=s.emp==='employee';
    const uif=emp?uifMonthly(taxable):0;
    const age=ageOn(s.dob,end);
    const paye=emp?payeMonthly(taxable,{age,medMembers:s.med||0}):0;
    const sdl=emp&&sdlOn?r2(taxable*TAX.sdlRate):0;
    return {staffId:s.id,emp:s.emp,base:baseP,sales:c.sales,commission:c.commission,tips:c.tips,gross,taxable,uif,erUif:uif,paye,sdl,age,med:s.med||0,net:r2(gross-uif-paye),total:r2(gross-uif-paye+c.tips),cost:r2(gross+c.tips*0+uif+sdl)};
  });
}
function postPayroll(period){
  const rows=payroll(period);
  const gross=sum(rows,r=>r.gross),uif=sum(rows,r=>r.uif),er=sum(rows,r=>r.erUif),paye=sum(rows,r=>r.paye),sdl=sum(rows,r=>r.sdl),net=sum(rows,r=>r.net),tips=sum(rows,r=>r.tips);
  const date=period===monthOf(TODAY)?TODAY:lastDayOf(period);
  const j=post(date,`Payroll ${monthLbl(period)}`,[{a:'5100',dr:gross+er+sdl},{a:'2300',cr:uif+er+paye+sdl},{a:'1000',cr:net,m:'eft'}],'payroll',period);
  if(tips>0)post(date,`Tips paid out ${monthLbl(period)}`,[{a:'2400',dr:tips},{a:'1000',cr:tips,m:'eft'}],'payroll',period);
  S.payruns[period]={status:'paid',date,jid:j.id,rows,gross,net,tips,paye,uif:uif+er,sdl};
  log('Payroll posted',`${monthLbl(period)} · gross ${R2(gross)} · net ${R2(net)}`);
}

/* ---- reporting ---- */
const invsIn=(from,to,branch)=>S.invoices.filter(i=>i.date>=from&&i.date<=to&&(!branch||branch==='all'||i.branch===branch));
const netOf=i=>(i.rev??i.net)-sum(i.refunds,r=>r.rev??r.amt/(1+(S.settings.vatOn?S.settings.vatRate:0)));
function byDay(from,to,branch){
  const out={};for(let d=from;d<=to;d=addD(d,1))out[d]=0;
  for(const i of invsIn(from,to,branch))out[i.date]+=netOf(i);
  return out;
}
function byCat(from,to,branch){
  const o={};for(const i of invsIn(from,to,branch))for(const l of i.lines)o[l.cat]=(o[l.cat]||0)+lrev(l);return o;
}
function utilisation(staffId,from,to){
  let avail=0,booked=0;
  for(let d=from;d<=to;d=addD(d,1)){const st=staffOf(staffId);const h=shiftFor(st,d);if(!h)continue;avail+=h[1]-h[0];
    booked+=sum(S.appts.filter(a=>a.staffId===staffId&&a.date===d&&isLive(a)&&a.type!=='block'),a=>a.dur)}
  return avail?booked/avail:0;
}
function stockStatus(it,branch){
  const q=branch==='all'?sum(Object.values(it.qty)):(it.qty[branch]||0), min=branch==='all'?it.min*2:it.min;
  return q<=0?'out':q<=min?'low':'ok';
}
function alerts(){
  const a=[];
  const low=S.stock.filter(it=>BRANCHES.some(b=>stockStatus(it,b.id)!=='ok'));
  if(low.length)a.push({sev:'warn',text:`${low.length} stock items at or below reorder level`,view:'stock',cnt:low.length});
  const ap=S.approvals.filter(x=>x.status==='pending');if(ap.length)a.push({sev:'bad',text:`${ap.length} approval${ap.length>1?'s':''} waiting`,view:'checkout',cnt:ap.length});
  const unc=S.appts.filter(x=>x.date===addD(TODAY,1)&&x.status==='booked');if(unc.length)a.push({sev:'warn',text:`${unc.length} booking${unc.length>1?'s':''} for tomorrow not confirmed`,view:'calendar',cnt:unc.length});
  const lv=S.leaves.filter(l=>l.status==='pending');if(lv.length)a.push({sev:'info',text:`${lv.length} leave request${lv.length>1?'s':''} to review`,view:'staff',cnt:lv.length});
  const fm=S.msgs.filter(m=>m.status==='failed'&&!m.retried);if(fm.length)a.push({sev:'bad',text:`${fm.length} message${fm.length>1?'s':''} failed to send`,view:'care',cnt:fm.length});
  const ur=S.statements.filter(l=>!l.rec);if(ur.length)a.push({sev:'info',text:`${ur.length} bank lines to reconcile`,view:'accounting',cnt:ur.length});
  const op=S.invoices.filter(i=>i.bal>0);if(op.length)a.push({sev:'warn',text:`${op.length} invoice${op.length>1?'s':''} with a balance due`,view:'checkout',cnt:op.length});
  return a;
}
function toCSV(rows){return rows.map(r=>r.map(v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\n')}

/* ============ operations: deposits, expenses, purchasing, messaging ============ */
function takeDeposit(a,method,date){
  if(a.depositPaid||!a.depositDue)return;
  post(date||TODAY,`Deposit – ${clientOf(a.clientId)?.name||''} (${a.id})`,[{a:payAcct(method),dr:a.depositDue,m:method},{a:'2200',cr:a.depositDue}],'deposit',a.id,a.branch);
  a.depositPaid=true;a.depM=method;
}
function cancelAppt(a,{keepDeposit,noShow,reason}){
  if(a.depositPaid&&a.depositDue){
    if(keepDeposit){post(TODAY,`Deposit retained – ${noShow?'no-show':'late cancellation'} (${a.id})`,[{a:'2200',dr:a.depositDue},{a:'4000',cr:r2(a.depositDue/(1+(S.settings.vatOn?S.settings.vatRate:0)))},{a:'2100',cr:r2(a.depositDue-a.depositDue/(1+(S.settings.vatOn?S.settings.vatRate:0)))}],'deposit',a.id,a.branch);a.depositKept=true}
    else{post(TODAY,`Deposit refunded – cancellation (${a.id})`,[{a:'2200',dr:a.depositDue},{a:payAcct(a.depM||'eft'),cr:a.depositDue,m:a.depM||'eft'}],'deposit',a.id,a.branch)}
    a.depositPaid=false;
  }
  a.status=noShow?'no_show':'cancelled';a.cancelReason=reason||'';
  log(noShow?'Marked no-show':'Cancelled booking',`${clientOf(a.clientId)?.name} · ${lblD(a.date)} ${tm(a.start)}${reason?' · '+reason:''}`);
  // offer to waitlist
}
function addExpense(e){
  const rate=S.settings.vatOn&&e.vat?S.settings.vatRate:0;
  const net=r2(e.amt/(1+rate)),vat=r2(e.amt-net);
  const credit=e.pay==='unpaid'?'2000':e.pay==='cash'?'1010':'1000';
  const j=post(e.date,`${e.payee}${e.note?' – '+e.note:''}`,[{a:e.acct,dr:net},{a:'1300',dr:vat},{a:credit,cr:e.amt,m:credit==='1000'?'eft':undefined}],'expense',e.ref||'',e.branch);
  const rec={id:nextId('EX',4),date:e.date,payee:e.payee,acct:e.acct,amt:e.amt,vat,pay:e.pay,branch:e.branch||'',jid:j.id,note:e.note||''};
  S.expenses.push(rec);
  if(e.pay==='unpaid')S.payables.push({id:nextId('BL',4),payee:e.payee,ref:e.ref||rec.id,date:e.date,due:e.due||addD(e.date,30),amt:e.amt,paid:false,exid:rec.id});
  return rec;
}
function payBill(b,method='eft'){
  post(TODAY,`Supplier payment – ${b.payee} ${b.ref}`,[{a:'2000',dr:b.amt},{a:payAcct(method),cr:b.amt,m:method}],'payment',b.ref,'');
  b.paid=true;b.paidOn=TODAY;log('Bill paid',`${b.payee} ${R2(b.amt)}`);
}
function createPO(branch,supId,lines){
  const po={id:'PO-'+String(nextId('PO',0)&&S.seq.PO).padStart(4,'0'),branch,supId,date:TODAY,status:'draft',lines,total:r2(sum(lines,l=>l.qty*l.cost))};
  S.pos.push(po);return po;
}
function receivePO(po){
  const rate=S.settings.vatOn?S.settings.vatRate:0, net=r2(sum(po.lines,l=>l.qty*l.cost)),vat=r2(net*rate);
  for(const l of po.lines){const it=stockOf(l.stockId);if(it)it.qty[po.branch]=r2((it.qty[po.branch]||0)+l.qty)}
  const sup=S.suppliers.find(s=>s.id===po.supId);
  post(TODAY,`Goods received ${po.id} – ${sup?.name}`,[{a:'1200',dr:net},{a:'1300',dr:vat},{a:'2000',cr:net+vat}],'purchase',po.id,po.branch);
  S.payables.push({id:nextId('BL',4),payee:sup?.name||'Supplier',ref:po.id,date:TODAY,due:addD(TODAY,30),amt:r2(net+vat),paid:false});
  po.status='received';po.receivedOn=TODAY;log('Goods received',`${po.id} · ${R2(net+vat)}`);
}
function adjustStock(it,branch,delta,reason){
  const before=it.qty[branch]||0, after=Math.max(0,r2(before+delta)), real=r2(after-before);
  it.qty[branch]=after;
  const val=r2(Math.abs(real)*it.cost);
  if(val>0&&reason!=='Transfer'){
    if(real<0)post(TODAY,`Stock ${reason.toLowerCase()} – ${it.name}`,[{a:'5000',dr:val},{a:'1200',cr:val}],'stock',it.id,branch);
    else post(TODAY,`Stock ${reason.toLowerCase()} – ${it.name}`,[{a:'1200',dr:val},{a:'5000',cr:val}],'stock',it.id,branch);
  }
  S.stockLog.unshift({date:TODAY,item:it.id,branch,delta:real,reason,by:ROLES[ui.role].who});
  log('Stock adjusted',`${it.name} @ ${brOf(branch).name}: ${real>0?'+':''}${real} (${reason})`);
}
function transferStock(it,from,to,qty){
  qty=Math.min(qty,it.qty[from]||0);if(qty<=0)return 0;
  it.qty[from]=r2(it.qty[from]-qty);it.qty[to]=r2((it.qty[to]||0)+qty);
  S.stockLog.unshift({date:TODAY,item:it.id,branch:from,delta:-qty,reason:'Transfer out → '+brOf(to).name,by:ROLES[ui.role].who});
  S.stockLog.unshift({date:TODAY,item:it.id,branch:to,delta:qty,reason:'Transfer in ← '+brOf(from).name,by:ROLES[ui.role].who});
  log('Stock transfer',`${qty} × ${it.name}: ${brOf(from).name} → ${brOf(to).name}`);return qty;
}
/* ---- messaging with duplicate prevention + consent ---- */
function fillTpl(t,c,a){
  const first=(c?.name||'').split(' ')[0];const svc=a?apptLines(a).map(s=>s.name).join(' + '):'';
  return t.replace(/\{first_name\}/g,first).replace(/\{salon\}/g,S.settings.salon).replace(/\{service\}/g,svc||'your visit').replace(/\{date\}/g,a?lblD(a.date):'').replace(/\{time\}/g,a?tm(a.start):'')
    .replace(/\{branch\}/g,a?brOf(a.branch).name:'').replace(/\{review_link\}/g,S.settings.reviewLink).replace(/\{stylist\}/g,a?(staffOf(a.staffId)?.name.split(' ')[0]||''):'');
}
function queueMsg({kind,client,appt,text,channel,force}){
  const ch=channel||'whatsapp', key=kind+'|'+(appt?appt.id:client.id)+'|'+(kind==='birthday'?TODAY.slice(0,4):'');
  if(!force&&S.msgs.some(m=>m.key===key))return {skipped:'duplicate'};
  const cons=client.consent||{};
  if(!cons.popia)return {skipped:'no consent'};
  if(ch==='whatsapp'&&!cons.whatsapp)return {skipped:'no WhatsApp consent'};
  if(ch==='email'&&!cons.email)return {skipped:'no email consent'};
  const isMk=/^(campaign|birthday|rebook|anniv)/.test(kind); if(isMk&&!cons.marketing)return {skipped:'no marketing consent'};
  const m={id:nextId('M',5),ts:Date.now(),clientId:client.id,channel:ch,kind,key,text,status:'queued',apptId:appt?.id};
  const h=[...m.id].reduce((t,c)=>t+c.charCodeAt(0),0);
  if(typeof __REAL_NOW!=='undefined'){/* server: the outbox/provider reports the real status */}else if(!client.phone||(h%29===0)){m.status='failed';m.err=ch==='whatsapp'?'Number not registered on WhatsApp':'Delivery failed'}else m.status=(h%3===0)?'read':'delivered';
  S.msgs.unshift(m);if(API.on&&!S._seeding)apiDeliver(m,client);return {msg:m};
}
function audience(seg,branch){
  return S.clients.filter(c=>{const st=clientStats(c.id);
    if(branch&&branch!=='all'&&c.branch!==branch)return false;
    if(seg==='all')return true;
    const s=segmentsOf(c,st);
    return seg==='vip'?s.includes('VIP'):seg==='risk'?s.includes('At risk'):seg==='new'?s.includes('New'):seg==='bday'?s.includes('Birthday soon'):seg==='colour'?clientInvoices(c.id).some(i=>i.lines.some(l=>l.cat==='colour')):true});
}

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

