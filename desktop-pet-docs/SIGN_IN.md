# Sign-in and email: how it works, and your steps to switch it on

*2 January 2027. Built and tested with a pretend mail service; never tried with a real mailbox (Unverified). **Closed** until you have done the steps below. Nothing in Pluto needs an account.*

## How it works

1. Settings, Profile, Account: the person types their email address, ticks "I am 18 or over" and presses **Email me a code**.
2. Our account server (`pluto-online`) asks Resend to send a six-digit code from your domain.
3. The person types the code. Pluto keeps a random key in Windows Credential Manager or the Mac's Keychain and stays signed in.

There is **no password**, so there is no "forgot password" email: signing in again is the recovery.

## Two things to know first

- **Resend can't send from `pluto.desktop@gmail.com`.** It sends only from a domain you own and have proven [1]. Without one it can email nobody but yourself [1]. So the first step costs money: a domain, about $10 a year [Likely]. Answers to the emails still arrive at the Gmail address.
- **An account does nothing useful yet.** Friends and study groups come next, and neither is built. I would buy the domain now, because payments need it too, and open sign-in only together with friends. The plan also asks for a lawyer's answers first (`ONLINE_PLAN.md`, sections 7 and 8).

## Your steps

**Rule for every key on this page: copy it from one website straight into the other. Never into a chat (with Claude too), an email, a screenshot or this repository.**

### A. Domain and Resend (20 minutes, plus waiting)

1. Cloudflare, **Domain Registration**, buy a domain. Bought there, its settings are already in the right place.
2. Make an account at resend.com with `pluto.desktop@gmail.com`, and switch on two-step sign-in.
3. Resend, **Domains, Add domain**. It shows a few DNS records. Add exactly those at Cloudflare under **DNS**. Wait until Resend says **Verified**.
4. Cloudflare DNS, one more record: type `TXT`, name `_dmarc`, content `v=DMARC1; p=none;`. It tells mailboxes your domain is looked after.
5. Resend, **API Keys, Create**: permission **Sending access**, and choose only your domain [2]. A thief could then send mail in your name, but read nothing. Keep that page open for step 9. Leave open and click tracking off.

### B. The account server (15 minutes)

6. Cloudflare, **Storage & databases, D1, Create**: name `pluto-accounts`. Jurisdiction can only be chosen now: pick the EU, or leave it.
7. Its **Console**: paste `server/dist/online-tables.sql`, run it.
8. **Workers, Create**, name `pluto-online`. Replace its code with `server/dist/pluto-online.js`, deploy. Under **Bindings** add D1 with the name `DB` and the database `pluto-accounts`. Under **Triggers** add the cron `37 3 * * *`. Leave **Logs** off.
9. **Settings, Variables and Secrets:**

| Name | Type | What |
|---|---|---|
| `RESEND_KEY` | **Secret** | The key from step 5 |
| `ACCOUNT_KEY` | **Secret** | 40 or more random characters from your password manager. Keep them there: without this key nobody finds their account again. Not the same as `ID_KEY` or any other |
| `MAIL_FROM` | Text | `Pluto <hello@your-domain>` |
| `MAIL_REPLY` | Text | `pluto.desktop@gmail.com` |

10. Open `https://pluto-online.desktop-productivty.workers.dev/v1/account/open`. It must say `{"open":true}`. `false` means one of the four is missing or `ACCOUNT_KEY` is too short.

### C. Tell Claude, don't send keys

11. Say "the account server is open". Claude then updates the privacy page, and you add one **repository variable** on GitHub (not a secret): `PLUTO_ONLINE_URL` = `https://pluto-online.desktop-productivty.workers.dev`. Only versions built after that can sign in.
12. Try it with two addresses of your own: sign in, wrong code, sign out everywhere, delete the account.

## What is protected, and how

| Danger | Answer |
|---|---|
| The database is stolen | It holds no address, no code and no usable key. Addresses are scrambled with `ACCOUNT_KEY`, which isn't in it. Whoever has both could test whether one particular address has an account |
| Somebody guesses a code | Five tries, ten minutes, once. One chance in 200,000 per code |
| Somebody floods a mailbox | Three codes in a quarter of an hour and ten a day for one address; 30 an hour and 90 a day for everybody together. **The price of that limit:** a flooder can use up the day's 90, and then nobody new signs in until the next day. People who are signed in notice nothing |
| Finding out who has an account | The answer is the same whether an address is known or not |
| A web page tries to use the server | Refused; only the app may ask |
| A computer is stolen | "Sign out everywhere" from another one. A computer not used for 90 days is signed out |
| Bad software on the person's computer | It can take the key, like everything else there. We can't prevent that |
| Your Resend or Cloudflare account is taken over | Two-step sign-in on both. In Resend you can delete the key at once |

**Resend keeps a record of the emails it sent**, with the address and the code, which is dead after ten minutes. The privacy page must say so, and will.

## Limits and cost

Resend's free plan allows 100 emails a day and 3,000 a month [3]. `CODES_PER_DAY` is 90 for that reason; raise it only together with the plan.

## News and updates by email: not built

Sign-in keeps no address, so it can't be used for news, on purpose. News may go only to people who asked for it, with a way out in every message. The waitlist is such a list, for the paid plan only. A licence after a purchase is emailed because of the purchase, and needs no account (`PAYMENTS.md`).

## Sources, read 2 January 2027

1. https://resend.com/docs/knowledge-base/403-error-resend-dev-domain
2. https://resend.com/docs/dashboard/api-keys/permissions
3. https://resend.com/docs/knowledge-base/account-quotas-and-limits
