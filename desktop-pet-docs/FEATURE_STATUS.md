# Feature status: what is done, what is not, where we are

*2027-01-02. The published version is 0.7.4; everything added since is in the code, not in a release. One page, checked against the code. When another document disagrees about whether something is built, this page is newer. What to build next and why: `BUSINESS_MODEL.md`. How each thing works: `MASTER_PLAN.md`, `FEATURE_ROADMAP.md`.*

## Where we are

- **Since the evening of 2027-01-02: no new features.** Round R finishes what is built (`handover/README.md`); memory and the clean-up have begun. Then 0.8.0.
- **59 of 101 listed features are built, 5 partly, 18 not started, 19 on hold** (corrected 2027-01-02: the total had missed one built line; sign-in is a new line). On 2027-01-01 the owner put the four small extras on hold; four lines are new (limits, make your own character, leaderboards, Microsoft Store). On 2027-01-02 the owner moved limits to later. The list groups small things, so read it as a map, not as hours of work.
- **"Built" means code with passing tests.** The owner has used the releases and reported bugs, but no phase has been signed off on a real PC against its checklist. That is still true of all of them.
- **The local app (P0 to P5b, P5c, PT, P5e) is done; 4 small extras are on hold (owner 2027-01-01).** Nothing that earns money is built.
- **Now:** release 0.8.0, with everything that is built (owner 2027-01-02). Then M-PROOF, the payment test; Memory and Pro wait for its result. The owner's list of 2026-12-31 is built (`OWNER_LIST_2026-12-31.md`).
- **The same picture for the owner:** the artifact "Pluto plan", made from this page on 2027-01-02.
- **Done by the owner on 2027-01-01:** the update key (public half on `main`), the server's new code and tables. The waitlist is open.
- **Nobody has watched the new parts on a real PC.** The owner's PC has no room to build from source. The way round it: a draft release, whose installer is a small download (0.7.4's is 9 MB).
- **Waiting on the owner:** a yes to the draft 0.8.0 build (owner 2027-01-02: not yet, get things ready first); a payment account, two links and a date for the payment test (`PAID_USE_CASE.md`); what to sell first, after the research of 2027-01-02 (`REVENUE_RESEARCH.md`); pasting the new `pluto-api.js`, because invites work differently now.

## Phases

| Phase | Goal | Built | Partly | Not started | On hold |
|---|---|---|---|---|---|
| **P0** Foundation | Notes, tasks, the pet and time tracking work | 7 | 0 | 0 | 1 |
| **P1** Fix and polish | Everything reported in version 2 works | 5 | 0 | 0 | 0 |
| **P2** Student | A student can plan and track a semester | 7 | 0 | 0 | 1 |
| **P3** Characters | The pet looks alive and can be changed | 7 | 0 | 0 | 0 |
| **P4** Developer and AI tools | Pluto works with a coding assistant | 7 | 0 | 0 | 2 |
| **P4.5** Full screen and tabs | The pet behaves around full-screen apps | 2 | 0 | 0 | 0 |
| **P5** Small features | Quick wins | 5 | 0 | 0 | 0 |
| **P5b** System desk | The computer's controls beside the pet | 7 | 0 | 0 | 0 |
| **PW** Website and numbers | People can find Pluto, and you can count them | 5 | 0 | 0 | 0 |
| **P5c** Updates and reliability | People get fixes without reinstalling | 2 | 2 | 0 | 1 |
| **PM** Memory and Pro | The new end goal, and the first thing people pay for | 0 | 1 | 13 | 1 |
| **PT** Time analytics | A Time tab that explains itself | 1 | 0 | 0 | 0 |
| **P5e** Developer workspace | Project setup without leaking keys | 4 | 0 | 0 | 0 |
| **P5f** Phone to PC | Send a file without a cloud | 0 | 0 | 1 | 0 |
| **P6** Voice | Speak a task or a note | 0 | 0 | 0 | 1 |
| **P7** Reach | More people can use it | 0 | 0 | 0 | 2 |
| **P8** Pluto's own AI (paid plan) | Help from a model, off by default | 0 | 0 | 0 | 9 |
| **P9** Online | Things that need other people | 0 | 2 | 4 | 0 |
| **P10** Computer use | Pluto operates the computer | 0 | 0 | 0 | 1 |
| **All** | | **59** | **5** | **18** | **19** |

## Milestones ahead, in the advised order

Sizes are relative: S, M, L, XL.

