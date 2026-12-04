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
