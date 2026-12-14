# Requirements checklist — BeautyBusiness Dashboard plan

Every item in the planning document, where it lives in the product, and how it is proven.

| Status | Meaning | Items |
|---|---|---|
| ✅ | Built and tested | 101 |
| 🟡 | Built; outside provider simulated | 10 |
| 🟠 | Partly built (limit stated) | 4 |
| 🔵 | Needs the client / hosting / sign-off | 5 |
| | **Total** | **120** |


## §1 Overview

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Centralised platform covering appointments, clients, staff, services, stock, payments, payroll, accounting, marketing, performance | All 12 screens in the left menu | tests/demo-smoke.js (every screen, every role) |
| 🟠 | Clear, secure, mobile-friendly, scalable | Responsive layout (phone/tablet/desktop), server-side security. PostgreSQL in production. Load-tested for one salon (figures and limits in docs/LOAD-AND-SECURITY.md); not tested for many businesses on one server | tests/a11y.js, tools/load-test.js |

## §2 Structure

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Main dashboard and navigation by role | Dashboard + role-based left menu | tests/demo-smoke.js |
| ✅ | Shared foundation: database | server/db.js, server/schema.js, server/store.js (PostgreSQL or SQLite, relational tables) | tests/relational.test.js |
| ✅ | Shared foundation: authentication | server/auth.js (scrypt hashing, signed sessions, lock-out, reset) | tests/api.test.js (sign-in, lock-out, tokens, reset) |
| ✅ | Shared foundation: permissions | server/policy.js; Settings → Users & permissions | tests/api.test.js (role matrix read/write) |
| 🟡 | Shared foundation: notifications | server/integrations.js outbox, retries, receipts | tests/api.test.js (messages) |
| ✅ | Shared foundation: audit logs | Hash-chained audit log; Settings → Audit log | tests/api.test.js (tamper detection) |
| ✅ | Shared foundation: backups | Nightly + manual + restore with integrity check | tests/api.test.js (backup/restore) |

## §3.1 Bookings

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Online booking | Public page at /book/<your-name>: branch, services, stylist or "no preference", live times from the same engine as the calendar, POPIA consent, manage/cancel link, honeypot + rate limits. Switch on under Settings → Online booking. Deposits are paid through PayFast when it is configured | tests/booking.test.js |
| ✅ | Staff-assisted bookings | Bookings & Calendar → New booking | tests/demo-ui-flows.js |
| ✅ | Calendar availability (hours, shifts, leave, buffers) | findConflict / freeSlots / nextAvailable | tests/engine.browser.js (availability engine) |
| ✅ | Deposits | Deposit rule by price; kept on late cancel / no-show, refunded otherwise | tests/engine.browser.js (deposit rules) |
| ✅ | Rescheduling and cancellations | Drag/move, cancel, no-show with reason | tests/demo-ui-flows.js |
| 🟡 | Reminders | Server job runs every 15 min with nobody signed in: 24h and 2h reminders, once per booking, consent respected; goes out through the outbox (provider simulated until credentials exist) | tests/automations.test.js |
| ✅ | Waiting lists | Waitlist panel → book from waitlist | tests/demo-ui-flows.js |
| ✅ | Prevention of double-booking | Checked in the browser AND re-checked on the server on every save | tests/engine.browser.js, tests/api.test.js (booking conflict 409) |

## §3.2 Clients

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Client profiles, visit history | Clients → profile with visit history | tests/plan-features.js |
| ✅ | Consultation notes, preferences, allergies (warned at booking and checkout) | Client profile → notes/allergy | tests/demo-ui-flows.js |
| ✅ | Consent and communication preferences (POPIA, WhatsApp, email, marketing) | Client profile → consent; enforced when queuing messages | tests/engine.browser.js (messages: consent) |
| ✅ | Care follow-ups and complaints | Clients → complaints create a manager follow-up task; follow-up tasks can be added per client | tests/plan-features.js |

## §3.3 Services

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Service menu, duration, pricing, add-ons | Services & Pricing; add-ons add price and time to a ticket | tests/plan-features.js, tests/demo-setup.js |
| ✅ | Staff skills | Staff profile skills; booking only offers qualified staff | tests/engine.browser.js (availability) |
| ✅ | Rooms / chairs / equipment (capacity per branch) | Services & Pricing → Resources | tests/engine.browser.js (availability: capacity) |
| ✅ | Branch-specific settings and pricing | Add, edit and close branches (address, hours per day, capacity, price adjustment, services offered) under Settings → Business; unlimited branches | tests/demo-setup.js |

