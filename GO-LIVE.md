# Going live

## 1. Host it
Needs Node 22+ and a public **HTTPS** address (PayFast must be able to call your site). Use the Dockerfile or `node server/server.js`. **Never set `BB_DEMO` on an internet-facing server**: it switches on demo logins and offline payments.

| Variable | Purpose |
|---|---|
| `BB_PUBLIC_URL` | Public address, e.g. `https://app.yoursalon.co.za` (pay links, booking links, PayFast callbacks) |
| `BB_SECRET` | Long random string. Signs sessions and encrypts the saved PayFast key/passphrase. **Back it up. Changing it loses the saved PayFast key.** |
| `BB_ADMIN_EMAIL`, `BB_ADMIN_PASSWORD` | Creates the first platform administrator on an empty database |
| `PORT` | Port |
| `DATABASE_URL` | PostgreSQL address (recommended for production). If unset, SQLite is used |
| `BB_DB` | SQLite database file when `DATABASE_URL` is not set (keep it on a persistent disk) |
| `BB_BACKUP_DIR`, `BB_BACKUP_KEEP` | Where the daily database file backups go (default: `backups` next to the database) and how many to keep (default 14). **Copy this folder off the server regularly** (another disk, cloud storage): a backup on the same disk does not survive the disk |
| `NODE_ENV=production` | Set it on a real server (the Dockerfile does). Development helpers are off by default anyway; they only turn on with `BB_DEV=1` or `BB_DEMO=1`, and the server refuses to start in those modes when `BB_PUBLIC_URL` is a public address |
| `BB_TRUST_PROXY=1` | Set when the site sits behind a reverse proxy or host such as Nginx, Caddy, Render or Fly. Without it every visitor looks like the proxy, so one person's failed sign-ins and bookings count against everyone, and PayFast's source-address check cannot work. Only set it when a proxy really is in front: it makes the server believe the last `X-Forwarded-For` entry |
| `BB_WEBHOOK_KEY` | Secret for delivery receipts from message providers. Random if not set (receipts are then ignored) |
| `BB_ALERT_WEBHOOK` | URL that receives alerts as JSON `{text,level,key,kind}`. Works with Slack, Microsoft Teams and Discord incoming webhooks. Strongly recommended |
| `BB_ALERT_EMAIL` | Operator email for alerts (sent through the email connection once it is live) |
| `BB_DB_WARN_MB` | Raise a warning when the database passes this size (default 2048) |
| `BB_BOOK_LIMIT` | Online bookings allowed per visitor address per hour (default 8) |
| `TZ` | Defaults to `Africa/Johannesburg` |
| `PAYFAST_MERCHANT_ID/KEY/PASSPHRASE/SANDBOX` | Optional single-business fallback. Normally enter these in Settings → Integrations |

## 2. Connect PayFast
1. Create a PayFast account (start at sandbox.payfast.co.za).
2. PayFast → Settings → Security: set a **passphrase** and switch **ITN** on, notify address `<BB_PUBLIC_URL>/api/payfast/itn`.
3. In the app (as owner): Settings → Integrations → Card payments: merchant ID, key, same passphrase, mode **Test**. Save.
4. Pay a card sale at checkout and a deposit through `/book/<your-address>`. Confirm both show as paid.
5. When PayFast approves the live account, enter the live details and change mode to **Live**.

## 3. Still simulated until you connect accounts
WhatsApp (Meta-approved number and templates), SMS (including the client sign-in code) and email. Messages are queued, retried and logged, not delivered. Each is one function in `server/integrations.js`. Until SMS is connected, clients cannot receive their sign-in code on `/account/<address>`.

### Provider webhooks (once a messaging provider is connected)
Set `BB_WEBHOOK_KEY` to a long random value and give your provider this key in the `x-webhook-key` header:
* Delivery receipts: `POST <BB_PUBLIC_URL>/api/webhooks/receipt` with `{providerId, status}`.
* Client replies: `POST <BB_PUBLIC_URL>/api/webhooks/inbound` with `{slug, from, text}`. A client who replies **1** confirms, **2** asks to reschedule (staff see a flag on the calendar), **NO** cancels (if a deposit was paid, staff are told and nothing is refunded automatically).

## 4. Before opening to staff
Change every password, create real users, set VAT number, bank details, deposits and cancellation rules, branches, services and prices. Test a backup and restore (Settings → Backups). Choose your public booking address (Settings → Online booking).

## 5. Backups and restoring
* The server keeps two kinds of backup automatically: a nightly in-app restore point per business (Settings → Backups, newest 30 kept) and a nightly **whole-database file** in `BB_BACKUP_DIR`, which is verified straight after it is written (file checksum, SQLite integrity, every ledger balanced, every audit trail intact). A failed check is logged as `BACKUP VERIFY FAILED`.
* An in-app restore refuses a restore point whose books do not balance, and takes a safety copy first.
* To restore the whole database from a file (stop the server first):
  `node tools/restore-db.js path/to/bb-daily-....db`
  It checks the file, refuses a damaged one, and keeps your current database as `*.before-restore-<time>`.
