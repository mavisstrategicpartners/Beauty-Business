'use strict';
/* Terms of service, privacy policy (POPIA) and refund/cancellation terms, served at /legal/terms, /legal/privacy and /legal/refunds.
   The wording is a starting template. It must be read and approved by a South African lawyer before launch; until PLATFORM_LEGAL_REVIEWED=1 each page says so at the top.
   Company details come from the environment: PLATFORM_COMPANY_NAME, PLATFORM_COMPANY_REG, PLATFORM_COMPANY_ADDRESS, PLATFORM_COMPANY_EMAIL, PLATFORM_INFO_OFFICER (name, optional), PLATFORM_LEGAL_UPDATED (YYYY-MM-DD). */
const esc=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const co=()=>({name:process.env.PLATFORM_COMPANY_NAME||'[Company name]',reg:process.env.PLATFORM_COMPANY_REG||'[Registration number]',addr:process.env.PLATFORM_COMPANY_ADDRESS||'[Physical address]',
  email:process.env.PLATFORM_COMPANY_EMAIL||'[Contact email]',officer:process.env.PLATFORM_INFO_OFFICER||'',updated:process.env.PLATFORM_LEGAL_UPDATED||'[date]',reviewed:process.env.PLATFORM_LEGAL_REVIEWED==='1'});