| Order | Milestone | Phase | What comes out | Size | Done when | Needs from the owner |
|---|---|---|---|---|---|---|
| 1 | **M-PROOF** | PM | Do people want it enough to pay? No code. Two offers side by side: the plan, and a one-time "Limits" licence (`PAID_USE_CASE.md`) | M | 10 interviews, 5 hand-made client pages, 20 payments for one of the two | Page built (`website/early.html`), closed. Owner: payment account, two links, a date; talk to people |
| 2 | **M-UPD** | P5c | Automatic updates, clean restart, what's new. **Code done** | S left | An installed older version updates itself on Windows and Mac | Key made 2027-01-01 (the two GitHub secrets: owner says done, not checked). Left: two releases |
| 3 | **M-MEM1** | PM | Search your Claude Code and Codex chats; secrets hidden; your assistant can look one up. Free | L | A planted key never reaches the saved copy; a chat from last week is found | Yes to the privacy wording |
| 4 | **M-PRO** | PM | Background monitoring, licence, payments, what happens when it ends | L | Pay, lapse and pay again all work with the internet off in between | Private repository; seller of record; price |
| 5 | **M-WORKLOG** | PM | A client page as PDF or CSV | M | You send one to a real client | Try it for two weeks |
| 6 | **M-RESUME** | PM | Open a project where you left it | M | Works on your two projects for a week | Use it |
| 7 | **M-CHECK** | PM | Chats checked against commits | M | Finds a "done" with no commit, and stays quiet when there is one | None |
| 8 | **M-CHAR** | P3 | Nine reactions and one special for each of the twenty. **Made** | S left | Each has been watched on a real desktop | Watch them |
| 9 | **M-MEM2** | PM | Cursor, OpenCode, Antigravity, files from ChatGPT and Claude | M | One chat from each is found | None |
| 10 | **M-TIME, M-DEV1, M-VAULT** | PT, P5e | Time analytics, project setup, the vault. **Code done** | S left | The checklists in `ROADMAP_2026-12.md` pass on a real PC | Read `VAULT_THREAT_MODEL.md` before putting a real key in |
| 11 | **ON-0, ON-1** | P9 | Invites page; share a character as a file. No sign-in | M | See `ONLINE_PLAN.md` | Server live 2027-01-01. Left: a release, then two real computers |
| Later | M-SHARE, M-AI0, ON-2 and on | P5f, P8, P9 | `ROADMAP_2026-12.md`, `ONLINE_PLAN.md` | | | |

Updates come second because every later fix depends on them: turn them on before the next release, not after.

## Every feature

### P0 Foundation

| Feature | Status |
|---|---|
| Notes with rich text, colours and a note window | Built |
| Tasks, sub-steps, search and labels | Built |
| Meetings and reminders, with a Bin | Built |
| The pet window, bubbles and right-click menu | Built |
| Keyboard shortcuts | Built |
| Time by app and website | Built |
| Privacy panel, export, import, delete | Built |
| Full backup, and a weekly one to a folder you pick | On hold |

### P1 Fix and polish

| Feature | Status |
|---|---|
| The 16 reported issues | Built |
| Month calendar, date presets and repeating tasks | Built |
| Daily routine and progress letters | Built |
| Quiet hours and a limit on notifications | Built |
| Auto-delete of old history | Built |

### P2 Student

| Feature | Status |
|---|---|
| Course page: topics, short notes, exam dates | Built |
| Timetable, with CSV and Excel import | Built |
| Class reminders and exam countdown | Built |
| Focus sessions with a timer by the pet | Built |
| Locked, encrypted diary | Built |
| Whole database encrypted, with a recovery key (Windows) | Built; a new database checked on GitHub's Windows machine, changing an existing one Unverified on a real PC |
| Memory handed back after switching pages (Windows) | Built, Unverified on a real PC |
| Uninstalls counted (Windows installer) | Built, Unverified |
| Encryption and counted uninstalls on a Mac; any Linux version | On hold (owner 2027-01-02) |
| Videos | On hold (owner 2027-01-02); first draft made |
| Admin page in plain words, with Removed, light and dark | Built, Unverified with real numbers |
| Habits, stretch and water reminders | Built |
| Guided tour, quiz and roles | Built |
| "Now strip" beside the pet: task, timer, next deadline | On hold |

### P3 Characters

| Feature | Status |
|---|---|
| Five characters, each with nine reactions | Built |
| Wardrobe: accessories and outfits | Built |
| Import a pet from a folder or ZIP | Built |
| Follow my pointer | Built |
| Twenty new characters, each with nine reactions (unlocked in order, one for each friend you invite) | Built |
| One special animation of its own per character | Built |
| Drag, throw and stroll (stroll off by default) | Built, Unverified |

### P4 Developer and AI tools

| Feature | Status |
|---|---|
| MCP server with 20 tools, each with its own switch | Built |
| Hooks for Claude Code, Codex, Cursor, OpenCode and Antigravity | Built |
| Waiting-chat badge; click goes to its window | Built |
| Approve a command from the pet | Built |
| Reacts to commits, pushes and builds | Built |
| Project Spaces | Built |
| Hours tab in a project | Built |
| Exams and Questions tabs in a project | On hold |
| Windsurf's own hook format | On hold |

