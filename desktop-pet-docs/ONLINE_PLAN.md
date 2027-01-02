# P9 Online: the plan

*31 December 2026. A plan, nothing here is built unless it says so. Not legal advice. Sizes: S, M, L, XL, as in `ROADMAP_2026-12.md`.*

## 1. The short answer

- **Pluto has 12 downloads. Friends, groups, a public gallery and group projects make no sense for strangers yet.**
- **Build first, with no sign-in:** the invites page (its server half exists), "Share this character" as a file, and a corrected privacy page.
- **Then sign-in plus friends, tried with one real study group of 4 to 6 adults.** Everything after that has a gate (section 8).
- **Sign-in is not needed to count people.** The daily count does it.
- **"We don't take any data" can't be said once accounts exist.** Section 2 has true sentences.
- **Sign-in should be for people aged 18 or over.** From May 2027 India asks for a parent's checked consent below that. School students keep the whole app, invites and character files.

## 2. What the server keeps, and what we say

### Kept only if you sign in

| What | Why | Until |
|---|---|---|
| A scrambled number that stands for your GitHub account | To know you when you return | You delete the account |
| A display name you type (not taken from GitHub) | So friends recognise you | Same |
| Your friend code | So a friend can add you | You change it or delete |
| Day joined, day last used, that you said you are 18 or over, which notice you agreed to | Proof of consent, clean-up | Same. Unused for 12 months: deleted |
| One scrambled sign-in key per computer | To keep you signed in | Sign out, or 90 days unused |
| Friends, waiting requests, blocks | The feature | You remove them |
| "Studying until 15:40", only while sharing is on | Friends see you are studying | Overwritten each time. No history |
| Group name, members, exam names and dates, group session | The feature | You delete them, or the group ends |
| Tasks someone adds to a **group** project | The feature (last milestone) | Same |
| A report you send, and what it is about | To act on it | 90 days after it is closed |

### Kept today, without an account

- **Daily count:** scrambled install number, version, Windows or Mac, first day and hour, last day. Daily rows are folded into totals after 35 days.
- **Invites, once the page ships:** your code, which install came through whose code, and the days that happened. Which characters are unlocked is worked out from that.
- **Waitlist, from the website:** email address, what you want most, page and day.

The count and invites are tied to the install, never to the account. **No table and no request may carry both.** A test enforces it.

### Never sent

Time tracking, hours, apps, sites, window titles, your own tasks and notes, diary, routines, clipboard, key counts, chats with AI tools, files, saved passwords and keys, your computer's name, your GitHub email and repositories. Your internet address is used only while answering a request, never stored.

### Wording: the sign-in screen

> **Study with friends**
> You don't need this. Everything else in Pluto works without an account.
>
> If you sign in, Pluto's server keeps the name you type here, a scrambled number for your GitHub account, and the friends and groups you add. Friends see that you are studying only if you switch that on.
>
> It never gets your time tracking, notes, diary, your own tasks, chats, or the apps and sites you use.
>
> You can download or delete it in Settings at any time.
>
> ☐ I am 18 or older, and I agree to Pluto keeping this.
>
> **Continue with GitHub** · Not now

The box starts empty. "Not now" is as easy to press. A "What exactly?" link opens the table above.

### Wording: the privacy page

> **If you sign in.** You don't have to. An account exists only so friends and study groups can find each other. We keep what is in this table, and nothing else. We can read it: it isn't locked so that only your friends can open it. We don't sell it, show ads or build a profile. We do count how many accounts there are. Delete your account and it is removed at once from the live database, and from our host's backups within 30 days.

**The last sentence needs a lawyer before May 2027** (section 5, one-year rule).

### Sentences that must change

- **Now**, in `website/privacy.html`: "the daily records are deleted after 35 days" is true, but the first day, first hour, last day and version stay. Say so.
- **With ON-0**, same page: "The app itself sends only the daily count" stops being true.
- **With ON-2**: "There is no Pluto account" (`privacy.html`), "There is nothing to sign up for" (`index.html`), and the list of what is sent in `SECURITY.md`. "No account needed" stays true.

### Is sign-in needed to count users? No.

The count sees every install. Sign-in sees only the few who want friends: a smaller, worse number.

## 3. Sign-in

