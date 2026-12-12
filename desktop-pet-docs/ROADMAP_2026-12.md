# Pluto roadmap, December 2026 (owner's list of 2026-12-12)

The owner listed 24 ideas. This plan keeps the ones that fit Pluto, writes each as a feature request
with what "done" means, and puts them in phases and milestones. Nothing here is built yet. Versions
are not fixed: **no release or version bump without the owner's yes** (CLAUDE.md).

**Order, recommended:** P5c Updates and reliability → P5d Dashboard and Time → P5e Developer
workspace → (P6 Voice, P7 Reach as before) → P8 AI → P9 Online → P10 Computer use.

Why this order: auto-update first, because every later improvement then reaches people without a
reinstall; the Time tab next, because the owner asked for it to be exceptional and it needs no
outside services; the developer workspace after, because it builds on Project Spaces that already
exist. AI waits for the provider decision (unchanged). Referrals, groups and leaderboards need a
server, accounts and abuse protection, so they come last before computer use.

---

## Decision: the credentials question

> "We haven't planned the credentials thing. Should we do it, or does it take extra space and memory?"

**Space and memory are not the issue.** A credential record (name, project, where the value lives,
rotation date) is a few hundred bytes in the database; a hundred of them is under 100 KB. Reading the
OS keychain costs nothing while idle. Even the keychain code would add only a few hundred KB to the app.

**The real cost is risk and responsibility.** The moment Pluto holds secret values it becomes a
target, and one bug (a value in a log, an export, a crash report, the clipboard) leaks someone's
API key. That is why the owner decided on 2026-11-02: values stay in the user's own keys file; Pluto
links the file per project and never stores values.

**Recommendation: do it, in this order, and keep values out of Pluto's database for ever.**

1. **FR-118 Environment templates** (no secrets at all): variable *names* per project and a
   `.env.example` Pluto can write. Safe and useful on day one.
2. **FR-13 Keys file per project** (owner's design): link the file, show names, mask values,
   reveal or copy only on a click, clear the clipboard after 30 s, warn when a name in the template
   is missing from the file.
3. **FR-119 Rotation reminders**: from `# rotate: 2027-03-01` lines in the keys file; the pet
   reminds a week before.
4. **FR-120 OS keychain (optional, later):** only if users ask. Windows Credential Manager / macOS
   Keychain hold the value; Pluto keeps only the entry's name. Needs the threat model (TR-08) and a
   Mac to verify.

Never: a password-manager clone, sync of secrets, or secrets sent to AI or a server.

---

## P5c — Updates and reliability (first)

| ID | Feature | What the user gets | Done when |
|---|---|---|---|
| **FR-27** | Clean shutdown and restart | Windows shuts down or restarts without "Pluto is preventing shutdown"; nothing is lost | Pluto answers the shutdown message, saves the open tracking session, window places and the database, and exits within 1 s; never blocks shutdown; test sends the shutdown message to a running build; macOS: same on power-off |
| **FR-36** | Auto updates | New versions arrive by themselves: "Pluto 0.8.1 is ready. Restart now / Later" | Tauri updater checks GitHub Releases once a day; the update is signed with Pluto's own update key (separate from a code-signing certificate, so **this is not blocked by code signing**); data and settings untouched; a broken or tampered download is refused (test); "Check for updates" in Settings; can be switched off |
| **FR-35** | What's new and feature announcements | After an update the pet says "New in 0.8: …" once; a What's new page lists changes in plain words; a dot on new features until opened | Notes ship inside the update (no server needed); shown once per version; can be turned off; optional later: announcements file on the website, fetched at most daily, opt-in |

Milestone **M-UPD** (L, about 1–2 weeks). Owner action: create the updater key pair and keep the
private key as a GitHub secret (Claude writes the steps). Risk: losing the private key means users
must reinstall once.

## P5d — Dashboard and Time (exceptional, explainable)

**FR-115 Time tab redesign.** Every chart answers one question in a sentence, has "How to read
this" in one line, a table view, and the same colours for the same app everywhere.

| View | Question it answers | Form |
|---|---|---|
| Today in one line | "Where did today go?" | A sentence first: "5h 53m on the computer, 3h 10m focused. Most in VS Code (2h 49m), 40 min more than your usual Friday." Then ranked bars of apps and sites with exact times |
| Day timeline | "When did I work?" | A ribbon from first to last activity, coloured by category, gaps shown as away; hover tells the app and minutes |
| Focus, explained | "How focused was I, and why?" | Focus time, longest unbroken stretch, number of switches, each with what it means; no secret score |
| Week and year heatmap (FR-20) | "Am I consistent?" | GitHub-style squares, darker = more focused time, hover gives the day's total and top app |
| Compared with usual | "Is this normal for me?" | This week vs your 4-week average, per category, arrows with the size of the change |
| Categories | "Work, study or fun?" | User-editable categories for apps and sites (sensible defaults), a stacked bar per day |
| Definitions | "What counts?" | One panel: what is active, idle after N minutes, what is never recorded (titles, paths) |

Done when: each view has a test for its numbers; reduced motion and dark mode work; colours checked
for colour blindness (dataviz validator); owner signs off on Windows.

| ID | Feature | Done when |
|---|---|---|
| **FR-116** | Adaptive tile layout (extends FR-22) | Drag a tile's corner to resize in grid steps; drag to reorder; tiles pack with no holes; layout saved |
| **FR-117** | Responsive minimise | As the window narrows, tiles shrink in proportion and **keep their order**; below a set width they stack in the same order; tested at 5 widths |

Milestones **M-TIME** (L) and **M-LAYOUT** (M).

## P5e — Developer workspace (builds on Project Spaces)

| ID | Feature | Done when |
|---|---|---|
| **FR-14** | Project setup assistant | Per project: setup steps, required software with the version found on this PC (node, python, git…), run commands as copy buttons (Pluto never runs them in this phase) |
| **FR-118** | Environment templates | Variable names per project, write `.env.example`, show which names are missing from the keys file; no values anywhere |
| **FR-13** | Keys file per project | As in the decision above |
| **FR-119** | Rotation reminders | Pet reminds a week before a `# rotate:` date; list of keys due |
| **FR-16a** | Coding error translator, rules first | Paste an error: known errors (top 50 for Node, Python, Rust, Git, npm/pnpm) get cause, fix and a check to confirm; works offline with no AI; AI adds the rest in P8 |
| **FR-121** | GitHub notifications | With the user's token from the keys file (or the GitHub CLI's login): CI passed or failed, review requested, PR merged; the pet reacts; polling at most every 5 min |
| **FR-17** | QR code scanner | From a screen area, an image file or a copied image; decoded on the PC; links shown with their real domain and a warning for look-alikes; never opened by itself. Webcam later |