## §3.4 Staff

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Staff profiles, roles, skills | Staff & Attendance; staff editor with skills and pay arrangement | tests/demo-setup.js |
| ✅ | Rosters, availability | Roster and shifts | tests/engine.browser.js |
| ✅ | Clock-in/out and attendance approvals | Attendance tab (approve / flag) | tests/demo-ui-flows.js |
| ✅ | Leave | Leave requests and approval; blocks bookings | tests/engine.browser.js (availability: leave) |

## §3.5 Checkout

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Invoices and receipts | Checkout & Payments → tax invoice, receipt copy / WhatsApp | tests/engine.browser.js |
| ✅ | Deposits and balances (leave balance on account, receive later) | POS and Receivables | tests/engine.browser.js (sale with deposit/discount/tip) |
| ✅ | Cash / card / EFT / split payments | POS payments | tests/engine.browser.js |
| ✅ | Card payments through a provider | PayFast integrated: signed checkout, ITN webhook (signature, source, amount, server confirmation, replay-safe), deposits post to the ledger, "send payment link" at the till. Each business enters its own merchant details in Settings → Integrations (encrypted at rest, owner only);  runs against the PayFast sandbox or an offline simulator until then | tests/booking.test.js |
| ✅ | Discounts with approval controls | Discount limit, manager approval queue | tests/api.test.js (approvals need role) |
| ✅ | Refunds with approval controls | Refund by role, otherwise request → approval | tests/engine.browser.js (refund), tests/api.test.js |

## §3.6 Stock

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Retail and consumable stock | Stock & Purchasing → Inventory | tests/demo-logic.js |
| ✅ | Usage linked to services (deducted on sale) | Service recipes deduct consumables; usage & cover report | tests/demo-logic.js |
| ✅ | Suppliers and purchase orders, goods received | Purchase orders → receive posts to ledger/payables | tests/demo-ui-flows.js |
| ✅ | Stock transfers between branches | Transfer action with stock log | tests/demo-ui-flows.js |
| ✅ | Wastage / adjustments (reason, ledger entry) | Adjust stock | tests/demo-logic.js |
| ✅ | Low-stock alerts | Alerts bell + Dashboard; appears when stock reaches the reorder level and clears when topped up | tests/plan-features.js |

## §3.7 Payroll

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Configurable commission rules per category | Payroll → Rules; per-staff rates | tests/engine.browser.js (commission) |
| ✅ | Shared-service attribution (assistant share) | Checkout assistant %  | tests/demo-logic.js |
| ✅ | Salary/commission arrangements (employee vs contractor) | Payroll details per person | tests/engine.browser.js |
| ✅ | South African PAYE (2026/27 tables, age rebates, medical credits), UIF, SDL | src/tax.js; checked again on the server before a pay run is saved | tests/tax.test.js, tests/engine.browser.js, tests/api.test.js (paye_mismatch) |
| ✅ | Payroll runs and payslips | Payroll → run, payslip view; posts to the ledger | tests/engine.browser.js (payroll posting) |

## §3.8 Accounting

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Integrated double-entry ledger | Every sale/refund/expense/payroll posts balanced journals; server refuses unbalanced or edited journals | tests/engine.browser.js, tests/api.test.js (ledger rules) |
| ✅ | Expenses | Accounting → Expenses (VAT split, cash/EFT/unpaid) | tests/demo-ui-flows.js |
| ✅ | Receivables / payables | Receivables on invoices; Payables → pay bill | tests/demo-ui-flows.js |
| 🟡 | Bank reconciliation | Match statement lines to ledger; CSV import. Live bank feed is not connected | tests/api.test.js (bank import), tests/demo-logic.js |
| ✅ | Tax configuration (VAT on/off, rate, number) | Settings → Business: VAT on/off, rate and number change every invoice calculation | tests/plan-features.js, tests/money.test.js |
| ✅ | Financial statements (P&L, balance sheet, trial balance, VAT) | Accounting → Reports | tests/engine.browser.js (trial balance = balance sheet) |
| ✅ | Packages and memberships accounting (deferred revenue, breakage, recurring billing) | Accounts 2250, 4200, 4300 | tests/engine.browser.js (packages/memberships) |

