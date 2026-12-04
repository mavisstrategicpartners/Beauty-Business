const test=require('node:test'),assert=require('node:assert/strict');
const {TAX,annualTax,payeMonthly,uifMonthly,ageOn,medCreditMonthly}=require('../src/tax.js');
test('SARS 2026/27 bracket boundaries are continuous',()=>{
  for(let i=0;i<TAX.brackets.length-1;i++){const [up,,,]=TAX.brackets[i],next=TAX.brackets[i+1];assert.ok(Math.abs(annualTax(up)-(next[1]+(up-next[3])*next[2]))<1,'bracket '+i)}
  assert.equal(annualTax(245100),44118);assert.equal(annualTax(383100),79998);assert.equal(annualTax(1878600),666339);
});
test('tax threshold: nobody under 65 pays PAYE up to R99 000 a year',()=>{
  assert.equal(payeMonthly(99000/12),0);assert.ok(payeMonthly(99000/12+100)>0);
  assert.equal(payeMonthly(153250/12,{age:65}),0);assert.equal(payeMonthly(171300/12,{age:75}),0);
  assert.ok(payeMonthly(153250/12+100,{age:64})>payeMonthly(153250/12+100,{age:65}));
});
test('rebates by age',()=>{
  const b=payeMonthly(30000),s=payeMonthly(30000,{age:65}),t=payeMonthly(30000,{age:75});
  assert.ok(Math.abs((b-s)-9765/12)<0.02);assert.ok(Math.abs((s-t)-3249/12)<0.02);
});
test('medical scheme fees tax credit',()=>{
  assert.equal(medCreditMonthly(0),0);assert.equal(medCreditMonthly(1),376);assert.equal(medCreditMonthly(2),752);assert.equal(medCreditMonthly(4),752+2*254);
  assert.ok(Math.abs(payeMonthly(25000)-payeMonthly(25000,{medMembers:2})-752)<0.02);
  assert.equal(payeMonthly(10000,{medMembers:4}),0,'credit can not make PAYE negative');
});
test('worked examples',()=>{ // taxable R16 000/month -> R192 000 a year
  assert.equal(payeMonthly(16000),1395);               // (192000*18% - 17820)/12 = 1395
  assert.equal(payeMonthly(50000),11075.58);            // 600000: 125599+(600000-530200)*36% = 150727; -17820 = 132907 /12
});
test('UIF is 1% capped at R17 712 of monthly pay',()=>{assert.equal(uifMonthly(10000),100);assert.equal(uifMonthly(17712),177.12);assert.equal(uifMonthly(50000),177.12);assert.equal(uifMonthly(-5),0)});
test('age is worked out on a given date',()=>{assert.equal(ageOn('1990-06-15','2026-06-14'),35);assert.equal(ageOn('1990-06-15','2026-06-15'),36);assert.equal(ageOn('',  '2026-01-01'),30)});