| Option | Cost | Good | Bad |
|---|---|---|---|
| **GitHub, through the browser** | Free | Developers have it. No email sender. With no permissions asked it gives public profile only [G1] | Most students outside computing don't |
| GitHub device code | Free | No return address | GitHub advises against it where a browser works: others can use it to trick people [G2]. 50 sign-ins an hour for the whole app [G3] |
| Google | Free | Nearly everyone has it | The owner turned it down for the calendar. App review. More personal data |
| Email code | Needs a domain and the $5 plan: 3,000 emails a month, then $0.35 per 1,000 [C5] | Everyone has email | We would hold addresses. Spam and delivery problems |
| Passkey | Free | Hard to steal | Tied to a web domain, awkward in a desktop window |
| No account: a key made on the PC plus a friend code | Free | Least data of all | Lose the PC, lose the friends. Endless free accounts for a nuisance |

> **2027-01-02 (owner):** wants codes, recovery and news by email from Pluto's address. That moves the email code up. It can't be sent from `pluto.desktop@gmail.com`: a mail service sends only for a domain we control. So: buy a domain, set its SPF, DKIM and DMARC records, then send from it. No passwords, so nothing to recover. Holding addresses changes the privacy page and the "stolen database" list below; store the address only while it is needed to sign in. Open to the owner (`DECISIONS.md`).

> **Built 2027-01-02, closed:** the email code, with Resend, as the only way in (`SIGN_IN.md`). The address itself is never stored, only scrambled, so the list in section 2 and the "stolen database" list hold, with "email address" in place of "GitHub account". GitHub sign-in is not built and can be added beside it. The gates in section 8 still hold before it opens.

**The earlier advice, replaced: start with GitHub through the browser.** It fits "ask developers to sign in", costs nothing, and lets us store no email and no GitHub name. Add the email code when real students are turned away. If holding the least data matters more, take the key pair instead.

**How it works**

1. Pluto opens GitHub in the normal browser with PKCE, a random `state`, no permissions, and a return address of `http://127.0.0.1:<port>/`. GitHub supports this for desktop apps [G4].
2. Pluto sends the one-time code and its PKCE proof to `POST /v1/auth/github`.
3. The Worker swaps the code using the client secret (a Worker secret, never in the app), reads the account number, and revokes the GitHub token straight away. **The app never holds a GitHub token.**
4. The Worker stores `HMAC(ACCOUNT_KEY, number)` and returns a random 32-byte Pluto key. The database holds only its SHA-256.
5. Pluto keeps its key in Windows Credential Manager or macOS Keychain, using the library chosen for the vault (P5e). Never in `pluto.db`, a plain file, exports, logs or MCP.

Settings gets: sign out, sign out everywhere, download my data (JSON), delete my account. **Sign-in must never be a condition for anything that works today.**

**Where it runs.** A second Worker, `pluto-online`, with its own database, in the same `server/` folder. A fixed region can only be set when a D1 database is created, and only `eu` or `fedramp` [C6]. This also keeps the count and accounts apart. An older decision (2026-11-24) says Supabase for sign-in. Drop it: one company fewer holds data, and the Worker, its tests and its deploy steps exist.

## 4. Milestones

Network code goes in `src-tauri/src/online.rs`, rules in `crates/pluto-core/src/online.rs`: the app window may not contact any website. Server tests use the real-SQLite setup in `server/test/d1.ts`.

### ON-0 Invites page and honest words (M, no sign-in)

**Built 2027-01-01** (`crates/pluto-core/src/invites.rs`, `src-tauri/src/invites.rs`, `InvitesPanel.tsx`, privacy page). Left: the owner's server steps, then the check in "Done when" on two real computers.

| | |
|---|---|
| Done when | Two invited test installs, each open on 3 days, unlock two characters for the inviter on a real PC; the privacy page describes it |
| Data | Tables from migration `0002`, already written. The owner still has to run it on the live server |
| Routes | `/v1/referral/status`, `/redeem`. Since 2027-01-02 nobody chooses a character, so `/claim` is gone |
| Screens | Character page: "Invite a friend" (code, copy button, "2 of 20 unlocked"), "I have a code", the twenty in order with how many friends are left |
| Rule | One friend unlocks the next of twenty, in the owner's order (owner 2027-01-01) |
| Tests | Offline, wrong code, code too late, the order, the twentieth friend |
| Abuse | A second install on one PC looks like a friend. Accepted: the prize is a cartoon |

### ON-1 Share a character as a file (S, no sign-in)

"Share this character" saves one ZIP. The friend uses the import button that exists. Done when a pack goes from a Windows PC to a Mac and plays. Data on the server: none.