## §3.9 Client care

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| 🟡 | Birthday and anniversary greetings | Server job (birthday from 09:00 with marketing consent; anniversary one year after first visit), once per year per client | tests/automations.test.js |
| 🟡 | Post-visit thank-you messages and review links | Server job queues thank-you and review request after payment, once per visit | tests/automations.test.js |
| ✅ | Loyalty points and redemption | Checkout → redeem points | tests/demo-logic.js |
| 🟡 | Promotions and campaigns with audience segments and consent | Client Care & Marketing → Campaigns | tests/engine.browser.js (messages: consent, duplicates) |
| ✅ | Follow-up tasks | Tasks list; created by complaints and follow-ups | tests/plan-features.js |
| ✅ | Packages | Packages & Memberships; sold and redeemed at checkout | tests/engine.browser.js |
| 🟡 | Memberships (recurring billing, member discount, pause/cancel, declined cards) | Billing run raises invoices; card charge is simulated | tests/engine.browser.js |
| ✅ | Client login and self-service account | Clients sign in at /account/<name> with mobile number + one-time code and see bookings, history, packages, membership and points; they can cancel and edit their details. The code goes out through the simulated SMS adapter until an SMS provider is connected (demo mode shows the code on screen) | tests/clientportal.test.js |

## §3.10 Reports

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Role-based dashboards for owner, manager, reception, finance, stock lead, practitioners | Each role gets its own dashboard; money figures stay with owner, manager and finance | tests/plan-features.js |
| ✅ | KPIs and drill-down reporting | Reports & Analytics: every headline figure, category, practitioner, service and payment method opens the invoices or clients behind it; the drill-down total always equals the figure clicked; CSV download | tests/drill.js |
| ✅ | Client-care dashboard | Client Care → overview / tasks / segments | tests/plan-features.js |

## §3.11 Settings

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Business onboarding | Settings → Business setup progress; platform admin creates a business with owner login | tests/api.test.js (tenant isolation) |
| ✅ | Permissions (editable role → screen matrix, enforced on the server) | Settings → Users & permissions | tests/api.test.js |
| ✅ | Branches | Full branch management in the app | tests/demo-setup.js |
| 🟡 | Messaging / email connections | Integration list and monitor; adapters in server/integrations.js are simulators with a one-function swap to go live | tests/api.test.js |
| ✅ | Subscription controls | Platform console: plan, suspend/reactivate (signs everyone out) | tests/api.test.js (suspended tenants) |
| ✅ | Audit logs | Hash-chained, real identities, verify button | tests/api.test.js |
| ✅ | Backups | Nightly, manual, restore, fingerprint check | tests/api.test.js |
| ✅ | Platform administration | Admin console: businesses, users, audit integrity, queue, backups, health | tests/e2e-api.js |
| ✅ | Business-type configuration (salon / barber / spa presets) | Settings → Business type: one-click presets for salon, barber and spa (services, resources, terminology) that can then be edited | tests/demo-setup.js |

