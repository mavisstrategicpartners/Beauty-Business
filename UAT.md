# User acceptance test script

Run these with the salon team on the live system (or `node server/server.js` with demo data). Tick each line, note who tested, and have the owner sign at the bottom. Anything that fails goes on the issue list before sign-off.

**Tester / date / role used:** ________________________________

## 1. Sign-in and access
- [ ] Sign in with the right password. Sign in with a wrong one (message shown, no hint which part was wrong).
- [ ] Five wrong attempts lock the account; the owner can unlock it in Settings → Users.
- [ ] "Forgot password" sends a link; the link works once; the old password stops working.
- [ ] Reception can see only their own branch and cannot open Payroll, Accounting or Settings.
- [ ] A stylist sees only their own diary, clients and earnings.

## 2. Bookings
- [ ] Book a client with a stylist, then try to book the same stylist at an overlapping time: it is refused with the reason.
- [ ] "Next free slot" finds a valid time. A stylist on leave cannot be booked.
- [ ] Reschedule by dragging; cancel with a reason; mark a no-show. Deposit is kept for a late cancel, refunded otherwise.
- [ ] Add someone to the waiting list, then book them from it.

## 3. Clients
- [ ] Add a client with allergy, consent choices and notes; the allergy shows at booking and checkout.
- [ ] A client without marketing consent does not receive a campaign.

## 4. Checkout
- [ ] Take a split payment (cash + card). Print or send the receipt.
- [ ] Leave a balance on account, then receive it later.
- [ ] Give a discount above the limit: it needs a manager's approval.
- [ ] Refund part of a sale; check revenue, VAT and cash moved by exactly that amount.
- [ ] Sell a package; redeem a credit; check the unused value on Packages & Memberships.
- [ ] Start a membership; check the member discount applies to services but not to the package.

## 5. Stock
- [ ] Sell a service and check its consumables went down. Receive a purchase order. Transfer between branches. Record wastage.
- [ ] A low-stock alert appears for an item below its minimum.

## 6. Staff, commission and payroll
- [ ] Approve attendance and a leave request.
- [ ] Open the payroll run for the month; spot-check two payslips against your own PAYE calculation.
- [ ] Post the payroll; the ledger shows salaries, PAYE/UIF/SDL owing.

## 7. Accounting
- [ ] Trial balance debits equal credits. Balance sheet balances.
- [ ] Enter an expense with VAT; pay a supplier bill.
- [ ] Reconcile the bank statement (or import a CSV).

## 8. Messages
- [ ] A reminder, a birthday greeting and a thank-you message go out only to clients who agreed.
- [ ] Sending the same reminder twice does not duplicate it. A failed send shows in the monitor and can be retried.

## 9. Administration and safety
- [ ] Platform admin creates a business and its owner; suspends it (everyone signed out) and reactivates it.
- [ ] Settings → Audit log shows who did what, and "Chain verified".
- [ ] Take a backup, change something, restore the backup; the change is gone.
- [ ] Phone: open the app on a phone; the menu, calendar and checkout are usable.

## Sign-off
Issues open: ______   Accepted by (owner): ________________  Date: __________
