# Pluto roadmap, December 2026 (owner's list of 2026-12-12, revised the same day)

**2027-01-01: P5c, Time analytics and P5e are built (Unverified on a real PC; updates are off until the
owner makes the key, `UPDATES.md`). P9 is planned in `ONLINE_PLAN.md`. P6, P7 and P8 are on hold.**
The rest is not built. Versions are not fixed: **no release or version bump without the owner's
yes** (CLAUDE.md).

**Order:** P5c Updates and reliability → Time analytics → P5e Developer workspace (with the
credential vault) → P5f Phone ↔ PC → (P6 Voice, P7 Reach as before) → P8 AI → P9 Online → P10
Computer use.

**Owner's revisions (2026-12-12):** credentials keep their **values**, encrypted and kept apart from
the database; the old P5d "Dashboard and Time" is removed (no tile layout work), only rich Time
analytics stays; the rules-only error translator waits for AI; GitHub notifications are dropped;
phone ↔ PC file transfer is planned.

---

## P5c — Updates and reliability (first)

| ID | Feature | Done when |
|---|---|---|
| **FR-27** | Clean shutdown and restart | Pluto answers Windows' shutdown message, saves the open tracking session, window places and the database, and exits within 1 s; never shows "Pluto is preventing shutdown"; macOS the same on power-off; a test sends the shutdown message to a running build |
| **FR-36** | Auto updates | Checks GitHub Releases once a day; "Pluto 0.8.1 is ready. Restart now / Later"; signed with Pluto's own update key (the Tauri updater's key is separate from a code-signing certificate, so this is **not** blocked by signing); a tampered download is refused (test); data untouched; can be turned off |
| **FR-35** | What's new | After an update the pet says "New in 0.8: …" once; a What's new page in plain words; notes ship inside the update, no server needed |

Milestone **M-UPD** (L). Owner action when it starts: create the updater key pair (Claude writes the steps).

## Time analytics (one feature, milestone M-TIME)

**FR-115 Rich Time analytics.** Only the Time tab changes; no dashboard layout work. Every chart
answers one question, opens with a plain sentence, has "How to read this", a table view, and the
same colour for the same app everywhere.

| View | Question | Form |
|---|---|---|
| Today in a sentence | Where did today go? | "5h 53m on the computer, 3h 10m focused. Most in VS Code (2h 49m), 40 min more than your usual Friday", then ranked bars with exact times |
| Day timeline | When did I work? | A ribbon from first to last activity, coloured by category, away time as gaps; hover shows app and minutes |
| Focus, explained | How focused was I, and why? | Focus time, longest unbroken stretch, app switches, each explained; no hidden score |
| Heatmap (FR-20) | Am I consistent? | GitHub-style squares for weeks and the year; hover gives the day's total and top app |
| Compared with usual | Is this normal for me? | This week against the 4-week average, per category, with the size of the change |
| Categories | Work, study or fun? | Editable categories for apps and sites, a stacked bar per day |
| Definitions | What counts? | What is active, idle after N minutes, what is never recorded |

Done when: numbers have tests; dark mode and reduced motion work; colours pass the colour-blindness
check; owner signs off on Windows. Size L.

## P5e — Developer workspace

| ID | Feature | Done when |
|---|---|---|
| **FR-14** | Project setup assistant | Per project: setup steps, required software with the version found on this PC, run commands as copy buttons |
| **FR-118** | Environment templates | Variable names per project, `.env.example` written on request, a warning when a name has no stored value |
| **FR-13** | **Credential vault, values included** (revised 2026-12-12) | See the design below; every check in "How we prove it" passes |
| **FR-119** | Rotation reminders | A rotate-by date per credential; the pet reminds a week before; a list of what is due |

### FR-13 design: a vault kept apart from the database

What "leak-proof" can honestly mean: **no secret is ever written anywhere readable, and no part of
Pluto other than the vault ever holds one.** What no app can promise: protection from malware
already running as you, which can read whatever you can. The design closes every route a
mistake could leak through.

| Layer | How |
|---|---|
| Separate file | Values live only in `vault.bin` in Pluto's data folder, never in `pluto.db`. The database keeps names, projects and dates only |
| Encryption | Each value encrypted with XChaCha20-Poly1305 (authenticated: a changed byte is detected); a fresh random nonce per write |
| The key | A random 256-bit vault key, stored by the OS: Windows Credential Manager (protected by your Windows login) or macOS Keychain. Never on disk next to the vault |
| Optional vault password | Off by default; on, the vault key is also wrapped with your password through Argon2id, so a copied disk alone is useless |
| Locking | The vault unlocks for N minutes (default 15) and locks again on sleep, screen lock and quit; values are wiped from memory (zeroised) |
| One way out | Only the Rust vault reads values. The page gets a value only for an explicit Reveal or Copy, from the main window only (window policy). Copy clears the clipboard after 30 s and marks the copy secret, so clipboard history (Pluto's and Windows') skips it |
| Never | Values never go to logs, crash reports, exports, backups of the database, MCP/assistants, AI, the website or any server. Search never indexes them |
| Write `.env` | On request, Pluto can write a project's `.env` from the vault (asks first, shows the path, sets the file readable only by you) |

