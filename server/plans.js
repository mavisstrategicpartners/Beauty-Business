'use strict';
/* Subscription tiers. Prices are in rand per month and are PLACEHOLDERS for the platform owner to confirm
   (whether they include VAT is also for the owner and their accountant to decide).
   limit: null = unlimited.  The server enforces every line below; the browser only hides what is locked. */
const base={card:true,autos:false,care:false,packages:false,payroll:false,reports:false,accounting:false,audit:false};
const grow={...base,autos:true,care:true,packages:true,payroll:true,reports:true};
const PLANS={
  Trial:  {label:'Free trial',price:0,   users:3,   branches:1,   msgs:100,  support:'Email',   ...grow,blurb:'14 days, all Growth features, Starter limits'},
  Starter:{label:'Starter',   price:590, users:3,   branches:1,   msgs:100,  support:'Email',   ...base,blurb:'Run the day: bookings, clients, checkout, stock and staff for one branch'},
  Growth: {label:'Growth',    price:1490,users:10,  branches:3,   msgs:1000, support:'Email',   ...grow,blurb:'Grow the business: automatic client messages, marketing, memberships, payroll and reports'},
  Pro:    {label:'Pro',       price:2490,users:null,branches:null,msgs:5000, support:'Priority',...grow,accounting:true,audit:true,blurb:'Run it like a chain: full accounting and VAT, audit trail, unlimited branches and users'},
  Internal:{label:'Internal', price:0,   users:null,branches:null,msgs:null, support:'',        ...grow,accounting:true,audit:true,blurb:'Platform'},
};
const PAID=['Starter','Growth','Pro'];
const FEATURES={autos:'Automatic client messages',care:'Marketing and client care',packages:'Packages and memberships',payroll:'Payroll and commissions',reports:'Reports and analytics',accounting:'Full accounting, VAT and bank import',audit:'Audit log and full data export'};
const TRIAL_DAYS=14, GRACE_DAYS=7;
const of=(name)=>PLANS[name]||PLANS.Starter;
const minPlan=(feature)=>PAID.find(n=>PLANS[n][feature])||'Pro';
const money=(n)=>'R'+Number(n).toLocaleString('en-ZA');
module.exports={PLANS,PAID,FEATURES,TRIAL_DAYS,GRACE_DAYS,of,minPlan,money};
