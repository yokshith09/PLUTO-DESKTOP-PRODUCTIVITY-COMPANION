# Feature status: what is done, what is not, where we are

*2026-12-30, version 0.7.4. One page, checked against the code. When another document disagrees about whether something is built, this page is newer. What to build next and why: `BUSINESS_MODEL.md`. How each thing works: `MASTER_PLAN.md`, `FEATURE_ROADMAP.md`.*

## Where we are

- **46 of 96 listed features are built, 4 partly, 31 not started, 15 on hold.** The list groups small things, so read it as a map, not as hours of work.
- **"Built" means code with passing tests.** The owner has used the releases and reported bugs, but no phase has been signed off on a real PC against its checklist. That is still true of all of them.
- **The local app (P0 to P5b) is done apart from 8 extras and the twenty characters.** Everything that would earn money or reach more people is not.
- **Now:** between phases. Characters are approved and wait for their animations; the new direction (phase PM) waits for the owner's answers in `BUSINESS_MODEL.md`.
- **Waiting on the owner:** two server steps to open the waitlist (`server/README.md`, "Add the waitlist and invites"). Cloudflare shows `pluto-api` was last deployed 26 days ago, so the form is still closed.

## Phases

| Phase | Goal | Built | Partly | Not started | On hold |
|---|---|---|---|---|---|
| **P0** Foundation | Notes, tasks, the pet and time tracking work | 7 | 0 | 1 | 0 |
| **P1** Fix and polish | Everything reported in version 2 works | 5 | 0 | 0 | 0 |
| **P2** Student | A student can plan and track a semester | 7 | 0 | 1 | 0 |
| **P3** Characters | The pet looks alive and can be changed | 4 | 1 | 3 | 0 |
| **P4** Developer and AI tools | Pluto works with a coding assistant | 6 | 0 | 3 | 0 |
| **P4.5** Full screen and tabs | The pet behaves around full-screen apps | 2 | 0 | 0 | 0 |
| **P5** Small features | Quick wins | 5 | 0 | 0 | 0 |
| **P5b** System desk | The computer's controls beside the pet | 7 | 0 | 0 | 0 |
| **PW** Website and numbers | People can find Pluto, and you can count them | 3 | 1 | 0 | 0 |
| **P5c** Updates and reliability | People get fixes without reinstalling | 0 | 0 | 3 | 1 |
| **PM** Memory and Pro | The new end goal, and the first thing people pay for | 0 | 1 | 12 | 0 |
| **PT** Time analytics | A Time tab that explains itself | 0 | 0 | 1 | 0 |
| **P5e** Developer workspace | Project setup without leaking keys | 0 | 0 | 4 | 0 |
| **P5f** Phone to PC | Send a file without a cloud | 0 | 0 | 1 | 0 |
| **P6** Voice | Speak a task or a note | 0 | 0 | 0 | 1 |
| **P7** Reach | More people can use it | 0 | 0 | 2 | 0 |
| **P8** Pluto's own AI | Help from a model, off by default | 0 | 0 | 0 | 9 |
| **P9** Online | Things that need other people | 0 | 1 | 0 | 3 |
| **P10** Computer use | Pluto operates the computer | 0 | 0 | 0 | 1 |
| **All** | | **46** | **4** | **31** | **15** |

## Milestones ahead, in the advised order

Sizes are relative: S, M, L, XL.

