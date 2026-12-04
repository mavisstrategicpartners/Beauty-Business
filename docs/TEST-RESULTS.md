# Test results

Generated 2026-12-03T05:58:41.164Z by `node tools/test-report.js` on Node v22.23.4.

## Automated server and logic tests (`npm test`)

**84 passed, 0 failed** of 86.

- PASS: sign-in: success, wrong password, unknown user give the same style of answer
- PASS: account locks after 5 wrong passwords, even for the right password; owner can unlock
- PASS: tokens: tampered, missing and logged-out tokens are rejected
- PASS: password reset: one-time token, policy enforced, old sessions revoked, no account enumeration
- PASS: role matrix on reading data
- PASS: role matrix on writing data
- PASS: stylists can only change their own appointments; reception only their own branch
- PASS: approvals and refunds need the right role
- PASS: ledger rules: unbalanced, negative, edited and deleted journals are refused; balanced ones accepted
- PASS: invoices are tax documents: amounts frozen, numbers unique, no deletion
- PASS: booking conflict is caught on the server
- PASS: payroll is checked against the SARS tables
- PASS: stock can not go negative; package usage can not exceed what was sold
- PASS: invoice and journal numbers come from the server and never repeat under parallel requests
- PASS: tenant isolation: a second business can not see or change the first one's data
- PASS: suspended businesses are signed out and can not sign in
- PASS: users: owner manages own business only; can not make admins; can not demote or disable self
- PASS: audit log is hash-chained: editing or deleting a row is detected
- PASS: every save is audited with the real identity of the person
- PASS: messages: duplicate prevention, invalid numbers fail permanently, retries with back-off then dead letter
- PASS: card charges are idempotent per reference; bank CSV import parses and de-duplicates ids
- PASS: backup then restore returns the data to that point; a safety copy is made first
- PASS: full data export is owner only
- PASS: change password: needs current password, enforces policy, ends other sessions
- PASS: malformed and oversized requests get clean errors, not crashes
- PASS: rate limiting on sign-in
- PASS: a booking for tomorrow gets one reminder, once, only with consent; birthday waits for 09:00 and marketing consent
- PASS: before 09:00 no birthday greetings go out
- PASS: a paid visit gets a thank-you and a review request once; a no-show gets a follow-up; anniversary needs the first visit a year ago
- PASS: file backup is consistent, checksummed, verifiable and pruned
- PASS: a backup whose books do not balance is detected and refused on restore
- PASS: restore tool: verifies, refuses a bad file, keeps the old database, and the restored data matches
- PASS: API: owner can verify a backup; only platform admin can write a file backup; reception cannot touch backups
- PASS: simple ISO csv still works
- PASS: semicolon, decimal comma, DD/MM/YYYY, BOM, thousands spaces
- PASS: separate debit/credit columns and bracket negatives
- PASS: month-first only when the data proves it; CR/DR suffixes; DD Mon YYYY; summary rows reported
- PASS: header after preamble lines, tab delimited, and no-header files
- PASS: garbage is rejected with a clear message, never guessed
- PASS: public config, slots, booking, double-booking guard, manage, cancel
- PASS: online booking can be switched off and respects the service list
- PASS: deposit flow in simulated mode: pay page, ledger posting, idempotent
- PASS: PayFast signature matches the documented algorithm
- PASS: PayFast ITN: signature, amount and replay are enforced (sandbox config)
- PASS: per-business PayFast settings: owner only, secrets encrypted, used for notifications; booking address editable
- PASS: client signs in with a code, sees only their own data, can cancel and edit details
- PASS: code is locked after 5 wrong tries and is rate limited; production never returns it
- PASS: 20 clients try to book the same slot with the same stylist at once: exactly one gets it
- PASS: "no preference" bookings in parallel never double-book any stylist, and never exceed the people available
- PASS: two receptionists save clashing appointments at the same moment: one is saved, one is refused
- PASS: invoice numbers: 40 parallel allocations are all unique; a duplicate invoice number is refused
- PASS: the same PayFast payment notification delivered 8 times at once posts the deposit exactly once
- PASS: randomised sales and refunds keep the books balanced and every rand accounted for (300 sales, 3 seeds, VAT on and off)
- PASS: refunds: exact VAT reversal, over-refund capped, package safeguards
- PASS: a booked service with a deposit: deposit is a liability until used, then revenue; no VAT on the deposit itself
- PASS: on-account balance is cleared by a later payment and the receivable returns to zero
- PASS: health check is public, cheap and reveals nothing sensitive
- PASS: alerts fire once, remind every 6 hours, and announce when resolved
- PASS: real events raise alerts: rejected PayFast notices, lock-outs, server errors
- PASS: who sees what: owner sees only their business, reception nothing, platform admin everything
- PASS: missing or stale database backups raise a critical alert, and a fresh verified backup clears it
- PASS: integrity job finds a tampered audit trail or an unbalanced ledger
- PASS: alert delivery: webhook receives the text; a dead webhook never breaks the app; email goes through the outbox
- PASS: PostgreSQL refuses an unbalanced journal when the transaction commits # SKIP
- PASS: PostgreSQL backup: pg_dump file is checksummed, restored into a scratch database and checked; a damaged copy is refused # SKIP
- PASS: every record type reads back exactly as it was written, in the same order, with its lines
- PASS: only the rows that changed are rewritten
- PASS: the database itself refuses a duplicate invoice number, a double-booked stylist, and records that point at nothing
- PASS: an older database (records as JSON documents) is converted once, with a safety copy, and nothing changes; an unconvertible one is left untouched
- PASS: secure by default: no development helpers unless explicitly switched on
- PASS: demo/development mode refuses to start on a public address
- PASS: password reset: the emailed link never uses the visitor-supplied Host header; owner gets a one-time link; no token leaks to strangers
- PASS: security headers on every kind of response; CSP forbids inline-script injection on the app pages; HSTS on https deployments
- PASS: static files: no path traversal, no directory listing, only GET
- PASS: behind a reverse proxy: rate limits use the real visitor, not the proxy; X-Forwarded-For ignored unless trusted
- PASS: stored XSS: hostile text typed by a public visitor is escaped everywhere it is shown to staff
- PASS: sign-in replies never reveal which emails have accounts, and anonymous requests cannot send big bodies
- PASS: SARS 2026/27 bracket boundaries are continuous
- PASS: tax threshold: nobody under 65 pays PAYE up to R99 000 a year
- PASS: rebates by age
- PASS: medical scheme fees tax credit
- PASS: worked examples
- PASS: UIF is 1% capped at R17 712 of monthly pay
- PASS: age is worked out on a given date
- PASS: keywords
- PASS: replies confirm, flag a change, and cancel only when no deposit is held; strangers and bad keys get nothing

