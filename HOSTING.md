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
| DATABASE_URL | the Postgres URL, use the Internal URL and add `?sslmode=no-verify` (Render uses its own certificate) |
| BB_SECRET | 48+ random characters; keep a copy offline, losing it makes stored PayFast settings unreadable |
| BB_PUBLIC_URL | https://your-domain (no trailing slash) |
| BB_TRUST_PROXY | 1 |
| BB_ADMIN_EMAIL / BB_ADMIN_PASSWORD | first owner login (used on first start only; change password after) |
| BB_ALERT_EMAIL or BB_ALERT_WEBHOOK | where failure alerts go |
| BB_BACKUP_DIR | /app/server/data/backups (attach a persistent disk at /app/server/data) |
| BB_BACKUP_KEEP | 14 |

**Never set `BB_DEMO`** on the internet.

5. Custom domain: add it in the host's settings, create the CNAME it shows at your DNS provider, wait for the https certificate.

## Using Supabase for the database (instead of Render's Postgres)
1. In Supabase create a project in a region near you (e.g. Europe). Set a strong database password and keep it offline.
2. Connect from Render with the **Session pooler** connection string (Connect → Session pooler, port 5432, works over IPv4). Do not use the transaction pooler. Use it as `DATABASE_URL`, with `?sslmode=no-verify` on the end.
3. Row-level security is switched on automatically for every table when the address contains `supabase.co/com` (or set `BB_PG_RLS=1`). That stops Supabase's public web API from exposing salon data. In Supabase also: Project Settings → Data API → turn the Data API **off** if you do not use it.
4. Backups: the app dumps only its own schema. If dumps fail through the pooler, set `BB_BACKUP_DATABASE_URL` to Supabase's **Direct connection** string. Also check which Supabase plan includes daily backups or point-in-time recovery; the free plan is not a safe place for paying customers.
5. `PG_CLIENT` (the pg_dump version) must be at least the Supabase Postgres major version.

## Subscriptions (many businesses paying you)
See `docs/SUBSCRIPTIONS.md` for tiers, billing, and the `PLATFORM_PAYFAST_*` settings. Only the platform administrator can create businesses.

## Messaging
WhatsApp and email settings are in `docs/SUBSCRIPTIONS.md` (last section). Email must work before launch: password resets depend on it.

## Security before real customers
- Strong, unique `BB_ADMIN_PASSWORD`; change it on first login. Keep `BB_SECRET` safe.
- **Two-factor for the platform administrator is on by default in production.** The first time you sign in as administrator the app shows a QR code: scan it with an authenticator app (Google/Microsoft Authenticator, Authy, 1Password), type the 6-digit code, then **save the 10 recovery codes** (shown once; each works once). Do this right after the first deploy, because whoever signs in first with the password sets up the second step. Wrong codes lock the account for 15 minutes after 5 tries; a code can't be used twice.
- **Lost phone and no recovery codes:** in Render's Environment tab add `BB_2FA_RESET` = the administrator's email, redeploy, sign in (you will set up two-factor again), then **delete `BB_2FA_RESET`**. Only someone with access to your Render account can do this.
- **Lost phone, but you still have your email:** on the code screen choose "Lost your phone and codes? Email me a reset link". The link (valid 30 minutes, works once) plus your password removes two-factor so you can set it up again. It needs email set up (EMAIL_API_KEY, EMAIL_FROM) and BB_PUBLIC_URL.
- Salon owners and staff can turn two-factor on for themselves (top bar → Security). An owner can reset a staff member's two-factor from Settings → Users; the platform admin can reset any owner's.
- `BB_ADMIN_2FA=0` switches the requirement off. Do not use it on a live platform.
- A business that stops paying is *lapsed*: staff and its booking page are off, but the owner can still sign in to a payment screen. Owners can cancel from Settings → Subscription; access runs to the end of the paid month. (A suspension by you in Platform Administration blocks everyone, owner included.)
- `BB_DEMO` and `BB_DEV` never set. Only https. `BB_TRUST_PROXY=1` behind Render.
- Run `npm run scan` after every change. An **independent penetration test** is still needed; no automated scan replaces it.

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


## Company details, invoices, legal pages and SMS

Set these in Render's Environment tab (they are printed on invoices and the legal pages):

| Variable | Meaning |
|---|---|
| PLATFORM_COMPANY_NAME, PLATFORM_COMPANY_REG, PLATFORM_COMPANY_ADDRESS, PLATFORM_COMPANY_EMAIL | Your company as it should appear |
| PLATFORM_VAT_NUMBER | Set ONLY if you are VAT registered. Then every subscription payment gets a **tax invoice**: prices are treated as VAT-inclusive and the VAT part is shown. Without it, owners get a **receipt** with no VAT. |
| PLATFORM_VAT_RATE | Default 15 |
| PLATFORM_INFO_OFFICER | Name of your POPIA information officer (optional) |
| PLATFORM_LEGAL_UPDATED | Date shown as "Last updated" on the legal pages (YYYY-MM-DD) |
| PLATFORM_LEGAL_REVIEWED | Set to 1 **after a South African lawyer has approved the wording**. Until then each legal page shows a "Draft" notice. |
| SMS_TOKEN_ID, SMS_TOKEN_SECRET, SMS_SENDER | Your BulkSMS API token (bulksms.com), and an optional sender name (max 11 characters). Without them SMS is "not connected" and messages fail visibly. |

Pages: `/legal/terms`, `/legal/privacy`, `/legal/refunds`. They are linked from the sign-in screen, the website footer, the booking page and the client account page. Owners see their receipts/invoices under Settings → Subscription and can enter their business name, address and VAT number there. The platform admin can list all invoices at `/api/admin/invoices` (JSON) for the accountant.
