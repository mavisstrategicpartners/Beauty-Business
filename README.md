# BeautyBusiness Dashboard

A salon management platform built from the *Salon Development Plan & System Structure* document: bookings, clients, services, staff, checkout, stock, commissions and payroll (SARS PAYE), double-entry accounting, packages and memberships, client care, reports, settings, and a platform administration console.

* `CHECKLIST.md` — every requirement in the plan, where it lives, how it is tested, and what is still simulated or left to the client.
* `UAT.md` — acceptance script for the salon team.

## Two ways to run it

**1. Real system (recommended): `node server/server.js`**
Needs Node.js 22.13 or newer. No `npm install` is needed to run it (no third-party packages).

```
node server/server.js            # http://localhost:8787
```

On first start it creates an empty database in `server/data/` and prints a **one-time password** for the platform administrator (`platform@beautybusiness.example`, or `BB_ADMIN_EMAIL`). Sign in, you will be asked to choose your own password, then use **New business** to create a salon and hand its owner a temporary password. To choose the administrator password yourself, set `BB_ADMIN_PASSWORD`.

Put it behind HTTPS (Caddy, nginx or a cloud load balancer). A `Dockerfile` is included.

**Try it with sample data (never on the internet):** `BB_DEMO=1 node server/server.js` loads a sample salon with one account per role: naomi@ (owner), busisiwe@ (manager), nomsa@ (reception), thandi@ (stylist), ruth@ (finance), kagiso@ (stock), all `@ubuhle.example`, and platform@beautybusiness.example (platform admin). Their password is `BB_DEMO_PASSWORD` (default `Salon#2026`). The sign-in page never lists accounts or passwords.

| Setting | Meaning |
|---|---|
| `PORT` | Port to listen on (default 8787) |
| `DATABASE_URL` | PostgreSQL address, e.g. `postgres://user:password@host:5432/dbname`. When set, the server uses PostgreSQL (needs `npm install` for the `pg` driver) |
| `BB_DB` | SQLite database file when `DATABASE_URL` is not set (default `server/data/beautybusiness.db`) |
| `BB_SECRET` | Session signing key (default: generated once into `server/data/.secret`) |
| `BB_DEMO` | `1` = load sample data and demo accounts (default off) |
| `BB_DEMO_PASSWORD` | Password for demo accounts |
| `BB_ADMIN_EMAIL`, `BB_ADMIN_PASSWORD` | First platform administrator (password is generated and printed once if not set) |
| `BB_WEBHOOK_KEY` | Shared secret for provider delivery-receipt webhooks |
| `NODE_ENV=production` | Set on real servers. Development helpers (codes and reset links shown on screen) are off unless `BB_DEV=1` or `BB_DEMO=1`, and refuse to run on a public `BB_PUBLIC_URL` |
| `BB_ALERT_WEBHOOK`, `BB_ALERT_EMAIL` | Where operational alerts go (see GO-LIVE.md §7). `/healthz` is the uptime-check address |
| `BB_TRUST_PROXY=1` | Behind a reverse proxy: use the real visitor address (see GO-LIVE.md) |

**2. Demo mode: open `index.html` (or the published preview)**
The same app runs entirely in the browser with made-up sample data; the sign-in page offers a "Preview with sample data" role chooser. Nothing is stored and there is no server, so it is for looking around only. The app switches to the real system automatically when it is served by `server/server.js`.

## What is real and what is simulated

Real: sign-in (scrypt password hashing, signed sessions, lock-out, reset links), role and branch permissions enforced on the server, per-business data isolation, PostgreSQL (or SQLite) storage in relational tables with database-level rules, multi-user sync, gap-free invoice numbering, server-side re-checking of the books (balanced journals, immutable posted journals and invoices, no double-booking, no negative stock, PAYE matches the SARS tables), tamper-evident audit log, backups with restore and a full data export, admin console.

Card payments use **PayFast** (see below). **WhatsApp** (each business connects its own verified Meta number), **email** (Resend) and **SMS** (BulkSMS) have real adapters, untested against the live providers until accounts exist. Still simulated in demo mode: **the live bank feed** (statement CSV import is real and reads the common South African bank layouts). Each is an adapter in `server/integrations.js` that behaves like a provider (idempotent sends, retries with back-off, delivery receipts, declines, dead-lettering). To go live, replace the body of that adapter's `send()` (or `charge()`) with the provider's API call; the queue, retries, duplicate prevention and monitoring stay as they are. You need the provider accounts first (a verified WhatsApp Business account and approved templates, SMTP or an email API key, an SMS account, a payment-provider merchant account).

## Tax and payroll