## Browser tests (`npm run test:browser`)

- PASS: tests/engine.browser.js (2 s)
- PASS: tests/e2e-api.js (10 s)
- PASS: tests/demo-smoke.js (10 s)
- PASS: tests/demo-logic.js (2 s)
- PASS: tests/demo-ui-flows.js (4 s)
- PASS: tests/demo-login.js (3 s)
- PASS: tests/demo-setup.js (3 s)
- PASS: tests/keyboard.js (2 s)
- PASS: tests/goals.js (3 s)
- PASS: tests/drill.js (6 s)
- PASS: tests/plan-features.js (2 s)

## Accessibility (WCAG 2.1 AA, axe-core)

- PASS: tests/a11y.js: front page (light) violations: 0 | front page (dark) violations: 0 | screens scanned: 334 | distinct issues: 0 | login issues: 0
- PASS: tests/public-a11y.js: light book/branch violations: 0 | light book/services violations: 0 | light book/stylist violations: 0 | light book/time violations: 0 | light book/details violations: 0 | light account/phone violations: 0 | light account/code violations: 0 | light account/home violations: 0 | dark book/branch violations: 0 | dark book/services violations: 0 | dark book/stylist violations: 0 | dark book/time violations: 0 | dark book/details violations: 0 | dark account/phone violations: 0 | dark account/code violations: 0 | dark account/home violations: 0 | public pages: 0 violations

## Not covered by automated tests

* A manual pass with a screen reader (NVDA / VoiceOver) and real-user usability testing.
* Live provider behaviour: PayFast (sandbox, then live), WhatsApp, SMS and email.
* Load testing for many businesses on one server.
* Independent penetration test and dependency review before real client data.
* User acceptance testing and sign-off by the client (UAT.md).
