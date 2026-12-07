'use strict';
/* Subscription tiers. Prices are in rand per month and are PLACEHOLDERS for the platform owner to confirm
   (whether they include VAT is also for the owner and their accountant to decide).
   limit: null = unlimited.  The server enforces users, branches, card payments and automations. */
const PLANS={
  Trial:  {label:'Free trial',price:0,   users:3,   branches:1,   card:true,autos:true, blurb:'14 days, all Growth features, Starter limits'},
  Starter:{label:'Starter',   price:590, users:3,   branches:1,   card:true,autos:false,blurb:'One branch, up to 3 users, online bookings and card payments'},
  Growth: {label:'Growth',    price:1490,users:10,  branches:3,   card:true,autos:true, blurb:'Up to 3 branches, 10 users, automatic client messages'},
  Pro:    {label:'Pro',       price:2490,users:null,branches:null,card:true,autos:true, blurb:'Unlimited branches and users, everything included'},
  Internal:{label:'Internal', price:0,   users:null,branches:null,card:true,autos:true, blurb:'Platform'},
};
const PAID=['Starter','Growth','Pro'];
const TRIAL_DAYS=14, GRACE_DAYS=7;
const of=(name)=>PLANS[name]||PLANS.Starter;
const money=(n)=>'R'+Number(n).toLocaleString('en-ZA');
module.exports={PLANS,PAID,TRIAL_DAYS,GRACE_DAYS,of,money};