How we prove it (tests): a canary value is stored, then the test fails if it appears in `pluto.db`,
any log, an export, a crash report, the MCP output or the page's memory after locking; the vault
file is shown to be unreadable without the key; a tampered vault is refused; a lost OS key gives a
clear "vault can't be opened" with recovery by password (if set).

Cost: [Certain] space and memory are tiny (a record is a few hundred bytes; the crypto code adds a few
hundred KB). The real cost is care: threat model first (TR-08), and a Mac to verify the Keychain.

Milestones **M-DEV1** setup assistant + env templates (M), **M-VAULT** vault + reminders (L,
threat model first).

## P5f — Phone ↔ PC file transfer (FR-123)

Send files from the phone to the PC and back over your own Wi-Fi, **with no app on the phone and no
cloud**.

| Part | How |
|---|---|
| Start | Click "Phone" on the pet or the dashboard; Pluto shows a QR code |
| Pair | The phone's camera opens the QR: a page served by Pluto on your network, with a one-time code built into the link |
| Send | Pick photos or files on the phone, or files on the PC to download to the phone; progress on both sides; files land in `Downloads/Pluto` |
| Safety | Pluto listens only while the transfer window is open, only on the local network, with a one-time code that expires in 10 minutes; size limit per file; Windows asks once to allow the firewall rule; the link and code are never logged |
| Done when | Photos from an Android and an iPhone arrive on Windows; a file goes PC → phone; a wrong or old code is refused; nothing listens after the window closes |

Milestone **M-SHARE** (L). This was "LAN mode" in P7 Reach; it moves here.

## P8 — AI (waits for the provider decision: A own key, B local Ollama, A+B, or C Pluto's own)

| ID | Feature |
|---|---|
| FR-28 | Local AI through Ollama |
| FR-29 | Cloud fallback with the user's own key, only when allowed |
| FR-12 | Study companion: explanations from your notes, revision questions, a plan to the exam date |
| FR-15 | Presentation practice: timing per slide (works without AI), practice questions with AI |
| FR-16 | Coding error translator: **held until AI** (owner 2026-12-12), then known-error rules and AI together |
| FR-07 | Prompt improvement with the project's context |
| FR-124 | Ask Pluto: sentence → task, reminder or event (first AI feature) |

Full research, architecture, privacy rules, costs and milestones: [`AI_PLAN.md`](AI_PLAN.md).

## P9 — Online (server, accounts and privacy statement first)

FR-04 referral points (an install that is used for 3 days counts, not a download); FR-122 character
unlocks (today's five stay free for ever, only new characters unlock); FR-10 group project tracker
with opt-in leaderboards ranked by consistency, never hours; FR-33 abuse prevention.

## P10 — Computer use (research only)

FR-30: approved multi-step actions with a confirmation at each step; safety design first.

## Removed or parked (2026-12-12)

| Item | Status | Why |
|---|---|---|
| Old P5d: adaptive tile layout (FR-116), responsive minimise (FR-117) | Removed by the owner | Only rich Time analytics is wanted |
| FR-121 GitHub notifications | Removed by the owner | — |
| FR-120 OS keychain as a separate feature | Merged into FR-13 | The vault key lives in the OS keychain anyway |
| FR-17 QR code scanner | **Parked, recommend dropping** | On a PC, QR codes are rarely scanned; they are shown to phones. Pluto will *show* a QR for phone pairing (FR-123), which needs no scanner. Size is not the issue (a decoder is about 0.2 MB) |

## Milestones

| Milestone | Phase | Size | Needs from the owner |
|---|---|---|---|
| M-UPD | P5c | L | Updater key pair; a yes before each release |
| M-TIME | Time analytics | L | Sign-off of the view list |
| M-DEV1 | P5e | M | — |
| M-VAULT | P5e | L | Approve the threat model |
| M-SHARE | P5f | L | Test with an Android and an iPhone |
| M-AI0 | P8 | S | Pick the AI provider |
| M-ONLINE | P9 | XL | Backend, accounts, privacy statement |
| M-CU | P10 | XL | Safety design |

Sizes: S ≤ 1 day · M 2–4 days · L 1–2 weeks · XL more than 2 weeks.
