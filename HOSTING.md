# Hosting BeautyBusiness (recommended setup)

**Setup:** one always-on Node web service (built from the Dockerfile) + one managed PostgreSQL database.
Render is the worked example; Railway, Fly.io or a small VPS follow the same steps.
Do NOT use Vercel: the server runs timed jobs (reminders every 15 min, backups) that need a process that stays running.

## What the client must do (accounts and secrets are theirs, never sent in chat)
1. Create a Render account (or chosen host) and add a payment method.
2. Create **PostgreSQL** (paid plan with point-in-time recovery; free databases are not backed up). Note its major version (e.g. 16 or 17) and copy the *Internal* connection URL.
3. Create a **Web Service** from the GitHub repo, runtime **Docker**, paid always-on plan (not free, free sleeps and misses reminders).
   - Build argument `PG_CLIENT` = the database's major version (pg_dump must be >= server version).
   - Health check path: `/healthz`
4. Environment variables:

| Name | Value |
|---|---|
| NODE_ENV | production |
| DATABASE_URL | the Postgres URL, add `?sslmode=require` if it is an external URL |
| BB_SECRET | 48+ random characters; keep a copy offline, losing it makes stored PayFast settings unreadable |
| BB_PUBLIC_URL | https://your-domain (no trailing slash) |
| BB_TRUST_PROXY | 1 |
| BB_ADMIN_EMAIL / BB_ADMIN_PASSWORD | first owner login (used on first start only; change password after) |
| BB_ALERT_EMAIL or BB_ALERT_WEBHOOK | where failure alerts go |
| BB_BACKUP_DIR | /app/server/data/backups (attach a persistent disk at /app/server/data) |
| BB_BACKUP_KEEP | 14 |

**Never set `BB_DEMO`** on the internet.

5. Custom domain: add it in the host's settings, create the CNAME it shows at your DNS provider, wait for the https certificate.

## First-run checks
- `https://domain/healthz` returns `{"ok":true}`
- Log in with the admin email/password, change the password
- Open `https://domain/book/<your-slug>` and make a test booking, then cancel it
- Next morning: a `bb-daily-*.pgdump` and `.sha256` exist in the backups folder; do a test restore with `node tools/restore-db.js` into a scratch database

## Ongoing
- Backups: the app's daily dump is a second layer; the database's own point-in-time recovery is the first.
- Updates: push to the repo; the host rebuilds. Take a manual backup first.
- Costs: web service + Postgres monthly fee, paid by the client (confirm current prices on the host's site).

## Honest status
Tested here: the production layout (production dependencies only, PostgreSQL, admin first run, health, front page, login, verified backup). **Not tested here:** the Docker image build itself (no Docker available in my environment) and any real host. Expect to run the build once and fix small issues on first deploy.
