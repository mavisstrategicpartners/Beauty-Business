const test=require('node:test'),assert=require('node:assert/strict');const {parseBankCsv:P}=require('../server/integrations.js');
test('simple ISO csv still works',()=>{const r=P('date,description,amount\n2026-03-02,"Card, Ubuhle",1450.50\n2026-03-03,Rent,-8000');assert.deepEqual(r.lines,[{date:'2026-03-02',desc:'Card, Ubuhle',amt:1450.5},{date:'2026-03-03',desc:'Rent',amt:-8000}])});
test('semicolon, decimal comma, DD/MM/YYYY, BOM, thousands spaces',()=>{const r=P('﻿Date;Description;Amount;Balance\n05/03/2026;POS PURCHASE WOOLWORTHS;-1 234,50;9 000,00\n13/03/2026;SALARY;R 25 000,00;34 000,00');assert.deepEqual(r.lines.map(l=>[l.date,l.amt]),[['2026-03-05',-1234.5],['2026-03-13',25000]]);assert.equal(r.detected.delimiter,'semicolon')});
test('separate debit/credit columns and bracket negatives',()=>{const r=P('Posting Date,Narrative,Debit,Credit\n2026/04/01,Stock,500.00,\n2026/04/02,Takings,,900.00\n2026/04/03,Fee,"(12.30)",');assert.deepEqual(r.lines.map(l=>l.amt),[-500,900,-12.3])});
test('month-first only when the data proves it; CR/DR suffixes; DD Mon YYYY; summary rows reported',()=>{
  assert.deepEqual(P('Date,Details,Amount\n03/14/2026,A,10\n03/15/2026,B,20').lines.map(l=>l.date),['2026-03-14','2026-03-15']);
  assert.equal(P('Date,Details,Amount\n03/04/2026,A,10').lines[0].date,'2026-04-03');
  const r=P('Date,Details,Amount\n5 Mar 2026,Deposit,100.00 CR\n6 Mar 2026,Fee,15.00 DR\nTotal,,85.00');assert.deepEqual(r.lines.map(l=>l.amt),[100,-15]);assert.equal(r.skipped.length,1);assert.match(r.skipped[0].reason,/summary/)});
test('header after preamble lines, tab delimited, and no-header files',()=>{
  assert.equal(P('Account: 123\nStatement\n\nDate\tDescription\tAmount\n2026-05-01\tX\t5').lines.length,1);
  assert.equal(P('2026-05-01,Coffee,-45.00\n2026-05-02,EFT in,300.00').lines.length,2)});
test('garbage is rejected with a clear message, never guessed',()=>{assert.ok(P('hello world\nfoo bar').detected.error);assert.equal(P('').lines.length,0)});