* Do a restore test on a spare copy before you need it, and keep at least one copy of `BB_SECRET` and the backups somewhere other than the server.

## 6. Security notes
* Use https only. Responses carry HSTS, a strict content-security policy (the one inline script on each page is allowed by hash), frame blocking, `nosniff` and a no-camera/microphone/location policy.
* Emailed reset links are always built from `BB_PUBLIC_URL`, never from the address a visitor typed. Set it, or self-service password reset will not send.
* Until email is connected, an owner can reset a staff member's password from Settings → Users: the screen shows a one-time link (30 minutes) to hand over in person. Password resets for the **owner** or the platform administrator then need the platform administrator, or a new `BB_ADMIN_PASSWORD` on an empty database; plan for that before launch.
* Sessions last 8 hours, are revoked on password change and on suspension, and sign-in locks after 5 wrong passwords for 15 minutes.
* Do not expose the database file, `BB_BACKUP_DIR` or `.secret` through any web server in front of this one.

## 7. Monitoring and alerts
* **Uptime:** point an external monitor (UptimeRobot, Better Stack, your host's health check) at `https://your-site/healthz`. It answers `{ok:true}` when the database responds and returns 503 when it does not.
* **Alerts** are checked every 5 minutes and sent once when a problem starts, again every 6 hours while it lasts, and once when it clears. They cover: no backup or a backup older than 36 hours, a backup that failed to verify, the nightly integrity check finding a problem (an unbalanced ledger or a broken audit trail), bursts of server errors, rejected PayFast notifications, many accounts locked at once (password guessing), messages that could not be delivered or are stuck, failed card payments, card payments pending over 2 hours (the PayFast notify address is probably wrong), and a database over `BB_DB_WARN_MB`.
* **Where to see them:** owners and managers: Settings → Integrations → Alerts and system checks (their own business only). Platform administrator: Overview (everything, with a Check now button, which also runs the integrity check) or `GET /api/monitor`.
* **Logs:** warnings and errors are written to the server output as one JSON line each. Keep them (your host's log service) and search for `"level":"critical"`.
* Test the alert path once: set `BB_ALERT_WEBHOOK`, restart, and use Check now. Nothing is sent when everything is healthy, so you can also temporarily set `BB_BACKUP_DIR` to an empty folder on a server older than 2 hours to see the no-backup alert.

## 8. Automatic client messages
The server sends reminders and client-care messages by itself, every 15 minutes, whether or not anyone is signed in: 24-hour reminder, optional 2-hour nudge, post-visit thank-you, review request, birthday (from 09:00, marketing consent needed), anniversary, rebooking nudge and no-show follow-up. Each message goes out at most once per booking (or once a year for birthdays), only to clients who gave consent, and is handed to the outbox, which retries and reports failures. Owners switch each one on or off, and edit the wording, under Clients → Messages → Automations. Until WhatsApp/SMS/email providers are connected the outbox delivers to the simulated adapters. The "Run today's messages" button still exists for an immediate run and cannot cause duplicates.

## 9. PostgreSQL (recommended for production)
1. Create an empty database and a login for the app on your PostgreSQL 14+ server (a managed one from your host is fine). The login needs to create tables in its own database.
2. `npm install` (adds the `pg` driver), then start with `DATABASE_URL` set. Add `?sslmode=require` to the address if your host requires TLS. The tables are created on first start.
3. **Moving existing data from SQLite:** stop the server, then `node tools/migrate-to-postgres.js server/data/beautybusiness.db "postgres://user:pass@host:5432/dbname"`. It copies everything into the empty database and proves the copy: every record reads back identical, every ledger balances, every audit chain is intact, and row counts match. The SQLite file is never changed; keep it as your fallback. Then start the server with `DATABASE_URL` set.
4. An older SQLite file (before relational tables) is converted automatically on first start, after a safety copy `…db.before-relational-<time>.bak`. If two bookings for the same stylist at the same time exist in old data, the conversion stops with a clear message and the old data is left as it was; fix the clash and start again.
5. **Backups:** the daily backup uses `pg_dump`, so the PostgreSQL client tools (`pg_dump`, `pg_restore`) must be installed on the server that runs the app. Each backup is checksummed and checked by restoring it into a scratch database (if the login may create databases; otherwise only its readability and checksum are checked, and the report says so). Also switch on your database host's own point-in-time backups. Restore: `$env:DATABASE_URL="..."; node tools/restore-db.js path\to\backup.pgdump` (it verifies first, keeps a copy of the current database, and refuses a bad backup).
6. Testing against PostgreSQL: use a scratch database, never the live one: `$env:BB_TEST_PG="postgres://..."; npm run test:postgres`.
7. The login secret in `server/data/.secret` (or `BB_SECRET`) is still needed to read the stored PayFast settings; back it up separately from the database.
