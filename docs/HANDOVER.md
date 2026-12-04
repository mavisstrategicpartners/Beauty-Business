# Handover: deployment, training, support (plan Phase 10)

## Deploy
1. Follow **GO-LIVE.md** (hosting, https, environment settings, PayFast, backups, alerts).
2. Run `npm test` on the server copy; all tests must pass.
3. On an empty database the server creates the **platform administrator** (`BB_ADMIN_EMAIL`, with `BB_ADMIN_PASSWORD` or a one-time password printed in the server log); you must change it at first sign-in.
4. As platform administrator choose **New business** to create the salon and its owner. The owner then completes Settings → Business, Branches, Staff, Services, VAT and bank details. Never run demo mode on a real server.

## Train (suggested sessions)
| Who | Session | Guide |
|---|---|---|
| Reception | Bookings, check-in, deposits, checkout, refunds with approval | USER-GUIDE.md: Bookings, Checkout |
| Stylists | Own calendar, clock-in/out, leave | USER-GUIDE.md: Bookings |
| Manager / Owner | Approvals, staff schedules, reports, goals, settings, alerts | USER-GUIDE.md |
| Finance | Expenses, reconciliation, payroll run, VAT, month-end | USER-GUIDE.md: Accounting |
| Stock controller | Counts, purchase orders, transfers, wastage | USER-GUIDE.md |
Run the UAT script (UAT.md) as the practical exercise.

## Support and maintenance process
* **Daily (automatic):** backups (verified), integrity check, alerts to the operator.
* **Weekly (operator, 10 minutes):** open Settings → Integrations → Alerts and system checks; confirm the newest backup file exists and copy the backup folder off the server.
* **Monthly:** apply Node security updates, rotate the platform admin password, review user accounts and the audit log, test a restore on a spare copy (`node tools/restore-db.js`).
* **Incidents:** an alert arrives by webhook/email. Check `/healthz`, the server log (JSON lines, search `"level":"critical"`), then Platform → Overview → Check now. Restore from the latest verified backup only if the books or audit trail fail the check.
* **Changes:** every release must pass `npm test` and `npm run test:browser` before deployment. Keep the previous version's folder and database backup for rollback.
* **Responsibilities** to agree in writing: who hosts, who receives alerts, who pays for providers, who applies updates, response times.