### P4.5 Full screen and tabs

| Feature | Status |
|---|---|
| Hides over full-screen apps | Built |
| Tab Tantrum and the open tabs list | Built |

### P5 Small features

| Feature | Status |
|---|---|
| Quick Actions | Built |
| Launch Buddy | Built |
| Calendar from a secret iCal link | Built |
| System resources badge | Built |
| Privacy radar report | Built |

### P5b System desk

| Feature | Status |
|---|---|
| Volume, mic, Wi-Fi, Bluetooth, brightness, power plan | Built |
| Mute key | Built |
| Assistant use: tokens per project | Built |
| Clipboard history | Built |
| Game mode | Built |
| Keep awake | Built |
| Call mode | Built |

### PW Website and numbers

| Feature | Status |
|---|---|
| Website, live | Built |
| Help page inside the app, with search and the contact address, and one on the website | Built; the app's comes with 0.8.0 |
| Anonymous counting server, live | Built |
| Admin dashboard, live | Built |
| Waitlist: on the website, open since 2027-01-01; joining and deleting yourself not tried on the live server yet | Built, Unverified |

### P5c Updates and reliability

| Feature | Status |
|---|---|
| Automatic updates, signed with your own key: key made 2027-01-01, starts with the next release (`UPDATES.md`) | Partly |
| Clean shutdown and restart | Built |
| What's new after an update | Built |
| Signed installers (certificates) | On hold |
| Microsoft Store package (MSIX): built and tested on a CI machine; the owner opens the account and submits it (`MICROSOFT_STORE.md`) | Partly |

### PM Memory and Pro

| Feature | Status |
|---|---|
| Reads Claude Code and Codex logs (token counts only today) | Partly |
| Claude and Codex limits, with a warning before they stop you (paid, owner 2027-01-01; later, not in 0.8.0, owner 2027-01-02) | On hold |
| Make your own character, step by step, inside Pluto (paid, owner 2027-01-01) | Not started |
| Search your AI chats, per project | Not started |
| Hides passwords and keys before anything is kept | Not started |
| Your assistant can look up an old chat | Not started |
| Background monitoring: keeps chats before the tool deletes them | Not started |
| Pro licence that works offline | Not started |
| Payments | Not started |
| Worklog: a client page as PDF or CSV | Not started |
| Resume: open a project where you left it | Not started |
| Said and done: chats checked against git | Not started |
| Cursor, OpenCode, Antigravity; ChatGPT and Claude by file import | Not started |
| Sync between your own computers, encrypted | Not started |
| Team plan | Not started |

### PT Time analytics

| Feature | Status |
|---|---|
| Sentence summary, day timeline, heatmap, compared with usual | Built |

### P5e Developer workspace

| Feature | Status |
|---|---|
| Setup checklist per project | Built |
| Environment templates | Built |
| Encrypted vault for keys | Built |
| Reminders to rotate a key | Built |

### P5f Phone to PC

| Feature | Status |
|---|---|
| File transfer over your own Wi-Fi, paired by QR | Not started |

### P6 Voice

| Feature | Status |
|---|---|
| Dictation on the computer itself (waits for a second developer) | On hold |

### P7 Reach

| Feature | Status |
|---|---|
| Linux | On hold |
| Hindi and Telugu | On hold |

### P8 Pluto's own AI (part of the paid plan)

| Feature | Status |
|---|---|
| A local model on your own computer, or your own key | On hold |
| Ask Pluto: a sentence becomes a task | On hold |
| Summaries, and meeting notes to tasks | On hold |
| Explain my day | On hold |
| Talk to your pet | On hold |
| Quiz from your notes | On hold |
| Error translator | On hold |
| Prompt improvement | On hold |
| Presentation practice | On hold |

### P9 Online

| Feature | Status |
|---|---|
| Invites: server live since 2027-01-01, page in the app built but not in a release yet; never tried together | Partly |
| Sign in with a code by email, optional: server and app built, closed until the owner has a domain and sets the secrets (`SIGN_IN.md`); never tried with real mail | Partly |
| Sharing a character as a file (planned, `ONLINE_PLAN.md`) | Not started |
| Friends and study groups (planned, needs sign-in) | Not started |
| Leaderboards inside a group, by days, off until you switch yours on (needs sign-in) | Not started |
| Group projects (planned, last) | Not started |

### P10 Computer use

| Feature | Status |
|---|---|
| Researched; advised against for now | On hold |

## Decided against

More than one pet at once, and commit dots per project (owner 2026-12-31) · small-in-a-corner pet over full-screen apps (owner 2026-12-03) · weekly report · dashboard tile layout (FR-116, FR-117) · GitHub notifications (FR-121) · QR scanner (parked) · Google sign-in for the calendar · browser extension · other companies' characters.
