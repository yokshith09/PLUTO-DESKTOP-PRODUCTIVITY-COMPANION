# Taking payments with Razorpay, without leaking anything

Written 2027-01-02, from Razorpay's own pages, read that day. Nothing here is set up yet, and Pluto has nothing to sell yet.

## Two things to settle before any setup

1. **Razorpay may refuse Pluto.** The list of business it doesn't accept, in its Indian terms, has the line "If You deal in intangible goods/ services (eg. software download/health/beauty products)..." [R1]. The sentence goes on to things a bank finds harmful, so it can be read two ways, and many software companies do use Razorpay. Get the answer in writing first. If they refuse after people have paid, the money can be held.
2. **An individual can't take foreign cards directly.** Razorpay's page on international payments says an individual "must integrate PayPal"; direct foreign cards are for a registered business with a valid website [R2]. Pluto's prices are in dollars, so most early buyers may be abroad.

Razorpay moves the money. You are the seller, so GST and other countries' taxes stay with you (ask an accountant). A *merchant of record* sells in your name and handles those taxes; that is why `PAID_USE_CASE.md` asks for one. If Razorpay says no, or buyers are mostly abroad, use one of those instead.

**Send this to Razorpay support from the account you sign up with:**

> I make a desktop app for Windows and Mac. I want to sell a licence for it: one payment, delivered by email as a licence key. (1) Do you accept this business? Your terms list "software download" among intangible goods. (2) May I sell before the feature is finished, with a promised date and a full refund if I miss it? (3) I am signing up as [an individual / a sole proprietorship / a company]. Can buyers outside India pay by card, and what do you need from me for that?

## Stage 1: a payment page, no keys at all

This is all the payment test needs. The buyer pays on Razorpay's own page. Pluto, the website and the repository hold **no secret**, so there is nothing to leak.

1. Sign up with a strong password that you use nowhere else. Switch on two-step sign-in, for Razorpay and for the mailbox it uses: whoever has the mailbox can reset the rest.
2. Give the details they ask for. An individual: PAN, proof of address, bank account. A sole proprietorship: also two papers such as the Udyam (MSME) certificate, GST certificate or Shop and Establishment certificate [R3].
3. Wait for the written answers to the questions above.
4. Dashboard, **Payment Pages**: make one page per offer [R4]. Ask the buyer for an email address and nothing else. Razorpay says payment links and invoices work without website details [R5]; check that the same is true for pages.
5. Put the links into `PAY` and the promised date into `READY_BY` in `scripts/site-pages.py` (steps in `PAID_USE_CASE.md`).
6. Pay once with your own card, see the money arrive, refund it.

A payment link is public and may be in the repository. A key may not.

## Stage 2: licence keys by themselves (later, when there is a paid feature)

Needs Razorpay to approve the website, with these pages: about, contact, pricing, terms, privacy, refunds [R5]. Pluto's site has pricing, privacy and help with contact; terms and refunds don't exist yet and need a decision from the owner.

| Value | Secret? | Where it lives |
|---|---|---|
| Key ID (`rzp_live_...`) | No, Razorpay calls it public [R6] | Anywhere |
| **Key secret** | **Yes** | Only as a Cloudflare Worker secret. Shown once [R6] |
| **Webhook secret** | **Yes**, and a different value from the key secret | Only as a Cloudflare Worker secret |
| **Licence signing key, private half** | **Yes** | Only as a Cloudflare Worker secret, with your offline copy |
| Licence signing key, public half | No | In the app, to check licences without internet |

How it will work: Razorpay tells our server "paid" (a webhook), the server checks that it is really Razorpay, makes a signed licence, and emails it. The app checks the licence by itself. **No account and no sign-in are needed to buy.**

Rules for the code:

- Check `X-Razorpay-Signature` first: HMAC-SHA256 of the **raw** body with the webhook secret, compared in constant time. Not parsed before that [R7].
- The same event can arrive twice and out of order. Remember `x-razorpay-event-id`; one payment makes one licence [R7] [R8].
- Answer within 5 seconds. After 24 hours of failures Razorpay switches the webhook off and emails you [R8], so set an alert address.
- Amount, currency and product are checked on the server, never taken from the buyer's browser.
- Its own Worker and its own database, apart from the counters. Keep: payment id, product, licence id, email address, date. Never: card, UPI or bank details (they never reach us). Write no request bodies to any log.
- Test keys and live keys are never in the same Worker.

## Rules for you, in every stage

- **Never put a secret in a chat (with Claude too), an email, a screenshot, an issue or a file in this repository.** It is public, and its history stays.
- You type the secrets yourself: Cloudflare dashboard, the Worker, **Settings, Variables and Secrets**, type **Secret**.
- If a secret was seen anywhere: Razorpay, **Account & Settings, Websites & API keys, Secrets, Rotate secret, Immediately** [R6]. Then put the new one in Cloudflare. Deleting the message is not enough.
- Switch on two-step sign-in for GitHub, Cloudflare, Razorpay and the Pluto mailbox. Keep the recovery codes on paper.
- GitHub, repository **Settings, Advanced Security**: switch on secret scanning and push protection, so GitHub stops a push with a known kind of key in it.
- Razorpay or Pluto will never ask for a password, OTP or key by email. Anyone who does is a thief.

## Email from Pluto

`pluto.desktop@gmail.com` is for people writing to us, and our answers. (Steps for a domain and Resend: `SIGN_IN.md`, part A.) **The app can't send codes from it:** mail services send for a domain you control, and you don't control gmail.com, so such mail fails the checks other mailboxes make and is refused or lands in spam. Codes, licences and news need a domain of our own (`ONLINE_PLAN.md`, 2027-01-02).

## What was checked on 2027-01-02

- No key, token or private key in the whole Git history: searched for the patterns of Razorpay, Stripe, AWS, GitHub, Google and Cloudflare keys and private-key files. `.env` files are ignored.
- Live, as a stranger: the admin site gives an empty page and asks for the password before any number; `pluto-api` refuses its admin addresses.
- The website sends a strict content policy, and no address of the page you came from.
- Not checked: the settings of the GitHub repository and the Cloudflare account. Only the owner can see those.

## Sources

- R1 https://razorpay.com/terms/
- R2 https://razorpay.com/docs/payments/international-payments
- R3 https://razorpay.com/docs/build/llm-docs/payments/business-types-kyc-documents.md
- R4 https://razorpay.com/docs/payments/payment-pages
- R5 https://razorpay.com/docs/payments/dashboard/account-settings/business-website-details
- R6 https://razorpay.com/docs/payments/dashboard/account-settings/api-keys
- R7 https://razorpay.com/docs/webhooks/validate-test
- R8 https://razorpay.com/docs/webhooks/best-practices
