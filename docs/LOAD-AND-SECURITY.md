# Load test, security scan and screen-reader test

Honest summary of what was measured, what was found, and what still needs a person.

## 1. Load test (`node tools/load-test.js`; re-run 3 Dec 2026 on the PostgreSQL / relational build)
Setup: one Node 22 process, demo business with about 2,400 appointments, run in a cloud sandbox with 50 (or 20) concurrent connections for 8 seconds per test, once on SQLite (in memory) and once on a local PostgreSQL 16. A production host with a real disk and a networked database will behave differently, so treat these as order-of-magnitude figures, not a guarantee.

| Endpoint | Concurrent | SQLite | PostgreSQL | Notes |
|---|---|---|---|---|
| `/healthz` | 50 | ~22,000 req/s | ~5,200 req/s | median 1 to 8 ms |
| App shell `/` | 50 | ~600 req/s | ~600 req/s | median ~80 ms |
| Public booking config | 50 | median 15 ms | median 15 ms | rate limiter allows 120 a minute per visitor, the rest are refused 429 as designed |
| Public slots (availability) | 50 | median 14 ms | median 15 ms | rate limiter allows 180 a minute per visitor |
| `/api/state` (owner, whole business) | 20 | ~35 req/s, median 0.6 s | ~32 req/s, median 0.6 s | |
| Public booking (writes) | 20 | ~12 req/s, median 1.3 s | ~9 req/s, median 1.6 s | no failures; the rest refused 409 "slot taken" |

Correctness after the load: every booking that succeeded was stored once, the ledger check found no problems, SQLite `integrity_check` = ok.

What changed with the move to relational tables: reads stay fast because a read-only copy of the business is kept in memory and re-read only when something is saved. **Writes are slower than the old JSON-document storage** (about 12 bookings a second against about 38), because each booking still loads the whole business, checks it, and writes back only the changed rows. A salon takes a handful of bookings a minute, so this is far inside what is needed, but it is the number to watch.

What this means:
* A salon with 5 to 30 staff and a busy public booking page is comfortably inside these numbers.
* The limit that remains is that each saving request loads one business's records into memory (about 75 ms for 2,400 appointments, 1,900 invoices, 3,500 journal entries). Response time grows with history. The fix when it matters is to load only the record types a request needs.
* Not tested: many businesses on one server, long soak runs, a networked database with real latency, real PayFast and provider calls.

## 2. Automated security scan (`node tools/security-scan.js`)
Checks the 58 routes: every private route refuses no token and a forged token; hostile input (SQL, path traversal, script, template, 5,000 characters, malformed JSON) never produces a 5xx or leaks internals; security headers; no open CORS; huge bodies refused; repeated wrong passwords are throttled.

Findings on first run, both real, both fixed and covered by `tests/security.test.js`:
1. **Account enumeration:** the sign-in reply said "N attempts left" only for real accounts, and only real accounts could be locked. Unknown emails now count attempts and lock exactly like real ones, and the message is the same.
2. **Large anonymous requests:** anyone could send up to 8 MB before being refused. Requests without a sign-in are now limited to 256 KB.

Items the scanner first listed that are public by design (payment notification, forgot/reset password, login, provider webhooks) authenticate by signature, one-time token or shared key, and are on the scanner's allow-list.

The project has no third-party npm packages, so there are no dependency vulnerabilities to audit.

This is **not** an independent penetration test. Commission one from a third party before taking real card payments and client data.

## 3. Screen-reader test (needs a person)
Automated axe scans find about a third of accessibility problems. Someone has to listen to the pages with a screen reader. Follow `docs/SCREEN-READER-TEST.md` with NVDA (free) on Windows with Firefox or Chrome, and record each result.
