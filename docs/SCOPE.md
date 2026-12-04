# Requirements and agreed scope

Source: *BeautyBusiness Dashboard: Salon Development Plan & System Structure* (planning document, 5 pages). Section numbers below are the plan's. Line-by-line status: **CHECKLIST.md** (116 items).

## 1. Scope (plan §1 and §3)
A centralised salon management platform: appointments, clients, staff, services, stock, payments, payroll, accounting, marketing and business performance; clear, secure, mobile-friendly and scalable.

| Plan module (§3) | In scope | Where in the product |
|---|---|---|
| 1 Booking & appointment management | Online and staff-assisted bookings, availability, deposits, rescheduling, cancellations, reminders, waiting lists, no double-booking | Calendar; public page `/book/<address>`; client page `/account/<address>` |
| 2 Client management (CRM) | Profiles, visit history, consultation notes, preferences, allergies, consent, follow-ups, complaints | Clients |
| 3 Services, pricing & resources | Menu, duration, price, add-ons, staff skills, rooms/chairs/equipment, branch settings | Services; Settings → Branches |
| 4 Staff & attendance | Profiles, roles, skills, rosters, clock-in/out, leave, approvals, availability | Staff |
| 5 Checkout, invoices & payments | Invoices, receipts, deposits, balances, cash/card/EFT/split, discounts, refunds, approval controls | Checkout; PayFast for cards |
| 6 Stock & purchasing | Retail and consumable stock, service usage, suppliers, purchase orders, transfers, wastage, low-stock alerts | Stock |
| 7 Commissions & payroll | Commission rules, shared-service attribution, salary/commission arrangements, payroll runs, payslips (SARS 2026/27 tables) | Payroll |
| 8 Accounting | Double-entry ledger, expenses, receivables/payables, bank reconciliation, tax configuration, financial statements | Accounting |
| 9 Client care, loyalty & marketing | Birthday/anniversary, thank-you, review links, loyalty, promotions, campaigns, follow-up tasks | Client Care & Marketing |
| 10 Dashboards, reports & analytics | Role-based views, KPIs, drill-down, monthly goals | Dashboard; Reports |
| 11 Settings, integrations & administration | Onboarding, permissions, branches, messaging/email connections, subscription controls, audit logs, backups, platform administration | Settings; Platform |
| Phase 7 extras | Packages, memberships, business-type presets | Packages; Settings |

Roles (§4): Business Owner, Salon Manager, Reception, Stylist/Practitioner, Finance/Accountant, Stock Controller, Platform Administrator, each with the access listed in the plan.

## 2. Module priorities
All eleven modules are built. Suggested order for confirming and going live: (1) Bookings, Clients, Services, Staff; (2) Checkout and Payments; (3) Stock, Payroll, Accounting; (4) Client Care and Marketing; (5) Reports and Platform administration. The client confirms or changes this order in the requirements session.

## 3. Decisions the client must make (plan §8) and status
| Decision | Status |
|---|---|
| Approve requirements and module priorities | Open: requirements session |
| Review wireframes and visual design | Working prototype supplied (the demo); open for review |
| Provide service menus, staff information, policies, approved content | Open. The demo uses example data to be replaced in Settings |
| Confirm prices, deposits, cancellation rules, commissions, payroll and accounting policies | Open. Sensible defaults are set; each is editable |
| Provide authorised WhatsApp, email, payment and review-link access | Open. PayFast settings are entered by the owner; WhatsApp, SMS and email are simulated until verified accounts exist |
| Take part in milestone demonstrations and UAT | Open: see UAT.md |

## 4. Technology decision (plan §6, "to be confirmed")
The plan lists React/Next.js, Node/Python/Laravel and PostgreSQL/MySQL as *possible* choices and says the stack is chosen after discovery. This build uses plain JavaScript in the browser and Node.js, with PostgreSQL as the production database (SQLite for the demo and very small installs; the only third-party package is the optional `pg` driver). Reasons and the consequences, are in **DESIGN.md §4**. **The client should confirm this choice in the requirements session.**

## 5. Not included / assumptions
* Live WhatsApp, SMS and email delivery, and a live bank feed, need the client's verified provider accounts.
* Hosting, domain, backups off the server, training and support are arranged at deployment (HANDOVER.md).
* Tax tables are South African 2026/27; VAT 15% unless the business is not VAT-registered. An accountant should confirm policies.