const PAGES={
terms:{title:'Terms of service',body:(c)=>`
<p>These terms are an agreement between <b>${esc(c.name)}</b> (registration number ${esc(c.reg)}, "<b>we</b>", "<b>us</b>") and the business that signs up for BeautyBusiness ("<b>you</b>"). By using the service you accept them.</p>
<h2>1. The service</h2><p>BeautyBusiness is online software for running a salon: bookings, clients, point of sale, stock, staff, payroll, reports and client messaging. We add your business to the platform ourselves; there is no public sign-up.</p>
<h2>2. Your account</h2><p>The owner is responsible for everything done under the business's accounts, for keeping passwords and two-factor codes safe, and for adding only people who should have access. Tell us straight away if you think an account has been misused. You must be at least 18 and authorised to bind the business.</p>
<h2>3. Plans, trial and payment</h2>
<ul><li>A new business gets a free trial of 14 days. After the trial you choose a paid plan. If you do nothing, the business is stopped after a short grace period of 3 days. Your data is kept, and the owner can still sign in to pay.</li>
<li>Paid plans are billed monthly in advance, in rand, by card through PayFast. The price, limits and features of each plan are shown in the app under Settings → Subscription.</li>
<li>If a payment fails we allow 7 days to put it right, then the business is stopped until it is paid.</li>
<li>We may change prices or plan contents. We will give you at least 30 days' written notice, and a change applies from your next billing month.</li>
<li>Plan limits (users, branches, monthly WhatsApp and SMS messages) are enforced by the system. Message allowances reset each month.</li></ul>
<h2>4. Cancelling</h2><p>You can cancel at any time under Settings → Subscription. See the <a href="/legal/refunds">cancellation and refund terms</a>.</p>
<h2>5. Your data</h2><p>The records you and your clients put into BeautyBusiness belong to you. You give us permission to store and process them to run the service for you. How personal information is handled is explained in our <a href="/legal/privacy">privacy policy</a>. You may export your records while your account is active. We keep nightly backups to restore the service if something goes wrong.</p>
<h2>6. Messages to your clients</h2><p>You are responsible for having your clients' permission to message them, for what the messages say, and for honouring requests to stop. WhatsApp and SMS are sent through third-party providers whose own rules also apply. We may refuse or stop messages that look like spam or abuse.</p>
<h2>7. Client payments</h2><p>Deposits and card payments from your clients go straight to your own PayFast account. We do not hold your clients' money. Your agreement with PayFast is separate from this one, and you are responsible for it.</p>
<h2>8. Acceptable use</h2><p>Do not break the law, attack or probe the service, try to see another business's data, overload the system, or resell access without our written permission. We may suspend a business that does.</p>
<h2>9. Availability and support</h2><p>We work to keep the service available but we do not promise it will never be interrupted or error-free. Planned maintenance will be announced where possible. Support is by email at ${esc(c.email)}.</p>
<h2>10. Responsibility</h2><p>You are responsible for checking that VAT, payroll and other figures produced by the system are right for your business; they are tools to help you and not professional advice. To the extent the law allows, our total liability to you for any claim is limited to the amount you paid us in the 3 months before the claim, and we are not liable for indirect or consequential loss such as lost profit. Nothing here limits a right you have under the Consumer Protection Act or other law that cannot be limited.</p>
<h2>11. Ending the agreement</h2><p>You may stop at any time by cancelling. We may end or suspend the service for serious breach, non-payment as described above, or if we discontinue the service, in which case we will give reasonable notice and help you export your records.</p>
<h2>12. General</h2><p>South African law applies. If part of these terms is found unenforceable, the rest continues. We may update these terms; the date below shows the latest version, and continued use after a change means you accept it.</p>
<h2>Contact</h2><p>${esc(c.name)}, ${esc(c.addr)}. ${esc(c.email)}.</p>`},
privacy:{title:'Privacy policy',body:(c)=>`
<p>This policy explains how personal information is handled in BeautyBusiness, in line with South Africa's Protection of Personal Information Act (POPIA).</p>
<h2>Who is responsible for what</h2>
<ul><li><b>Salon owners and staff:</b> ${esc(c.name)} is the responsible party for the information we hold about the people who use BeautyBusiness (name, work email, role, sign-in history, billing details).</li>
<li><b>A salon's clients:</b> each salon is the responsible party for its own clients' information (names, contact details, appointments, purchases, notes). We are the salon's operator: we store and process it only on the salon's behalf and instructions. If you are a salon's client and want to see, correct or delete your information, ask the salon first.</li></ul>
<h2>What we collect</h2><ul><li>Account details: name, email, role, a securely hashed password, and optional two-factor settings.</li><li>Sign-in records: time, IP address and browser type, for security.</li>
<li>Billing details: business name, address, VAT number and payment history. Card details are entered with PayFast and never reach us.</li><li>Data the salon records about its clients and business.</li><li>Records of messages sent (WhatsApp, SMS, email) so we can show delivery and apply allowances.</li></ul>
<h2>Why we use it</h2><p>To provide and secure the service, take payment, send notices (such as receipts and password resets), prevent abuse, and meet legal duties. We do not sell personal information and do not use it for advertising.</p>
<h2>Who it is shared with</h2><p>Only service providers needed to run the platform, bound to protect it: hosting and database (Render, Supabase), payments (PayFast), messaging (Meta/WhatsApp, an SMS provider) and email delivery. Some of these process data outside South Africa; we use providers with appropriate safeguards. We may disclose information where the law requires.</p>
<h2>Security</h2><p>Data is separated per business, passwords are hashed, the platform administrator account requires two-factor sign-in, connections are encrypted, and the database is backed up. No system is perfectly secure; if we learn of a breach that affects personal information we will tell the affected salons and the Information Regulator as the law requires.</p>
<h2>How long we keep it</h2><p>While an account is active, and afterwards so a business can come back. A business can ask us to delete its records permanently. We keep invoices and payment records as long as tax law requires.</p>
<h2>Your rights</h2><p>You may ask to see, correct or delete your personal information, object to its use, or complain. Write to ${esc(c.email)}${c.officer?` (information officer: ${esc(c.officer)})`:''}. You may also complain to the Information Regulator (inforegulator.org.za).</p>
<h2>Cookies and storage</h2><p>The app keeps a sign-in session and small display preferences in your browser. We do not use advertising or tracking cookies.</p>
<h2>Contact</h2><p>${esc(c.name)}, ${esc(c.addr)}. ${esc(c.email)}.</p>`},
refunds:{title:'Cancellation and refund terms',body:(c)=>`
<h2>Free trial</h2><p>The first 14 days are free. You are not charged unless you choose a paid plan.</p>
<h2>Cancelling</h2><p>The owner can cancel at any time under Settings → Subscription. Cancelling stops the monthly PayFast charge. Your plan stays active until the end of the month you have already paid for, and then the business is closed. Your records are kept so you can subscribe again later.</p>
<h2>Refunds</h2><ul><li>We do not refund the month that has already been paid for, and do not refund part of a month, except where the law requires it.</li>
<li>If we charge you by mistake, or charge you twice, we refund the extra amount in full.</li><li>If the service is unavailable for a long period because of a fault on our side, write to us and we will consider a fair credit or refund.</li></ul>
<h2>Changing plan</h2><p>You can move to a higher plan at any time. A new plan starts with a new monthly charge from the day you choose it.</p>
<h2>Non-payment</h2><p>If a payment fails you have 7 days to fix it before the business is stopped. Once the payment is made the business opens again straight away.</p>
<h2>How to ask</h2><p>Email ${esc(c.email)} with your business name and the date of the charge.</p>`}
};
const NAV='<p class="nav"><a href="/legal/terms">Terms</a> · <a href="/legal/privacy">Privacy</a> · <a href="/legal/refunds">Refunds</a> · <a href="/">Back to BeautyBusiness</a></p>';
function page(key){
  const p=PAGES[key];if(!p)return null;const c=co();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.title)} · BeautyBusiness</title>
<style>body{font:16px/1.65 system-ui,Arial,sans-serif;color:#221f21;background:#faf8f7;margin:0}main{max-width:760px;margin:0 auto;padding:28px 20px 60px}h1{font-size:1.9em;margin:.2em 0}h2{font-size:1.15em;margin:1.6em 0 .3em}a{color:#a02a58}.nav{font-size:.9em}
.draft{background:#fff4d6;border:1px solid #e6c766;padding:10px 14px;border-radius:8px;font-size:.92em}.muted{color:#6b6468;font-size:.9em}</style></head><body><main>${NAV}
${c.reviewed?'':'<p class="draft"><b>Draft.</b> This wording is a template and has not yet been reviewed by a lawyer.</p>'}
<h1>${esc(p.title)}</h1><p class="muted">Last updated: ${esc(c.updated)}</p>${p.body(c)}${NAV}</main></body></html>`;
}
module.exports={page,KEYS:Object.keys(PAGES)};