## §4 Roles

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Business Owner | Full access | tests/api.test.js |
| ✅ | Salon Manager | No payroll or bank reconciliation | tests/api.test.js |
| ✅ | Reception (one branch) | Branch-locked on the server; no ledger/payroll data is even sent | tests/api.test.js, tests/e2e-api.js |
| ✅ | Stylist / Practitioner (own appointments only) | Server rejects changes to other people's appointments | tests/api.test.js |
| ✅ | Finance / Accountant | Ledger, payroll, reconciliation; cannot approve discounts | tests/api.test.js |
| ✅ | Stock Controller | Sees stock only; cannot post manual journals | tests/api.test.js |
| ✅ | Platform Administrator (cannot read a business's records) | Admin console only | tests/e2e-api.js |

## §5 Phase 1

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| 🔵 | Discovery & confirmation | Needs the requirements session with the client | — |

## §5 Phase 2

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | UX/UI design and clickable prototype | The published prototype / this app | tests/demo-ui-flows.js |

## §5 Phase 3

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Database and architecture design | server/ (schema in server/db.js); README architecture notes | tests/api.test.js |

## §5 Phase 4

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Core development: authentication, roles, setup, shell, clients, services, staff, calendar | See modules above | tests/api.test.js, tests/e2e-api.js, tests/demo-ui-flows.js |

## §5 Phase 5

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Operations and finance development | See modules above | tests/money.test.js, tests/api.test.js, tests/demo-logic.js |

## §5 Phase 6

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Client care and automation with WhatsApp/email (consent respected, never sent twice, failures kept and retried) | Runs on the server every 15 minutes; WhatsApp goes out from each salon's own connected number | tests/automations.test.js, tests/messaging-plans.test.js |

## §5 Phase 7

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Reporting, branch views, packages, memberships | See modules above (business-type presets: Settings → Business) | tests/engine.browser.js |

## §5 Phase 8

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Testing & QA | tests/ folder: 7 PAYE + 26 API + 22 engine + 14 end-to-end + demo suites + accessibility scan | docs/TEST-RESULTS.md, npm test |

## §5 Phase 9

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| 🔵 | Client review and UAT | Needs the client; see UAT script in UAT.md | UAT.md |

## §5 Phase 10

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| 🟠 | Deployment, handover, training, support | Dockerfile, GO-LIVE.md, docs/HANDOVER.md (deployment steps, training plan, support and maintenance process) supplied; the client chooses and pays for hosting, delivers the training sessions and agrees the support responsibilities | docs/HANDOVER.md |

## §6 Architecture

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Frontend: responsive dashboard | Single-page app (plain JavaScript; the plan suggested React/Next as one option) | tests/a11y.js |
| ✅ | Backend/API: business rules, workflows, authentication, integrations | Node.js, no third-party packages | tests/api.test.js |
| ✅ | Database: secure relational records, transaction consistency | PostgreSQL (set DATABASE_URL), or SQLite for the demo, with one table per record type, child tables for lines, unique/foreign-key/check rules enforced by the database, a database-level balanced-journal rule on PostgreSQL, transactions around every save. Same 86 server tests pass on both. Existing data converts automatically and verifiably; tools/migrate-to-postgres.js moves SQLite data to PostgreSQL. Client to confirm PostgreSQL as the production choice | tests/relational.test.js, tests/postgres.test.js, npm run test:postgres |
| ✅ | Move existing data to PostgreSQL without loss | tools/migrate-to-postgres.js copies a database into an empty PostgreSQL and verifies records, ledgers, audit chains and row counts; tested on a full demo business (321 clients, 2,398 bookings, 1,879 invoices, 3,517 journals) | tools/migrate-to-postgres.js, docs/LOAD-AND-SECURITY.md |
| ✅ | Messaging: each salon connects its own authorised, verified WhatsApp Business number (Meta Cloud API); email (Resend) and SMS (BulkSMS) adapters | Settings → Integrations → WhatsApp: Phone number ID, token, App secret, approved template; "Test connection" must pass before the number is used; Meta's verified name and quality shown | tests/messaging-plans.test.js, tests/whatsapp-ui.js |
| ✅ | Integration monitoring for WhatsApp: a broken connection is flagged, logged for the platform, shown to the owner, and never silently moved to another number | Platform admin → Businesses → WhatsApp column; owner's WhatsApp card; failed messages stay in the message log | tests/messaging-plans.test.js |
| ✅ | Client replies reach the right salon (per-salon webhook, signed with that salon's own app secret, verify token) | /api/webhooks/whatsapp/<booking address> | tests/messaging-plans.test.js |
| ✅ | Manual WhatsApp from a client card (opens a ready-typed chat; staff send it) | Client profile → WhatsApp button (hidden from practitioners, who see masked numbers) | tests/whatsapp-ui.js |
| 🔵 | Each salon provides its authorised WhatsApp access: verified Meta business, a number, an approved template | The salon does this once with Meta; the app shows each step | — |
| 🟠 | Hosting & security: deployment, backups, monitoring, access controls | Security headers, rate limiting, backups, health endpoint, admin monitoring are built; hosting/monitoring service choice is with the client | tests/api.test.js |

## §3.10 Dashboards

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Monthly revenue goals with month-end projection (owner/manager) | Dashboard → Monthly goals, per branch and for the whole business | tests/goals.js |

## §3.1 Booking

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Client replies to reminders: 1 confirms, 2 asks to reschedule, NO cancels (cancel with a deposit is flagged for staff, never refunded automatically) | POST /api/webhooks/inbound from the SMS/WhatsApp provider (needs BB_WEBHOOK_KEY); live once a provider is connected | tests/twoway.test.js |

## §6 Architecture

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Monitoring and alerts | /healthz, events log, 5-minute health checks with webhook/email alerts (once, reminders, resolved), nightly integrity check, alerts card for owners and platform admin | tests/monitoring.test.js |

## §7 Testing

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Load and automated security scan | Load test of public booking, slots and whole-state loads (figures and limits in docs/LOAD-AND-SECURITY.md); scan of all 58 routes with hostile input found and fixed account enumeration and oversized anonymous bodies. Not an independent penetration test | tests/security.test.js, tools/load-test.js, tools/security-scan.js |
| ✅ | Security hardening | Secure by default (no on-screen codes/reset links in production, demo refuses a public address), HSTS and hash-based CSP, reset links not built from Host header, proxy-aware rate limits, path-traversal and XSS checks | tests/security.test.js |
| ✅ | Financial accuracy under random load | 300 randomised sales with splits, deposits, tips, discounts and refunds, with VAT on and off: books balance, cash/receivables/deposits/tips reconcile; deliberately injected bugs are caught | tests/money.test.js |
| ✅ | Simultaneous bookings and repeated payment notices | 20 clients racing for one slot, parallel staff saves, duplicate invoice numbers, 8 identical PayFast notices: one booking, one invoice, one deposit | tests/concurrency.test.js |
| ✅ | Secure sign-in, password recovery, role-based permissions |  | tests/api.test.js |
| ✅ | Business and branch data isolation |  | tests/api.test.js (tenant isolation, branch) |
| ✅ | Booking conflicts, unavailable staff, rescheduling |  | tests/engine.browser.js, tests/api.test.js |
| ✅ | Invoice, deposit, refund, commission, payroll, accounting calculations |  | tests/engine.browser.js, tests/tax.test.js |
| ✅ | Stock movement and service-consumption reconciliation |  | tests/demo-logic.js |
| ✅ | Notification permissions, duplicate prevention, failed-send handling |  | tests/engine.browser.js, tests/api.test.js |
| 🟠 | Responsive design, accessibility, usability | Automated WCAG 2.1 AA scan: 0 violations across 334 screens (light and dark); keyboard tests cover dialog focus trap, Escape and focus return, tab arrows, skip link, keyboard-operable calendar. A manual pass with a screen reader (NVDA/VoiceOver) and real-user usability testing are still needed (a step-by-step script is in docs/SCREEN-READER-TEST.md; a person has to run it) | tests/a11y.js, tests/keyboard.js, tests/demo-ui-flows.js (mobile) |
| ✅ | Audit trails, backups, restore testing, data export | Daily whole-database file backup verified on creation (checksum, database integrity, ledgers, audit chains), by pg_dump and a scratch-database restore on PostgreSQL; restore tool refuses damaged or unbalanced backups and keeps the old database | tests/backup.test.js, tests/postgres.test.js |
| 🔵 | User acceptance testing and sign-off | UAT.md script provided; sign-off is the client's | UAT.md |

## §8 Client

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| 🔵 | Approve requirements and priorities; review wireframes; provide menus, staff, policies, content; confirm prices, deposits, cancellation, commissions, payroll and accounting policies; provide WhatsApp/email/payment/review-link access; join demos and UAT | The app is seeded with example data and sensible defaults to be replaced by the client's own | — |

## §9 Deliverables

| | Requirement | Where / how | Evidence |
|---|---|---|---|
| ✅ | Requirements and scope document | docs/SCOPE.md (scope, module priorities, decisions needed) and this checklist; the client signs it off in the requirements session | docs/SCOPE.md |
| ✅ | System structure and database design | docs/DESIGN.md (structure, entities and relationships, integrity rules, architecture decision) + server/db.js schema | docs/DESIGN.md |
| ✅ | User flows, wireframes, UI prototype | Working prototype: the demo page and the running app | tests/demo-ui-flows.js |
| ✅ | Working dashboard and approved modules | The running product, all suites | tests/e2e-api.js |
| 🟡 | Configured integrations and automation workflows | Automation workflows are live; providers are simulated until credentials exist | — |
| ✅ | Test results and user acceptance checklist | docs/TEST-RESULTS.md (generated by tools/test-report.js) + UAT.md | docs/TEST-RESULTS.md |
| ✅ | Deployment, user guide, handover documentation | USER-GUIDE.md (day-to-day use), GO-LIVE.md, docs/HANDOVER.md, README.md, Dockerfile, backup and restore tool | USER-GUIDE.md |
