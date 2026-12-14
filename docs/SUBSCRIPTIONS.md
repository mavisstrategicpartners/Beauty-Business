# Subscriptions and platform administration

## Who can do what
- **Only the platform administrator** can create a business (Platform Administration → New business). There is no public sign-up, and a test proves it.
- A new business starts on a **free 14-day trial**, or is created **complimentary** (never billed, never suspended automatically; for your own test salons and friends).
- Owners choose and pay for a plan themselves under **Settings → Subscription**.

## The tiers (placeholders: you set the real prices and limits in `server/plans.js`)
| | Free trial (14 days) | Starter R590 | Growth R1 490 | Pro R2 490 |
|---|---|---|---|---|
| Bookings, calendar, online booking page, clients, services, staff, stock, checkout and card payments | yes | yes | yes | yes |
| Users | 3 | 3 | 10 | unlimited |
| Branches | 1 | 1 | 3 | unlimited |
| WhatsApp/SMS messages per month | 100 | 100 | 1 000 | 5 000 |
| Automatic reminders, thank-yous, birthday and rebook messages | yes | no | yes | yes |
| Marketing and client care | yes | no | yes | yes |
| Packages and memberships | yes | no | yes | yes |
| Payroll and commissions | yes | no | yes | yes |
| Reports and analytics | yes | no | yes | yes |
| Full accounting (manual journals, bank import, VAT) | no | no | no | yes |
| Audit log and full data export | no | no | no | yes |
| Support (a promise you must be able to keep) | email | email | email | priority |
The server enforces every line (a locked module answers "402 Upgrade"); the browser shows an upgrade screen instead of the module. Sales still post to the books automatically on every plan; only manual journals, bank import and statements need Pro. Whether prices include VAT is for you and your accountant to decide. Allowances and prices are placeholders; WhatsApp costs you money per message, so check the numbers against Meta's current South African rates.

## How billing works
1. The owner clicks a plan. The server creates a one-time checkout and sends the owner to PayFast with a **monthly recurring** subscription.
2. PayFast calls `/api/platform/itn` after each payment. The server checks the signature, PayFast's source address, the amount against the plan price, and asks PayFast to confirm. A repeated notification is counted once.
3. **Failed or missed payment:** the business stays active for **7 days** (grace), the owner is emailed, then it is **suspended** (everyone signed out, booking page offline). Trial ends: 3 days' grace.
4. **Cancelled** (owner cancels in PayFast): the plan runs to the end of the month already paid, then suspends.
5. You can **Reactivate** a suspended business (it gets 7 days to pay) or make it **complimentary**.
6. Changing plan = a new checkout; the old PayFast subscription is cancelled automatically (that API call is untested against live PayFast; if it fails you get an alert and cancel it in the PayFast dashboard).

## Settings you must create (your own PayFast merchant account, with recurring billing enabled)
| Variable | Value |
|---|---|
| PLATFORM_PAYFAST_MERCHANT_ID / _MERCHANT_KEY / _PASSPHRASE | from your PayFast account |
| PLATFORM_PAYFAST_SANDBOX | `1` while testing, `0` when live |
Do **not** set the older `PAYFAST_*` variables on a multi-business host: they would send every salon's client payments to your account. Each salon connects its own PayFast under Settings → Integrations.

## Not tested against the real thing
Everything above is tested with the built-in simulator and with signed test notifications. It has **not** been run against PayFast's sandbox or live system. Do a sandbox subscription end to end before charging anyone.

## WhatsApp: each salon's own number (as in the development plan)
The development plan has each salon provide its own authorised, verified WhatsApp access. Under Settings → Integrations → WhatsApp:
- **Own number (the standard):** the salon connects its own WhatsApp Business Platform number. It enters its Phone number ID, access token, App secret, template name and language, presses *Test connection*, then *Use my own number*. Its messages then leave from its own number with its own approved template (text: `Message from {{1}}: {{2}}  Reply STOP to stop.`), Meta bills the salon directly, and they do **not** use the plan allowance. If its connection later fails (for example the token expires), the connection is marked "needs attention", you see it in Platform administration → Businesses, and messages fail visibly; they never silently switch to another number. Replies reach the salon through its own webhook (`/api/webhooks/whatsapp/<booking-address>`, with the verify token shown in the app, signed with the salon's own app secret).
- **Shared platform number (optional, like Fresha):** only if YOU set the WHATSAPP_* values in Render. A salon that has not connected its own number then sends from yours and counts toward its plan allowance. If you do not set them, a salon that has not connected shows "WhatsApp is not connected yet".
- **Chat button (like Booksy):** on every client card, a WhatsApp button opens a ready-typed chat so staff can message by hand from their own phone or WhatsApp Web. Nothing is sent automatically.

## WhatsApp, email and SMS (platform sender)
All businesses send through ONE WhatsApp Business sender that you own. Messages read "Message from <salon name>: ...". Client replies (1 = confirm, 2 = change, NO = cancel) are routed to the business that messaged that number last.
1. Create a Meta business account, verify the business, add a WhatsApp Business phone number (Meta's WhatsApp Manager).
2. Create one **utility message template** named `bb_message`, language English, body: `Message from {{1}}: {{2}}  Reply STOP to stop.` Meta must approve it, and may refuse a template that is mostly variables. If they do, reword it with more fixed text.
3. Create a system user token and note the Phone number ID, the App secret, and choose a verify token.
4. Render settings: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (and optionally `WHATSAPP_TEMPLATE`, `WHATSAPP_LANG`).
5. In Meta, set the webhook callback to `https://YOUR-DOMAIN/api/webhooks/whatsapp` with your verify token and subscribe to `messages`.
Email (needed for password resets): create a Resend account, verify your sending domain, and set `EMAIL_API_KEY` and `EMAIL_FROM`. SMS is not connected to any provider yet.
In production a channel with no credentials FAILS visibly (the message is marked failed and an alert is raised) rather than pretending to send.
Not tested against the real Meta or Resend services from here; tested with simulated provider answers.