`src/tax.js` holds the SARS **2026/27** tables (brackets, rebates, medical credits, UIF ceiling, SDL threshold) and is used by both the app and the server. **Update it every March** after the Budget. Payroll uses the monthly annualisation method. Accountant review is still advised before submitting EMP201; independent-contractor status should be confirmed against SARS's tests.

## Architecture

```
index.html              the whole front end (built from src/ by build.py)
src/                    front-end source: engine (ledger, bookings), views, API client, admin console
server/server.js        HTTP API + serves the app
server/auth.js          passwords, sessions, lock-out, reset
server/policy.js        who may read / write what
server/invariants.js    business rules re-checked on every save
server/store.js         per-business state, id sequences, backups
server/audit.js         hash-chained audit log
server/integrations.js  WhatsApp / email / SMS / card / bank adapters (simulated)
server/db.js            database connection (PostgreSQL or SQLite) and core tables
server/schema.js        relational tables for the business records, and their constraints
server/pgsync.js        PostgreSQL connection (same call style as SQLite)
tests/                  automated tests
tools/                  seed export, checklist generator
```

Each kind of record (clients, appointments, invoices, journals, …) has its own table, with invoice, journal and appointment lines in child tables, and the database enforces unique invoice numbers, no double-booked stylists, no orphaned records and (on PostgreSQL) balanced journals. Saves merge record by record between users and rewrite only the rows that changed. An older database (records stored as JSON documents) is converted automatically on first start, after a safety copy, and every record is checked on the way. To move an existing SQLite database to PostgreSQL: `node tools/migrate-to-postgres.js <file.db> <postgres url>` (see GO-LIVE.md §9).

Project documents (plan §9): **docs/SCOPE.md** (requirements and scope), **docs/DESIGN.md** (system structure, database design, technology decision), **docs/TEST-RESULTS.md** (`node tools/test-report.js`), **docs/HANDOVER.md** (deployment, training, support), **UAT.md**, **CHECKLIST.md**.

See **GO-LIVE.md** (hosting, PayFast, what is still simulated) and **USER-GUIDE.md** (day-to-day use).

## Online booking and PayFast

* Clients book at `https://your-address/book/<slug>` (the exact link is under Settings → Online booking). It uses the same availability engine as the calendar, so nobody can be double-booked.
* PayFast: set `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE` and `BB_PUBLIC_URL` (your public https address; PayFast must be able to reach `BB_PUBLIC_URL/api/payfast/itn`). Use `PAYFAST_SANDBOX=1` with sandbox credentials first; set `PAYFAST_SANDBOX=0` for live. Without credentials, production shows no online payment (deposits are collected by EFT/in person, reception gets a task); demo/dev uses an offline test page.
* Clients sign in at `/account/<slug>` with their mobile number and a one-time code (SMS is simulated until a provider is connected; in demo/dev the code is shown on screen). Try it with demo number `082 555 0200` (Lindiwe Zulu).
* The server uses South African time (`TZ=Africa/Johannesburg`) unless you set `TZ`.

## Tests

```
npm test               # 46 tests: SARS PAYE, API/security, public booking, PayFast, bank CSV (needs only Node)
npm run test:browser   # 22 engine + 14 end-to-end checks, demo flows, branch/staff setup, keyboard: accounting engine, packages, payroll, end-to-end with a real browser, demo flows
npm run test:a11y      # WCAG 2.1 AA scan of every screen, every role, light and dark
```
Browser tests need `npm install` (Playwright and axe-core, dev only) and `npx playwright install chromium`.

Rebuild the front end after editing `src/`: `npm run build` (needs Python 3), then `npm run seed` if the demo data changed.

## Operations

* **Backups** run nightly and on demand (Settings → Backups, or Platform → Backups). Each is fingerprinted; a safety copy is taken before every restore. Copy `server/data/` off the machine as well.
* **Export** all of a business's data: Settings → Backups → *Export all my data*, or `GET /api/export` (owner only).
* **Audit**: Settings → Audit log shows each action with the real signed-in identity and verifies the chain.
* **Health**: `GET /api/health`; the admin console shows uptime, sessions, locked accounts and the message queue.

## Known limits (see CHECKLIST.md for the full list)

* WhatsApp, email and SMS are simulated in demo mode only; on a live platform an unconnected channel fails visibly. The live bank feed is not built. PayFast needs your merchant details (one merchant account per server).
* The server holds one business's records in memory per request; very large histories or many businesses on one server need incremental loading (see docs/LOAD-AND-SECURITY.md).
* Automated accessibility scanning found no violations, but a manual screen-reader pass (NVDA/VoiceOver) and real-user testing are still needed.