**The checker has gaps that matter once files come from strangers:**

| Gap in `pets.rs` today | Fix |
|---|---|
| A pack replaces or hides another with the same id | Refuse built-in ids. Ask before replacing |
| The WebP check reads only the header | Decode the whole picture in Rust, with a memory limit, then save it again |
| SVG sheets are accepted | WebP only for shared packs. SVG stays for files you make yourself |
| No length limit on name and description | 40 and 300 characters, no control or direction-changing characters |
| No author or licence | Two new fields, shown before import |

Tests: a damaged picture, a picture that is huge when opened, odd names, a copied id.

### ON-2 Account (L) and ON-3 Friends (M), released together

| | |
|---|---|
| Done when | Two adults on two PCs sign in, become friends with a code, and see "studying now". One deletes the account and no row about them is left. The app works fully with the server off |
| Routes, account | `POST /v1/auth/github`, `POST /v1/auth/signout`, `GET/PATCH/DELETE /v1/me`, `GET /v1/me/export`, `POST /v1/me/code` |
| Routes, friends | `GET /v1/friends`, `POST /v1/friends/request`, `/accept`, `/remove`, `/block`, `POST /v1/presence`, `POST /v1/reports` |
| Screens | Sign-in, Friends (list, code, waiting requests), Settings → Account |
| Adding | By code only: 10 characters, changeable. No people search, no "people you may know", no list of someone's friends. The other person must accept |
| Studying now | Off by default. Sent only during a focus session, every 5 minutes, as an end time. Never what you study, and no history kept |
| Tests | Each route refuses a stranger. Delete checks every table. Expired key. Blocking works both ways |
| Abuse | Request spam: 20 a day out, 50 waiting in. Rude names: block, report. Your code leaks: change it |

```sql
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, who_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE, share_studying INTEGER NOT NULL DEFAULT 0,
  adult_day TEXT NOT NULL, notice INTEGER NOT NULL,
  joined_day TEXT NOT NULL, last_day TEXT NOT NULL,
  CHECK (length(name) BETWEEN 1 AND 40));
CREATE TABLE sessions (
  key_hash TEXT PRIMARY KEY, account TEXT NOT NULL, os TEXT NOT NULL, last_day TEXT NOT NULL);
CREATE TABLE requests (from_id TEXT, to_id TEXT, day TEXT NOT NULL, PRIMARY KEY (from_id, to_id));
CREATE TABLE friends (a TEXT, b TEXT, day TEXT NOT NULL, PRIMARY KEY (a, b), CHECK (a < b));
CREATE TABLE blocks (by_id TEXT, who_id TEXT, PRIMARY KEY (by_id, who_id));
CREATE TABLE studying (account TEXT PRIMARY KEY, until TEXT NOT NULL);
CREATE TABLE reports (
  id TEXT PRIMARY KEY, by_id TEXT NOT NULL, kind TEXT NOT NULL, about TEXT NOT NULL,
  reason TEXT NOT NULL, day TEXT NOT NULL, closed_day TEXT);
CREATE TABLE tries (account TEXT, what TEXT, day TEXT, n INTEGER NOT NULL, PRIMARY KEY (account, what, day));
```

Add indexes on `sessions(account)`, `friends(b)`, `requests(to_id)` and `blocks(who_id)`.

### ON-4 Study groups (L)

| | |
|---|---|
| Done when | A real group uses it for two weeks and wants to keep it |
| Shared | Group name, members, exam names and dates, "studying now" (a separate switch for each group), one group focus session |
| Never shared | Hours. **No ranking in this milestone.** If a board comes later it is opt-in, inside a group, and shows days with any focus session (the owner's later choice, consistency, not October's hours) |
| Group session | The server keeps a start time and a length. Each app counts down by itself, so no live connection is needed |
| Tables | `groups(id, name, owner, code, made_day, last_day)`, `members(group_id, account, role, share_studying, day)` (role: owner, member, waiting), `group_exams(id, group_id, name, date)`, `group_session(group_id, starts_at, minutes)` |
| Routes | `GET/POST /v1/groups`, `POST /v1/groups/join`, `/leave`, `/code`, `/remove`, `PUT/DELETE /v1/groups/:id/exams/:exam`, `PUT /v1/groups/:id/session` |
| Screens | A Groups tab: members, exams, "Start together" |
| Limits | 12 members, 5 groups a person, 30 exams a group. The owner approves each join |
| Tests | A removed member gets nothing. The owner leaves and the oldest member takes over. The last one leaves and the group is deleted |
| Abuse | A leaked join code: approval stops it. There is no chat to misuse |

