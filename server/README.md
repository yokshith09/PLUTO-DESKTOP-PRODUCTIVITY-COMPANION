# Pluto counting server and admin dashboard

What it is: one Cloudflare Worker (`server/`) with one D1 database, and a static admin site
(`admin/`) that only the owner can open. Plan and reasons: `desktop-pet-docs/MASTER_PLAN.md`,
PW "Revised plan". What visitors are told: `website/privacy.html` ("The one thing we keep").

| Route | Who calls it | What it does |
|---|---|---|
| `POST /v1/hello` | the app, first open | registers the install (scrambled number, OS, version, first day and hour), marks it active today, returns its token |
| `POST /v1/ping` | the app, once a day while open, and once more with `used: true` on a day somebody opened the window or picked up the pet | marks the install open (and used) today; refused without the token from hello |
| `POST /v1/removed` | the Windows uninstaller, once | the install stops counting as active, and counts as removed; a later hello or ping takes it back |
| `GET /d/windows`, `/d/mac` | website Download buttons | +1 download for that day and OS (not for crawlers, previews, prefetches), then redirect to the installer |
| `GET /v1/waitlist` | the website's Pricing page | says whether the waitlist is open (the form stays hidden until it is) |
| `POST /v1/waitlist` | the same form | saves an email address, only with the consent tick; at most 200 an hour in all |
| `POST /v1/waitlist/leave` | the website's Privacy page | deletes that address |
| `POST /v1/referral/status`, `/redeem` | the app's Character page (not in a release yet) | your invite code and the characters it unlocked; enter a friend's code |
| `GET /v1/admin/waitlist` | the admin site | who joined and what they want most |
| `GET /v1/admin/stats?days=N` | the admin site (`/api/v1/admin/stats`) | the dashboard's numbers; only through Cloudflare Access |

Stored: see `migrations/0001_init.sql` (counting) `0002_waitlist_referrals.sql` (waitlist,
invites) `0003_used.sql` (used beside open) and `0004_removed.sql` (uninstalls). `dist/tables.sql` is all four; pasting it again changes nothing. No IP addresses, no cookies, nothing from inside the app. The waitlist table holds email
addresses and is not linked to installs.
Daily records are folded into per-day totals after 35 days by the daily cron.

## The account server

`pluto-online` is a second Worker with its own database (`src/online.ts`, `online/`): sign-in with a
code by email, optional, closed until the owner sets its secrets. Routes are listed at the top of
the file; the owner's steps and what is protected: `desktop-pet-docs/SIGN_IN.md`.

## Invites: the rules

- Only **characters** unlock, only the twenty new ones, and the first five stay free.
- Entering a code gives nobody anything. The reward comes when the friend's install, 14 days old or
  younger when the code was entered, has been open on **3 different days** since then. The server
  counts those days itself, from the daily pings. **Every friend** who gets that far
  unlocks the next character, in a fixed order (`LADDER` in `src/referral.ts`, owner 2027-01-01), so
  the twentieth takes twenty friends. Nobody chooses. The friend starts with the first one, once.
- One code per install, one friend counted once (the database refuses a second row), no own code,
  no swapping codes with each other, 10 redeems a day per code and 10 wrong codes a day per
  install. The `unlocks` table is left over from the old rule and is no longer used.
- **What it can't stop:** a second install on one PC (delete `count.json`) looks like a new person.
  Catching that needs addresses or device fingerprints, which the privacy page promises not to keep.
  And packs are files on the user's PC, so a determined person can copy one. The prize is a cartoon;
  that is the right level of protection.

## Add the waitlist and invites to the live server (owner, about 5 minutes)

1. Cloudflare → D1 → `pluto-counts` → Console: paste all of `dist/tables.sql`, run it.
   (Not the files in `migrations/`: the console reads a paste as one line, so their `--` comments
   hide everything and it says "No SQL statements detected".)
   Tables should now also list `waitlist`, `referral_codes`, `referrals`, `unlocks`, `offer_counts`, `referral_tries`.
   Ran it before 2027-01-01? Run it again: it only adds what is missing (`offer_counts`).
2. Workers & Pages → `pluto-api` → Edit code: replace everything with `dist/pluto-api.js` → Deploy.
3. Redeploy `pluto-admin` (from Git, or upload `admin/`) for the "Paid-plan waitlist" tile.
4. Check: the Pricing page now shows the form. Join with your own address, see it in the admin tile,
   then delete it from the Privacy page.

Do 1 before 2. In the other order counting still works, and the waitlist stays closed until 1 is done.

## Not built yet

- **Website Download buttons** still point at GitHub; switch them to `/d/windows` and `/d/mac`
  when this server is live.

## Deploy from the Cloudflare website (no terminal)

For the counting server only (the admin site comes after). Two files from this repository:
`server/dist/pluto-api.js` (the whole server in one file; rebuild with `pnpm build:server`) and
`server/dist/tables.sql` (the tables).