| Order | Milestone | Phase | What comes out | Size | Done when | Needs from the owner |
|---|---|---|---|---|---|---|
| 1 | **M-PROOF** | PM | Do people want it enough to pay? No code | M | 10 interviews, 5 hand-made client pages, 20 founding payments | Talk to people; open the waitlist; a payment account |
| 2 | **M-UPD** | P5c | Automatic updates, clean restart, what's new | L | An installed older version updates itself on Windows and Mac | The update key pair |
| 3 | **M-MEM1** | PM | Search your Claude Code and Codex chats; secrets hidden; your assistant can look one up. Free | L | A planted key never reaches the saved copy; a chat from last week is found | Yes to the privacy wording |
| 4 | **M-PRO** | PM | Background monitoring, licence, payments, what happens when it ends | L | Pay, lapse and pay again all work with the internet off in between | Private repository; seller of record; price |
| 5 | **M-WORKLOG** | PM | A client page as PDF or CSV | M | You send one to a real client | Try it for two weeks |
| 6 | **M-RESUME** | PM | Open a project where you left it | M | Works on your two projects for a week | Use it |
| 7 | **M-CHECK** | PM | Chats checked against commits | M | Finds a "done" with no commit, and stays quiet when there is one | None |
| 8 | **M-CHAR** | P3 | Nine reactions and one special for each of the twenty | XL | Each plays on a real desktop | Pick the first three |
| 9 | **M-MEM2** | PM | Cursor, OpenCode, Antigravity, files from ChatGPT and Claude | M | One chat from each is found | None |
| Later | M-TIME, M-DEV1, M-VAULT, M-SHARE, M-AI0, M-ONLINE | PT, P5e, P5f, P8, P9 | As planned in `ROADMAP_2026-12.md` | | | |

M-CHAR can run beside the others; its first three characters are the reason to share a launch. Updates come second because every later fix depends on them.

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
| Full backup, and a weekly one to a folder you pick | Not started |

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
| Habits, stretch and water reminders | Built |
| Guided tour, quiz and roles | Built |
| "Now strip" beside the pet: task, timer, next deadline | Not started |

### P3 Characters

| Feature | Status |
|---|---|
| Five characters, each with nine reactions | Built |
| Wardrobe: accessories and outfits | Built |
| Import a pet from a folder or ZIP | Built |
| Follow my pointer | Built |
| Twenty new characters: designed and approved, none moves yet | Partly |
| One special animation of its own per character | Not started |
| Drag, throw and wander | Not started |
| More than one pet at once | Not started |

### P4 Developer and AI tools

| Feature | Status |
|---|---|
| MCP server with 20 tools, each with its own switch | Built |
| Hooks for Claude Code, Codex, Cursor, OpenCode and Antigravity | Built |
| Waiting-chat badge; click goes to its window | Built |
| Approve a command from the pet | Built |
| Reacts to commits, pushes and builds | Built |
| Project Spaces | Built |
| Commit dots per project | Not started |
| Exams, Questions and Hours tabs in a project | Not started |
| Windsurf's own hook format | Not started |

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
| Anonymous counting server, live | Built |
| Admin dashboard, live | Built |
| Waitlist: on the website, closed until two server steps are done | Partly |

### P5c Updates and reliability

| Feature | Status |
|---|---|
| Automatic updates, signed with your own key | Not started |
| Clean shutdown and restart | Not started |
| What's new after an update | Not started |
| Signed installers (certificates) | On hold |

### PM Memory and Pro

| Feature | Status |
|---|---|
| Reads Claude Code and Codex logs (token counts only today) | Partly |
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
| Sentence summary, day timeline, heatmap, compared with usual | Not started |

### P5e Developer workspace

| Feature | Status |
|---|---|
| Setup checklist per project | Not started |
| Environment templates | Not started |
| Encrypted vault for keys | Not started |
| Reminders to rotate a key | Not started |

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
| Linux | Not started |
| Hindi and Telugu | Not started |

### P8 Pluto's own AI

| Feature | Status |
|---|---|
| A local model, or your own key | On hold |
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
| Invites: server built, not deployed; no page in the app | Partly |
| Friends and study groups | On hold |
| Group projects | On hold |
| Sharing characters | On hold |

### P10 Computer use

| Feature | Status |
|---|---|
| Researched; advised against for now | On hold |

## Decided against

Small-in-a-corner pet over full-screen apps (owner 2026-12-03) · weekly report · dashboard tile layout (FR-116, FR-117) · GitHub notifications (FR-121) · QR scanner (parked) · Google sign-in for the calendar · browser extension · other companies' characters.