### ON-5 Character gallery (M)

**Start with a hand-picked gallery, not uploads.** The owner already chose a static gallery on GitHub Pages (2026-10-22). Makers send a pack, a person looks at it, it joins the list. No account, storage or upload route.

| | |
|---|---|
| Done when | Someone else's character is approved, listed with author and licence, installed in one click, and a test removal takes under a day |
| Refused | Characters, logos or people the maker has no rights to; sexual or hateful pictures; files that fail the checker |
| In the app | A list with each file's SHA-256; a file that doesn't match is refused |
| Takedown | An address on the page, removal first and discussion after, and a list of removed file hashes |

**Uploads only if more than 20 packs a month arrive.** Then: `POST /v1/characters` into a private R2 bucket, `characters(id, account, name, licence, sha256, state, day)`, nothing public until approved, 5 MB a pack, 3 a week.

### ON-6 Group projects (XL)

Done when two people run one real project for a month. Tasks only: title, state, who, due date. No files, no comments, no chat. A group project is a **new, separate list**. Pluto never uploads an existing one.

**Conflict rule, one sentence:** every task has a version number, and a change made on an old version is refused with the newest one attached, so the app asks "Keep theirs or use yours?" Offline, group projects can be read, not changed. No merging.

Table: `group_tasks(id, group_id, title, state, who, due, rev, day, deleted_day)`, with the title locked (section 7). Routes: `GET /v1/groups/:id/tasks?since=`, `PUT` and `DELETE /v1/groups/:id/tasks/:task` with `rev`. Tests: two changes at once, a delete against an edit, a member removed while editing. Limits: 500 tasks, 200 characters a title. Abuse: a member deletes everything, so deleted tasks can be restored for 30 days.

This competes with GitHub Issues, Trello and Notion, which developers already have. Build it only when a group asks.

## 5. Law and safety (not legal advice)

I could not open government sites from this session. These points come from search results, mostly law-firm pages. **Have a lawyer in India check them before ON-2 ships.**

| Topic | What I found | What the plan does |
|---|---|---|
| India, under 18 | Everyone under 18 is a child. A parent's checked consent is needed from **13 May 2027** (some say the 14th) [L1][L2] | Accounts for 18 and over |
| Is a tick box enough? | One source says no, if the person really is a child [L1] | If we learn someone is under 18, we delete the account. Lawyer question |
| India, tracking children | Tracking, behaviour monitoring and targeted ads aimed at children are banned, with fines up to ₹200 crore [L3] | "Studying now" could count as monitoring. Another reason for 18 and over |
| India, one-year rule | From May 2027, personal data and logs are to be kept **at least a year** for government requests. The rule's own example is a deleted account [L4] | **Clashes with "delete everything".** Lawyer question 1 |
| India, security and breaches | Access control, one year of logs, and telling the Board and each affected person [L5] | We keep no visitor logs today. Lawyer question 2. A one-page breach plan before ON-2 |
| Start-ups | The government may excuse them from some duties. I found no notice that does [L6] | Assume no exception |
| India, sharing platforms | Since 20 February 2026, 3 hours to remove content after a court or government order [L7] | Hand-picked gallery, a named contact, a quick way to switch one item off |
| EU (GDPR) | A child's own consent counts from 13 to 16, depending on the country [L8]. Companies outside the EU usually need a representative there; "occasional" use is a narrow exception [L9]. Hosting other people's files also brings a report-and-remove duty, even for tiny firms [L10] | Don't open sign-in to the EU until someone has checked this |
| UK | A service where users meet users needs a written risk check, whatever its size [L11]. A ban on under-16 social media accounts is planned for 26 May 2027, with proposed exceptions such as messaging and education [L12] | Same: later |
| Where data sits | India allows data abroad except to listed countries, and lists none so far [L13]. D1 has no India-only choice | The `eu` region lock. It fixes where data is kept, not where the code runs |

**Countries.** Open sign-in in India first. The Worker reads the country Cloudflare adds to a request, uses it for the answer and drops it.

**Reports.** Block works at once. Reports go to the admin page: look within 24 hours, answer within 7 days.

## 6. Cost

**Cloudflare prices on 31 December 2026** [C1 to C5]