1. **Tables.** Storage & Databases → D1 → `pluto-counts` → Console. Paste all of
   `tables.sql`, run it. The Tables tab should then list `installs`, `daily_active`,
   `daily_totals`, `downloads`, and the six waitlist and invite tables named above.
2. **The Worker.** Workers & Pages → Create → Create Worker (Hello World) → name it
   `pluto-api` → Deploy. (A first Worker asks you to pick your `*.workers.dev` name.) Then
   Edit code → delete everything in the editor → paste all of `pluto-api.js` → Deploy.
3. **Database link.** `pluto-api` → Settings → Bindings → Add → D1 database → variable name
   **`DB`** (exactly that) → `pluto-counts` → Deploy.
4. **Secret keys.** Settings → Variables and Secrets → Add, type **Secret**: `ID_KEY`, then
   `TOKEN_KEY`, each a different random 64-character string. Keep a copy of `ID_KEY` in a
   password manager. To make one on Windows, open PowerShell and run:
   `$b=New-Object byte[] 32;[Security.Cryptography.RNGCryptoServiceProvider]::Create().GetBytes($b);($b|%{$_.ToString('x2')}) -join ''`
5. **Download addresses.** Same place, type **Text**. Until a release has the fixed-name
   installers (from 0.6.1 on, see `release.yml`), both point at `https://github.com/yokshith09/PLUTO-DESKTOP-PRODUCTIVITY-COMPANION/releases/latest`. After that:
   `DL_WINDOWS` = `https://github.com/yokshith09/PLUTO-DESKTOP-PRODUCTIVITY-COMPANION/releases/latest/download/Pluto-Windows-Setup.exe` and
   `DL_MAC` = `https://github.com/yokshith09/PLUTO-DESKTOP-PRODUCTIVITY-COMPANION/releases/latest/download/Pluto-macOS.dmg` (the file downloads at once, no GitHub page).
6. **Daily clean-up.** Settings → Trigger events → Add → Cron trigger → `17 3 * * *`.
7. **Logs off.** Settings → Observability: leave Workers Logs **off** (logs would hold
   visitors' addresses, which the privacy page says we don't keep).
8. **Check.** Open `https://pluto-api.<your-name>.workers.dev/d/windows` in a browser: it should
   take you to the GitHub releases page, and the database's `downloads` table should then show 1.

## Deploy without a domain (owner's Cloudflare account; nothing is deployed yet)

Three free Cloudflare addresses, no domain to buy:

| What | Where it runs | Address |
|---|---|---|
| Website | Cloudflare Pages, from `website/` | `<project>.pages.dev` |
| Counting server | Worker `pluto-api` (`server/`) | `pluto-api.<account>.workers.dev` |
| Admin site | Worker `pluto-admin` (`admin/`, code in `src/admin-worker.ts`) | `pluto-admin.<account>.workers.dev`, behind Cloudflare Access |

1. `cd server && npx wrangler login`
2. `npx wrangler d1 create pluto-counts`, then put the printed `database_id` in `wrangler.toml`.
3. `npx wrangler d1 migrations apply pluto-counts --remote`
4. Secrets (two long random strings, kept nowhere else):
   `npx wrangler secret put ID_KEY` and `npx wrangler secret put TOKEN_KEY`.
   Changing `ID_KEY` later makes every install look new, so keep it.
5. `npx wrangler deploy` (counting server, on its workers.dev address).
6. `cd ../admin && npx wrangler deploy` (admin site; it reaches the counting server through the
   `API` service binding, so it must be deployed after step 5).
7. In the dashboard: Workers & Pages → `pluto-admin` → Settings → Domains & Routes → workers.dev →
   **Enable Cloudflare Access**. Then in Zero Trust → Access → Applications, edit that
   application so only the owner's email is allowed. Copy the team name and the application's
   audience tag into `ACCESS_TEAM` and `ACCESS_AUD` in `server/wrangler.toml`, and deploy
   `server/` again.
8. Security rule: one rate-limiting rule on `/v1/hello` (for example 10 requests per 10 minutes
   per IP), at Cloudflare's edge; the Worker never sees or stores the address. [Unverified:
   whether the free plan offers this rule on a workers.dev address; if not, it waits for a domain.]
9. Website: a Pages project from `website/` (no build command). Then point its Download buttons
   at `https://pluto-api.<account>.workers.dev/d/windows` and `/d/mac`, and set the app's hello
   and ping address to the same host (not built yet).
10. Check: open `pluto-admin.<account>.workers.dev`, sign in, and see the numbers; add `?demo` to see
    the layout with made-up numbers.

**Later, with a domain:** add it to Cloudflare, give each Worker a custom domain
(`api.`, `admin.`) and the Pages project the main name, and change the app's and the website's
addresses. Installs already counted keep counting; nothing in the database changes.

## Tests

`pnpm vitest run server` runs the Worker against a real SQLite database (`test/d1.ts` gives
node:sqlite the same API as D1), draws the admin site from its output, and checks that the
admin Worker passes on only the admin route.
