# Subscriptions and platform administration

## Who can do what
- **Only the platform administrator** can create a business (Platform Administration → New business). There is no public sign-up, and a test proves it.
- A new business starts on a **free 14-day trial**, or is created **complimentary** (never billed, never suspended automatically; for your own test salons and friends).
- Owners choose and pay for a plan themselves under **Settings → Subscription**.

## The tiers (placeholders: you set the real prices and limits in `server/plans.js`)
| Plan | Per month | Users | Branches | Automatic client messages | Card payments |
|---|---|---|---|---|---|
| Free trial (14 days) | R0 | 3 | 1 | yes | yes |
| Starter | R590 | 3 | 1 | no | yes |
| Growth | R1 490 | 10 | 3 | yes | yes |
| Pro | R2 490 | unlimited | unlimited | yes | yes |
Whether prices include VAT is for you and your accountant to decide. The server enforces users, branches, automations and card payments. "Reports" are not separately restricted yet.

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
