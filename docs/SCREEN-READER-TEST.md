# Screen-reader test script (about 45 minutes)

Tester: ______  Date: ______  Tool: NVDA / JAWS / VoiceOver (circle)  Browser: ______

Set up: start the demo (`$env:BB_DEMO="1"; node server/server.js`), open http://localhost:8787. Turn the monitor off or look away; use the keyboard and speech only. Demo password for all accounts: `Salon#2026`.

Mark each step Pass / Fail and write what was spoken when it fails.

## A. Staff app (sign in as naomi@ubuhle.example)
1. Page title is announced; "Skip to content" is the first Tab stop and works.
2. The sign-in form: each field announces its label; a wrong password error is announced without moving focus away.
3. Menu: every item announces its name and which one is current.
4. Dashboard: headings can be jumped through (H key); each number tile announces its label and value together.
5. Calendar: open a booking with Enter; the dialog announces its title and traps focus; Escape closes it and focus returns to where it was.
6. Make a booking: all fields labelled; the time cannot be missed; the confirmation is announced.
7. Take a payment at the till: totals, VAT, tip and discount announce; the receipt is readable.
8. Reports: tables announce column headers; a figure opens its breakdown (drill-down) and the total is announced.
9. Toast messages (saved, error) are announced without needing to look.

## B. Public booking page (/book/ubuhle)
10. Choose service, stylist, date, time with the keyboard only; unavailable times are announced as unavailable.
11. Name, phone, consent checkbox: labels and errors are announced.
12. Confirmation page announces the booking reference and next steps.

## C. Client account (/account/ubuhle)
13. Sign in with the mobile number and code; bookings list reads cleanly; cancel asks for confirmation and announces the result.

## Result
Blocking problems (cannot complete a task): ______
Annoying problems: ______
Sign-off: ______
