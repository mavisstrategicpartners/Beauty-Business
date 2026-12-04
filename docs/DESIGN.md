# System structure and database design

## 1. System structure (plan §2)
```
BEAUTYBUSINESS DASHBOARD
 Business Owner / Platform Admin
  Main dashboard & navigation (role-based menu)
   Operational modules
    Bookings & Calendar | Clients & CRM | Services & Pricing
    Staff & Attendance  | Stock & Purchasing | Checkout & Payments
    Payroll & Commissions | Accounting | Marketing & Client Care
    Reports & Analytics | Settings & Integrations
 Shared foundation: Database | Authentication | Permissions | Notifications | Audit logs | Backups
```
| Foundation piece | Implemented in |
|---|---|
| Database | `server/db.js` (schema), `server/store.js` (per-business data, snapshots) |
| Authentication | `server/auth.js`: scrypt passwords, signed sessions (8 h), lock-out after 5 failures, one-time reset links, change-password revokes sessions |
| Permissions | `server/policy.js` (what each role may read and write), `server/invariants.js` (rules the server enforces on every save) |
| Notifications | `server/integrations.js`: outbox with de-duplication, retries with back-off, dead-letter, delivery receipts; `server/twoway.js`: client replies |
| Audit logs | `server/audit.js`: hash-chained, tamper-evident |
| Backups | `server/backup.js`, `tools/restore-db.js`, in-app restore points |
| Monitoring | `server/monitor.js`, `/healthz` |

How a request flows: browser (`src/*.js`, one page) → HTTPS → `server/server.js` → policy check → invariant check (balanced ledger, unique invoice numbers, no double-booking, no negative stock, PAYE against SARS tables) → one SQL transaction → audit entry. The same booking engine runs on the server for the public booking page, so online and staff bookings obey identical rules.

## 2. Data entities and relationships (plan Phase 3)
Business-level tables (relational, `server/db.js`):

| Table | Holds | Key links |
|---|---|---|
| `tenants` | each business: name, plan, status, booking address (`slug`) | parent of everything below |
| `users` | staff logins: role, branch, linked `staff_id`, password hash | `tenant_id` → tenants |
| `sessions`, `resets` | sign-in sessions, one-time reset tokens | `user_id` → users |
| `audit` | hash-chained log of every change | `tenant_id`, `user_id` |
| `outbox` | queued WhatsApp/SMS/email, status, retries | `tenant_id`; unique `idem` |
| `payments` | PayFast payments (deposits, till payment links) | `tenant_id`; `target` → booking/invoice |
| `backups` | restore points (compressed, checksummed) | `tenant_id` |
| `tenant_cfg` | per-business secrets (PayFast key, encrypted) | `tenant_id` |
| `client_otps` | client sign-in codes (hashed, expiring) | `tenant_id`, phone |
| `seq` | server-issued invoice, journal and booking numbers | `tenant_id` |
| `events`, `alerts` | monitoring | optional `tenant_id` |

Business records live in **their own relational tables**, one per record type, with typed columns (dates, amounts, statuses, who and which branch) for everything the business reasons about, and child tables for lines (`appt_lines`, `invoice_lines`, `invoice_pays`, `invoice_refunds`, `journal_lines`, `po_lines`). Descriptive extras (preferences, consent detail, skills, per-branch stock quantities) sit in a small `extra` column on the same row. The full definition is `server/schema.js`; every table has `tenant_id` first so one business can never see another's rows. Settings-style records (`settings`, `branchesCfg`, `perms`, `payruns`, `drafts`) stay as documents in the `state` table, which also carries each record type's revision number:

| Entity | Main fields | Relationships |
|---|---|---|
| `clients` | name, phone, email, birthday, allergy, consent, preferences | referenced by appts, invoices, complaints, waitlist, msgs |
| `appts` (bookings) | date, start, duration, branch, status, deposit | `clientId`, `staffId`, `lines[].svcId`, `invId` |
| `services` | name, category, duration, price, skill, resources, product usage | used by appts, invoice lines, stock usage |
| `staff` | skills, roster days, pay arrangement, commission rates | referenced by appts, invoices, attendance, leaves, payruns |
| `stock`, `suppliers`, `pos` | quantities, minimum, cost; supplier; purchase orders | `sup` → suppliers; `pos.lines` → stock |
| `invoices` | lines, totals, VAT, payments, balance, refunds | `clientId`, `apptId`, `staffId`, `jid` → journals |
| `journals` | balanced debit/credit lines per ledger account | referenced by invoices, expenses, payruns |
| `payruns` | per staff: gross, PAYE, UIF, net, payslip rows | `staffId`, `jid` |
| `expenses`, `payables`, `statements` | costs, supplier bills, bank lines for reconciliation | `jid`, `exid` |
| `leaves`, `attendance`, `approvals` | leave, clock-ins, manager approvals | `staffId` |
| `pkgs`, `members`, `pkgDefs`, `memDefs` | packages and memberships | `clientId` |
| `msgs`, `campaigns`, `autos`, `tasks`, `notes`, `complaints`, `waitlist` | client care | `clientId` |

Every business's data is addressed by `tenant_id`; no query can cross businesses (tested).

## 3. Integrity guarantees
* Money is in rands with VAT-inclusive prices; every sale, refund, deposit, expense and payroll run posts a **balanced** journal. Randomised tests check the books balance and that cash, receivables, deposits and tips reconcile.
* Invoice numbers are issued by the server and never reused; invoices cannot be edited or deleted after issue (refunds are separate entries).
* The audit chain and every ledger are re-verified nightly and on every backup.
* **The database enforces the rules too, not only the application:** invoice numbers are unique per business; a stylist cannot hold two live bookings at the same date and start time; an appointment or invoice cannot point at a client that does not exist; invoice, journal and appointment lines cannot exist without their parent; journal amounts cannot be negative. On PostgreSQL the database also **refuses to commit an unbalanced journal** (a deferred constraint trigger). Tests: `tests/relational.test.js`, `tests/postgres.test.js`.

## 4. Architecture decision to confirm with the client (plan §6)
| Layer | Plan's example | Used here | Consequence |
|---|---|---|---|
| Frontend | React/Next.js or existing | Plain JavaScript single page, no framework | No build toolchain to maintain; a React front end could be added later against the same API |
| Backend | Node / Python / Laravel | Node.js, no third-party packages | Small attack surface, nothing to patch except Node |
| Database | PostgreSQL / MySQL, "secure relational records" | **PostgreSQL** (set `DATABASE_URL`) with relational tables, constraints and transactions; SQLite with the same tables for the demo and very small installs | The same code and the same 86 server tests run on both. PostgreSQL is the recommended production database. The one third-party package is the `pg` driver (optional, only needed for PostgreSQL). Weak point that remains: the server still loads one business's records into memory per request (see docs/LOAD-AND-SECURITY.md), which is fine for a salon but is the limit to revisit before hosting very large businesses |
| Messaging | WhatsApp/email via approved providers | Adapters written, simulated until accounts exist | One function per channel in `server/integrations.js` |
| Hosting | cloud | Dockerfile, any Node 22 host | See GO-LIVE.md |

**For the client to confirm:** (1) PostgreSQL as the production database (the plan's example); (2) the plain-JavaScript front end instead of React/Next.js. The plan itself says the stack is "to be confirmed".