| | Free | $5 a month plan |
|---|---|---|
| Worker requests | 100,000 a day | 10 million a month, then $0.30 a million |
| Worker time | 10 ms a request | 30 million ms a month, then $0.02 a million |
| D1 rows read | 5 million a day | 25 billion a month |
| D1 rows written | 100,000 a day | 50 million a month, then $1 a million |
| D1 storage | 5 GB, 500 MB a database | 5 GB, then $0.75 a GB |
| R2 storage | 10 GB a month, downloads free of traffic fees | Then $0.0185 a GB from 1 January 2027 |

**Assumptions, on the high side:** every monthly user signs in and uses Pluto 20 days a month; the busiest day has 70% of them. A user's day is 1 count, 10 looks at the friends page, 24 "studying now" updates (2 hours) and 15 others: **50 requests**, about **1,000 rows read** and **60 rows written**. 5 ms a request.

| Monthly users | Requests, busiest day (users × 0.7 × 50) | Rows written, busiest day (× 60) | Rows read, busiest day (× 1,000) | Cost a month |
|---|---|---|---|---|
| 100 | 3,500 | 4,200 | 70,000 | **$0** |
| 1,000 | 35,000 | 42,000 | 700,000 | **$0** |
| 10,000 | 350,000, over | 420,000, over | 7 million, over | **$5.40** |

**The $5.40:** requests 10,000 × 20 × 50 = 10 million, all included. Time 10 million × 5 ms = 50 million ms, less 30 million = 20 million × $0.02 = $0.40. Rows written 12 million and read 200 million, both included. $5 + $0.40.