Milestones **M-DEV1** setup + env templates (M), **M-DEV2** keys file + reminders (L, threat model
first), **M-DEV3** error translator rules + GitHub (L), **M-QR** (M).

## P8 — AI (still waiting for the provider decision: A own key, B local Ollama, A+B, or C Pluto's own)

| ID | Feature | Notes |
|---|---|---|
| FR-28 | Local AI runtime (Ollama) | Private and offline; Pluto checks the PC can run a model before offering it |
| FR-29 | Cloud fallback | Only when the user allows it, with their own key, per request; shows what is sent |
| FR-12 | Study companion | Explain a topic from the user's notes, make revision questions, a study plan up to the exam date |
| FR-15 | Presentation practice | Speaking time per slide and pace work **without AI** (can ship earlier); practice questions need AI |
| FR-16b | Error translator with AI | For errors the rules don't know |
| FR-07 | Prompt improvement | Uses the project's notes and setup as context; shows what context it used |

## P9 — Online (needs a server, accounts, privacy statement; on hold as before)

| ID | Feature | Concerns to settle first |
|---|---|---|
| FR-04 | Referral codes and points | Points for an install that is used for 3 days, not for a download; anti-abuse (FR-33); works without an account? |
| FR-122 | Character unlocks | **Conflict:** the website says all characters are free. Proposal: today's five stay free for ever; only new characters can be unlocked |
| FR-10 | Group project tracker | Shared tasks for a study group; who can see what |
| FR-10b | Leaderboards (with the group tracker) | Opt-in groups only; rank by consistency (days with focus), never by hours, so nobody is pushed to overwork |

## P10 — Computer-use assistant (research only)

FR-30: approved multi-step actions across apps with a confirmation at each step. Highest risk;
needs its own safety design (TR-08) and the AI decision. No dates.

## Left out, and why

- Nothing from the list is dropped, but **webcam QR**, **OS keychain** and **cloud fallback** are
  deliberately last within their phases: they bring permissions and risk for little extra value.

## Milestones at a glance

| Milestone | Phase | Size | Needs from the owner |
|---|---|---|---|
| M-UPD | P5c | L | Updater key pair; a yes before each release |
| M-TIME | P5d | L | Sign-off on the view list above |
| M-LAYOUT | P5d | M | — |
| M-DEV1 | P5e | M | — |
| M-DEV2 | P5e | L | Approve the threat model |
| M-DEV3 | P5e | L | — |
| M-QR | P5e | M | — |
| M-AI0 | P8 | S | Pick the AI provider |
| M-ONLINE | P9 | XL | Backend, accounts, privacy statement |
| M-CU | P10 | XL | Safety design |

Sizes: S ≤ 1 day · M 2–4 days · L 1–2 weeks · XL more than 2 weeks.