- **The free plan ends at about 2,400 monthly users:** 100,000 ÷ (0.7 × 60). Rows written run out first.
- **At that limit the count stops too**, until midnight UTC, because the limit is for the whole Cloudflare account and D1 now returns errors [C7]. Move to $5 at 60% of any limit.
- **Email codes at 10,000 users**, one each a month: (10,000 − 3,000) × $0.35 ÷ 1,000 = $2.45 more.
- **Uploads at 10,000 users:** 1,000 packs × 0.9 MB (today's average) = 0.9 GB. $0.
- **Durable Objects** (live connections, $0.15 a million requests past the first million [C4]): not needed. Looking once a minute is enough.
- Not counted: a domain, a lawyer, the owner's time on reports. **Those cost more than the servers.**

## 7. Security

| Threat | Answer |
|---|---|
| Stolen Pluto key from a PC | Keychain, 90 days unused, sign out everywhere. Software running as the user can still take it. Say so |
| Tricked into signing in for someone else | Browser return address on the same PC, PKCE, `state`. Device code stays off |
| Guessing friend codes | 32^10 combinations, 10 tries a day per account, and the same answer for "wrong", "blocked" and "sent" |
| Reading another person's data | Every query starts from the signed-in account, and is tested as a stranger |
| Flooding | Cloudflare's rate-limit binding, by account when signed in: 60 a minute, sign-in 5 a minute. It is approximate, so daily limits stay in D1. [Unverified: on the free plan] |
| Someone gets the owner's Cloudflare or GitHub account | Two-step sign-in on both |
| A bad change to the server | Two databases, and D1's 7-day undo (30 on the paid plan) [C6] |

**A stolen database would show:** display names, who is friends with whom, group names, exam names and dates, group tasks, last-used days. **It would not show:** emails, GitHub names, usable sign-in keys, addresses, or how someone spends time, beyond "studying until" and the last-used day. Without `ACCOUNT_KEY`, kept outside the database, the scrambled numbers can't be matched to GitHub accounts.

**Locking content so even we can't read it?** Not for friends and study groups: reports would be unanswerable, and a lost key loses the group. Say plainly that we can read it. **Yes for group project tasks**, decided before the first line of ON-6, because it can't be added cleanly later. Tasks can hold work secrets.

## 8. Order, gates and what to leave out

| Step | Start when |
|---|---|
| ON-0, ON-1 | Now, after the current list. ON-0 needs migration `0002` on the live server |
| ON-2, ON-3 | Lawyer's answers are in, **and** either 100 installs open in the last 30 days or one real group of 4 to 6 adults has agreed to test |
| ON-4 | 30 accounts, 15 with at least one friend |
| ON-5 | 5 characters made by other people |
| ON-6 | 5 groups of 3 or more, used for 4 weeks, and two of them ask for it |

**If a gate isn't met in 3 months, stop** and put the work into what people pay for. If ON-3 has fewer than 10 people with a friend after 3 months, remove accounts and delete the data.

**Leave out:** chat, comments, people search, public profiles, public groups, an "everyone" leaderboard, hours in any form, pictures of yourself, notifications by email, syncing your own data between computers.

## 9. Decisions only the owner can make

| # | Question | Recommendation |
|---|---|---|
| 1 | Use the wording in section 2 instead of "we don't take any data"? | Yes |
| 2 | Accounts for 18 and over only? | Yes, until a lawyer says how to do parents' consent |
| 3 | GitHub first? | Yes, through the browser. Email code later |
| 4 | Drop Supabase for sign-in (decision of 2026-11-24)? | Yes. Stay on Cloudflare |
| 5 | Which countries? | India first |
| 6 | Where is the data kept? | The EU region lock. Can't be changed after creation |
| 7 | Pay a lawyer before ON-2? | Yes. Questions: the one-year rule, the logs, the age tick box, the invite records |
| 8 | Which of the 20 characters unlock through invites? | **Decided 2027-01-01:** all twenty, in a fixed order, one friend each |
| 9 | Hand-picked gallery instead of uploads? | Yes |
| 10 | Leaderboards? | **Decided 2027-01-01:** wanted, after sign-in. By days, inside a group, opt-in |
| 11 | An off switch for the daily count? | Yes, before opening to the EU. Today there is none (owner, 2026-11-24) |
| 12 | Who answers reports, every day? | Name one person. If nobody can, don't ship ON-2 |

## Sources

Cloudflare and GitHub pages were read from their published documentation source on 31 December 2026, because the live pages could not be opened from this session. Check the live price pages before paying. Points marked L come from search summaries; the pages listed came up in those searches and were not read in full, nor were the legal texts.

- **C1** Workers prices and limits: https://developers.cloudflare.com/workers/platform/pricing/ , https://developers.cloudflare.com/workers/platform/limits/
- **C2** D1 prices: https://developers.cloudflare.com/d1/platform/pricing/
- **C3** R2 prices: https://developers.cloudflare.com/r2/pricing/
- **C4** Durable Objects prices: https://developers.cloudflare.com/durable-objects/platform/pricing/
- **C5** Email prices: https://developers.cloudflare.com/email-service/platform/pricing/
- **C6** D1 region and undo: https://developers.cloudflare.com/d1/configuration/data-location/ , https://developers.cloudflare.com/d1/reference/time-travel/
- **C7** D1 free limit enforced since 1 September 2026: https://developers.cloudflare.com/d1/platform/limits/ . Rate-limit binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- **G1** Permissions: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps
- **G2** Device flow advice: https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app
- **G3, G4** Limits, PKCE, desktop return address: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
- **L1** Children's consent: https://dpdprules.org/rules/10 , https://www.advaslam.com/writing/dpdp-children-data-parental-consent-guide/
- **L2** Dates, December 2026: https://www.itsoftworld.com/blog/meity-restates-dpdp-child-data-rules , https://www.legal500.com/intelligence/india/privacy/dpdp-removal-of-difficulties-order-2026-what-has-been-changed-for-children%E2%80%99s-data-and-sdf-audits
- **L3** Act and fines: https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf , https://dpdpa.com/theschedule.html
- **L4** One-year rule: https://dpdprules.org/rules/8 , https://www.gevox.in/dpdp/rule-8
- **L5** Security and breaches: https://www.dpdpa.com/dpdparules/rule6.html , https://www.pwc.in/assets/pdfs/digital-personal-data-protection-rules-2025.pdf
- **L6** Start-ups: https://faq.miniorange.com/knowledgebase/startups-and-smbs-need-to-comply-with-the-dpdp-act/
- **L7** Removal in 3 hours: https://www.livelaw.in/top-stories/centre-notifies-it-rules-amendment-to-regulate-ai-generated-and-synthetic-content-522623
- **L8** Article 8: https://childreninthedigitalworld.twobirds.com/home/eu
- **L9** EU representative: https://iapp.org/news/a/representatives-under-art-27-of-the-gdpr-all-your-questions-answered
- **L10** EU hosting duties: https://streamlex.eu/articles/dsa-en-art-19/
- **L11** UK risk check: https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-online-safety-risk-assessments/
- **L12** UK under-16 plan: https://www.hsfkramer.com/insights/2026-12/under-16-social-media-restrictions-in-the-uk-the-unanswered-questions
- **L13** Data abroad: https://www.corporateprofessionals.com/articles/data-localisation-in-india-under-the-dpdp-framework-and-sectoral-rules/
