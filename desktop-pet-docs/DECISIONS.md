# Pluto — Decisions

One place to see what was decided, by whom, and what is still open. Long reasoning stays where it already lives:

- Architecture decisions ADR-001 … ADR-019: [`docs/01-build-principles/07-architecture-decisions.md`](docs/01-build-principles/07-architecture-decisions.md)
- V-2 RAM metric: [`docs/05-backend/adr-020-ram-metric-v2.md`](docs/05-backend/adr-020-ram-metric-v2.md) (ADR-020; was wrongly numbered ADR-001)
- Product decisions D-1 … D-10: [PRD §9](docs/02-prd/PRD.md) and amendments in PRD §12

**Source tags:** *Owner* = said by the project owner in chat; *Doc* = written in a locked document; *Claude* = proposed by Claude and accepted by silence or not yet reviewed.

---

## 1. Open decisions

### Open since 2026-10-13 (roadmap redesign)

| # | Question | Why it matters |
|---|----------|-----------------|
| U12 | Which AI provider for M5 (writing/prompt assistant)? Claude via the Anthropic API is the default fit for this stack; OpenAI or a local model are alternatives. Also: is there a free/local fallback for someone without an API key, and should the key live in the OS keychain (same mechanism M10/MCP will need)? | **Blocks M5 from starting at all** — the provider interface, the settings UI and the "this sends text to the provider" notice all depend on the answer. Nothing else in the new roadmap is blocked on it. |
| U13 | Old M5 "Developer reactions" (git/build awareness, now M12) is not on the owner's 2026-10-13 feature list. Still wanted, just lower priority, or dropped? | Decides whether M12 stays in the roadmap or is retired like the global-search and Progress-card items in §4.7 of PROJECT_STATUS. Nothing is deleted yet — it is kept, flagged, at the end of the order. |
| U14 | The owner's 2026-10-13 list orders Voice (now M9) ahead of MCP (now M10). This changes part of **ADR-015**, which locked Developer → MCP → Voice. Confirm the new order (Quick Actions → Writing assistant → Reminders/pet → Meeting-to-action → Focus & wellbeing → Voice → MCP → Privacy-radar report → Developer → Character), or say if ADR-015's order should stand instead. | ADR-015 is a locked architecture decision; this session changed its practical effect without a new ADR entry. The roadmap now reflects the owner's explicit new list, but the ADR document itself is unchanged — flagging this so the discrepancy is never silently resolved either way. |
| U15 | Item 9, Privacy radar, is scheduled with two parts: capture rides with **M3** (shares the browser-extension groundwork), the report is its own milestone **M11**, later in the order. If the owner wants both shipped together, M11 folds back into M3. | Pure scheduling; doesn't change what gets built, only when the report UI appears relative to Voice/MCP. |
| U16 | **Privacy radar (M3 capture / M11 report): how can Pluto see third-party requests with no browser extension?** The address bar shows only the page, not what it loads. Options: (a) allow an extension just for this feature; (b) Windows-only DNS event tracing (needs administrator rights; no macOS equivalent); (c) a local proxy the browser is pointed at (invasive, breaks HTTPS inspection, not recommended); (d) drop "third-party requests" and make the radar about *sites you visit* (categories, time, known-tracker sites you visited) with honest wording. | Decides whether M11 is buildable as written. Recommendation: (d) now, (a) later only if you want real tracker detection. **Taken provisionally 2026-10-18** (owner said "complete M3"): option d. Core helper and the Time › Sites Privacy radar panel are built (2026-10-18; owner: "no need to track requests"). **Confirmed by the owner 2026-11-30 ("build d").** |
| U17 | **AI assistant notifications** (owner request 2026-10-14; plan in `docs/features/AN-assistant-notifications.md`): may Pluto edit `~/.claude/settings.json` to install the hooks (with a backup and one-click undo), or only show a snippet to paste? | Recommendation: guided install with backup, off until the owner clicks. Editing another tool's config is the riskiest step of the feature. |
| U18 | Notifications: show a short preview of Claude's last message, or only "Finished in <project>"? | Recommendation: off by default. A preview can contain private code or secrets, and it is shown on the lock screen. |
| U19 | The hook helper (`pluto-hook`) must ship as a signed sidecar next to Pluto. | Blocked on signing certificates (already outstanding). Until then it works from a dev build only. |
| U20 | Should "needs your input" break through quiet hours? | Default: no, to match the quiet-hours promise. Changing it means a blocked agent waits until morning. |
| U21 | Should existing reminders adopt the same quiet hours and policy (M6.2)? | Recommendation: yes, one policy for every notification. |
| U22 | Claude Code on the web / cloud sessions cannot reach a local pipe. Accept "local sessions only"? | Documented as unsupported; no workaround without a network service, which ADR-010 rejects. |
| U17 | **Answered 2026-10-18 by owner: auto-edit.** Pluto edits `~/.claude/settings.json` itself (adds its hook entries, keeps everything else, writes a backup first, and offers one-click removal). | Plan AN-07 updated accordingly. Snippet-only mode is no longer planned. |
| U18 | Message preview (Claude's last message) | Still open. Default when built: off. |
| U20 | **Answered 2026-10-18 by owner, partly:** in quiet mode (manual or scheduled) assistant events show a small bubble above the pet, with no sound and no OS toast. This overrides the earlier default of "breaks through quiet hours: no". | Conflicts with ROADMAP M6.2 ("no bubbles inside quiet hours"). M6.2 must be amended in the same change, or the owner confirms the conflict. |
| U23 | Notification channel: is the pet bubble the primary channel, with the OS toast optional (off by default)? | Assumed yes from the owner's wording ("a small bubble above the pet"). Confirm before AN-05. |

None of these block the roadmap document itself, already updated in `ROADMAP.md`. They block the *code* for M5, M9/M10's relative order, and M12's fate.

### Resolved on 2026-10-11 (owner)

### Resolved on 2026-10-11 (owner)

| # | Question | Answer | What was done |
|---|----------|--------|---------------|
| U1 | First release name | **v0.1.0** for M1; **v1.0.0** stays for the full Phase 1 | Roadmap; version bump happens at release time |
| U2 | Post-v1 order | **As locked:** Developer → MCP → Voice (ADR-015) | Roadmap unchanged |
| U3 | Where Daily Logs history lives | **On the Time page, short** | "Daily log" list on the Time page |
| U4 | Progress card | **Do not create one** | R1-70's yesterday/today summary dropped |
| U5 | Autosave and delete rules | **Update the PRD to match the code** | PRD v1.5: 500 ms; Bin + Undo |
| U6 | Merge PR #1 | **Merge now; build in one branch** | PR #1 merged as `3cdaa9e`; work continues on the one designated branch via new PRs to `main` |
| U7 | Repo rename | **Update the remote** | Done in docs; this cloud session's git proxy only allows the old name, so you must run the `git remote set-url` command in PROJECT_STATUS R7 on your PC |
| U8 | Two documents called ADR-001 | "Do something" (not understood) | Claude renamed the RAM one to **ADR-020** (file, heading and references) |
| U9 | Week calendar | **Next 7 days** | Calendar starts today |
| U10 | Task search | "Leave to M1" — read as **include it in M1** | Search box on the Tasks page. If you meant "leave it out", delete that box |
| U11 | Autostart | **Build before the first version** | F0-09 built |

## 2. Decisions made

### Owner decisions (from chat)

- **2026-10-22 (owner), character pipeline:** a limited first release of personal characters (few states from one photo, honestly labelled) is fine. **Peekoo** is the reference competitor. Face motion is not faces-only (can be the full image) and is built after the character studio has more characters. **GPU usage: no**, so GPU-based and generative models are out; CPU-only local deformation only. Open-source tools preferred; check each version's licence.
- **2026-10-22 (owner), Emote and Reactions System (FR-40):** define the features and finish the documents first; do not build yet. Eight emotes specified in `docs/character/EMOTE_FEATURE_SPECS.md` (all Planned). Open: D-EMOTE-ORDER, D-EMOTE-MILESTONE, D-EMOTE-DOUBLECLICK, D-EMOTE-ART, D-EMOTE-MASTER.
- **2026-10-22 (owner), emote decisions:** FM-8b order approved; `pet.emotes_enabled` default on (the character studio will later define look, behaviour and abilities); double-click keeps hiding the main window; milestones planned by Claude (EM-06: 10th/50th/100th then every 100th task, 7 and 30 day streaks, once each, shared cooldown and daily cap, off by default); bear back and three-quarter art to be built (done, Unverified); Rive trial to be run (blocked: needs a `.riv` authored in the Rive editor); detailed feature docs wait until the character system is consistent and final.
- **2026-10-22 (owner), back-turn shake scope:** only built-in characters (bear, Mochi, Pip, Bolt, Ghosty) get drawn back and three-quarter views and the back-turn shake. Personal-photo characters (CH-05, CH-06) never get it; the emote falls back honestly (no fake mirrored back).

- **2026-10-21 (owner), character pipeline (FR-39):** D-UPLOAD **allowed** (personal photos may be uploaded; consent text and local-first processing required). D-FORMAT **approved** as a starting point; the owner says the format will be found by trial and error. D-RIVE **yes, run the one-character trial**. D-CHARS: the owner will supply reference images and Claude designs the built-in characters. Source: `docs/archive/CHARACTER_PIPELINE_RESEARCH.md` §10.
- **2026-10-21 (owner), order of work:** define and complete **all local features and characters first** (including personalised human characters and several built-in characters). **Cloud and AI integration come after**, and the V2 issues the owner will list are fixed before new features.

- **2026-10-19 (owner):** keep all existing features and add the new ones. Keyboard shortcuts are **off by default**; users enable them with a button (FR-37; default for existing installs to be confirmed, D-SHORTCUT-DEFAULT). Keep one Git branch, `main`; the other branch is removed. Code signing **on hold**. Meetings does not make sense to the owner; the owner will define the problem and asked to be asked about it next time Meetings comes up (FR-38, D-MEETINGS). Shortcuts off by default "in the coming versions" (FR-37). Source version stays 0.2.0 (D-VERSION, owner: "leave it"); tag `v2.0.0` is the owner's label. Only the feature document and current-state docs for now.

| Date | Decision | Where it shows |
|------|----------|----------------|
| 2026-10-03 | PRD §9 D-1 … D-10 approved; documents D0–D7 locked | PRD, `desktop-pet-docs/README.md` |
| 2026-10-12 | Four characters (Mochi, Pip, Bolt, Ghosty) designed early, pulled forward from Phase 7; Ember, Sprout and Byte dropped. Bear first. | Character page (preview) |
| 2026-10-12 | Mac parity (owner: "bring mac and windows features to parity"): app tracking via `NSWorkspace.frontmostApplication` looked at every 1 s (exception to ADR-009: the activation notification needs a run loop); sites via AppleScript for Chrome-family browsers only. Safari skipped because private windows can't be detected (privacy over coverage). Signing will need the `com.apple.security.automation.apple-events` entitlement | `src-tauri/src/tracking.rs`, `src-tauri/src/sites.rs`, `src-tauri/Info.plist` |
| 2026-10-13 | **No browser extension, ever, for this** (owner: "we will allow users to give permissions to our pet and it does it all"). Open tabs built the same way as site time: Windows UI Automation (tab strip titles for every tab; domain only for the tab actually showing — a background tab isn't rendered, so there's nothing to read), macOS AppleScript (every tab's URL directly, no switching, for the same Chrome-family browsers as site time). Close-tab the same way: invoke the tab's own close button (Windows) or `close tab` (macOS AppleScript). Nothing stored; read fresh each time the panel is open. Replaces the planned Chrome/Edge extension + native-messaging bridge for this feature (ROADMAP M3's extension line removed) | `crates/pluto-core/src/sites.rs` (`OpenTab`), `src-tauri/src/tabs.rs`, `src/features/time/OpenTabsPanel.tsx` |
| 2026-10-12 | Website time: **address bar first** (no extension), behind its own switch `tracking.sites` (off by default, needs `tracking.apps`). Domain only; the full address is in memory for a moment, then dropped. Private windows skipped (Edge/Firefox by title, Chrome/Brave by the Incognito/Private button, English only); a window that can't be read records nothing. 2 s polling while a browser is in front (exception to ADR-009: no OS event for address changes). Extension later only if the open-tabs feature is wanted; its bridge would be **native messaging** (owner) | `crates/pluto-core/src/sites.rs`, `src-tauri/src/sites.rs` |
| 2026-10-12 | Typing reaction approved: count key presses only (never which key), off by default with its own switch, nothing stored or sent; macOS needs Input Monitoring | `pet.typing`, `src-tauri/src/typing.rs`, `src/pet/typing.ts` |
| 2026-10-12 | Typing sequence: laptop out of the pocket → types → stops 3 s after the last key and looks at you → puts it away after 20 s. Owner asked to wait "until the text box is open"; approved 2026-10-12: Windows text-caret check (`GetGUIThreadInfo`), macOS Accessibility role check; 20 s wait only where the OS can't tell | Character page, pet |
| 2026-10-03 | Global search removed from v1 (ADR-017) | Architecture decisions |
| 2026-10-03 | Phase order: Developer → MCP → Voice (ADR-015); CI status after MCP (ADR-016) | Architecture decisions |
| 2026-10-04 | Windows is developed and tested on the owner's PC; macOS and Windows are built by GitHub Actions and sent for testing | CI |
| 2026-10-04 | V-2 RAM is gated on **private working set**, not private bytes (ADR-020) | `05-backend/adr-020-ram-metric-v2.md` |
| 2026-10-04 | The UI must look polished and professional, structured tiles, not a "kids" UI | `src/index.css`, dashboard |
| 2026-10-04 | App window opens maximized | `tauri.conf.json` |
| 2026-10-04 | Reminders live inside Today (one agenda) | Today overview |
| 2026-10-04 | Today and Overview merged into one **Today overview** page; it is the landing page | `App.tsx` |
| 2026-10-04 | Sidebar: Today overview, Time, Notes, Character, MCP; Library (Archive, Bin); Settings. Labels live inside Notes, not the sidebar | `Sidebar.tsx` |
| 2026-10-04 | Notes tab order: Today, This-week calendar, Pinned (distinct row), All notes. Search, New note and Ctrl/⌘ K/N only on Notes | `NotesPage.tsx` |
| 2026-10-04 | Bin (30 days) and plain notes search added (reverses part of ADR-017) | PRD amendment v1.4 |
| 2026-10-04 | App and site time tracking pulled forward from Phase 2: **opt-in, off by default, domain-only (no URLs or titles), local, deletable** (ADR-019) | Architecture decisions |
| 2026-10-04 | Time = "where my time went": per-app time, browser sites, click for active spans, with period, category and app/site filters; no calendar, no log | `TimePage.tsx` |
| 2026-10-04 | Today agenda shows time, tasks, reminders; calendar events arrive with MCP (Phase 5) | Roadmap M10 (renumbered 2026-10-13; was M6) |
| 2026-10-13 | Milestone roadmap redesigned around the owner's new core-features list: added M4 Quick Actions, M5 Writing/prompt assistant, M7 Meeting-to-action (AI), M8 Focus & wellbeing, M11 Privacy-radar report; renumbered old M4→M6, M5→M12, M6→M10, M6b→M10b, M7→M9, M8→M13. See open questions U12–U15 above. | `ROADMAP.md` §2 and the new M4–M13 sections |
| 2026-10-05 | Remove Progress tile and "Coming up"; Links in their own card; total time in a large tile with Apps and Websites under it | `TodayOverviewPage.tsx` |
| 2026-10-05 | Today tasks are editable: priority, deadline, reminder | `TaskEditor.tsx` |
| 2026-10-05 | Overview tiles can be dragged and the order is remembered; Overview page is "fine" | `MovableTiles.tsx` |
| 2026-10-05 | Notes next, then continue in order | This roadmap |
| 2026-10-11 | **P0 = Notes and daily work management is the first release.** Later: browser tracking, desktop companion, voice, MCP, developer reactions, characters | `ROADMAP.md` |
| 2026-10-12 | Next release only after Phase 2 (M2 + M3) is complete; no version bumps until then | Owner, after testing 0.1.3 |
| 2026-10-12 | First run (F1-26): one welcome screen, start empty (no sample data), pet on by default; tracking and login off until chosen | Owner chose the recommended options |
| 2026-10-12 | Global `Mod+Shift+T` and the quick-add popup (F1-24) removed | Owner: "remove the shortcut ctrl+shift+T completely" |
| 2026-10-11 | U1–U11 answered (table above): v0.1.0 for M1, ADR-015 order kept, Time page history, no Progress card, PRD v1.5, merge PR #1, next-7-days calendar, autostart before release | PRD, `ROADMAP.md`, code |

### Technical decisions made by Claude (open to review)

| Date | Decision | Reason |
|------|----------|--------|
| 2026-10-04 | Use ts-rs 11 to generate TypeScript types from Rust; CI fails if they are stale | One source of truth for IPC types |
| 2026-10-04 | In-memory mock shell (`src/ipc/mock.ts`) for design work in a browser | Fast UI iteration without the desktop shell |
| 2026-10-04 | Use the official single-instance plugin, not a lock file | The hand-rolled version was unreliable |
| 2026-10-04 | Opener plugin with narrow permissions; the UI calls our own `open_url`, which only allows http, https and mailto | Limits what a pasted link can do |
| 2026-10-04 | Tracking idle check: one 60 s timer only while a session is open and tracking is on; 5 min idle threshold (ADR-019 exception to ADR-009) | No OS event exists for "no input" |
| 2026-10-05 | A reminder created from the task editor is a normal reminder with the task's title, not linked to the task | No schema change |
| 2026-10-05 | `@dnd-kit` for tile drag, for keyboard support | Native drag has no keyboard path |
| 2026-10-05 | Overview tiles share one height so dragging leaves no gaps | Mixed heights left empty holes |
| 2026-10-11 | Export is a plain JSON dump of every table by column name; import inserts the same way, in one transaction, and recomputes label `name_folded` | New tables are covered without a second list to maintain; a bad row undoes everything |
| 2026-10-11 | The export/import file dialogs are opened by Rust (dialog plugin), never by the webview | The webview never holds or supplies a file path |
| 2026-10-11 | Delete all lifts the append-only triggers inside one transaction, wipes every table, puts the triggers back, then runs `VACUUM` | Keeps the "history is append-only" rule everywhere else, and removes deleted text from the file |
| 2026-10-11 | Autostart: the OS login item is the truth; if it disagrees with the setting at startup, the setting changes. The main window is created hidden and shown unless `--hidden` | A removed login item can't leave the switch lying |
| 2026-10-11 | Windows installer uses `embedBootstrapper` for WebView2 | Works on a clean PC without a separate download step for most systems |
| 2026-10-11 | A day's log is exported by copying Markdown to the clipboard | No file dialog needed for a short text; a save-to-file option can follow |
| 2026-10-11 | Tasks got their own sidebar page ("Tasks") between Today overview and Time | R1-27 needs the five views somewhere; the owner approved the sidebar order earlier but not this addition: tell Claude if you want it elsewhere |
| 2026-10-11 | Coverage floors: core ≥ 90% lines (measured 97%), frontend lines 80 / branches 70 / functions 55 (measured 88 / 80 / 65) | Catches large drops without failing on small ones |
| 2026-10-11 | The pet (F1-22) was built before M2 starts because the owner reported its absence as a v0.1 bug | Owner request after testing v0.1.0 |
| 2026-10-11 | Pet window: one transparent window that grows to show the hover card toward the free side of the screen, instead of a second card window | One webview; the pet never jumps |
| 2026-10-11 | Pet animations use CSS transforms only (breathe, blink, wave, hop); no JS animation loop. R1-65 (~0 idle CPU) is not measured yet (risk R9) | Cheapest animation the webview offers |
| 2026-10-11 | Click vs double-click on the pet: a click waits 260 ms; a second click inside that window hides Pluto instead | Owner asked for click = open, double-click = close |
| 2026-10-11 | Pet right-click menu is a native OS menu (Tauri `popup_menu`), not an HTML menu | A transparent 128 px window cannot fit an HTML menu |
| 2026-10-11 | Global shortcuts `Mod+Shift+L` (Pluto), `N` (note), `T` (task), `P` (pet). A key already taken by another app is skipped with a log warning, not an error | Owner asked for pet shortcuts; startup must not fail over a key clash |
| 2026-10-11 | Main window opens at 1180×760, centred, not maximized; the window-state plugin remembers size, position and maximized state (not the pet) | Owner: "open halfway, full screen only when I choose" |
| 2026-10-11 | Any task can be deleted. An unfinished task is cancelled first (so history records it), then deleted; two-step "Delete?" confirm on rows | Owner asked for delete on every task; core only deletes finished tasks |
| 2026-10-11 | Colour pass: darker dark-mode canvas, raised cards with a 1px border and top-edge highlight, stronger muted text; one accent colour | Owner said the colours were confusing; follows the 60-30-10 / subtle-border rules |
| 2026-10-11 | Bear stays a drawn SVG ("soft 3D": shading, rim light, contact shadows), not real 3D. Owner chose it over three.js | Real 3D needs an artist-made model and keeps the GPU busy; an artist Rive/Lottie file can replace the SVG later |
| 2026-10-11 | Pet reactions are one table of event → pose, bubble, duration, priority (`src/pet/reactions.ts`); at most 3 wait, highest priority first | Owner: "lot more to come" — new moments must be one line each |
| 2026-10-11 | ~~"Overdue" reaction noticed by the pet once a minute~~ **Removed in 0.1.3** (owner) | Owner did not want it |
| 2026-10-11 | The bear sleeps after 15 minutes with no activity (hover, click, any Pluto event, tracked app time), not by the clock | Owner works late; clock-based sleep looked like "always asleep". With tracking off, only Pluto activity keeps it awake |
| 2026-10-11 | Speech bubbles grow the pet window the same way the hover card does, and never take focus | A bubble must not interrupt typing in another app |
| 2026-10-11 | Scrollbars are invisible until the pointer is over the scrolling area | Owner asked for no visible scrollbars; hiding them fully would remove the only hint that a list scrolls |
| 2026-10-12 | A due reminder is shown four ways: system notification, taskbar flash, pet bell (15 s), in-app alert with Done / Snooze | The system notification can be swallowed silently (Do not disturb, notifications off) and the plugin never reports it |
| 2026-10-12 | Dragging the pet with its card open moves the grown window; the shell computes the pet's new square from how far the window moved | Resizing the window at the start of a drag cancels the drag on Windows |
| 2026-10-12 | Meetings save themselves 600 ms after the last change (like notes); a new meeting is created the first time it has a title | No Save button to forget; matches notes |
| 2026-10-12 | Decisions and action items keep their ids across saves, and the UI makes the id for a new item | A converted action item stays linked to its task when the list is edited or reordered, and the page never has to match rows up after a save |
| 2026-10-12 | Converting an action item: task planned date stays empty (it shows under All/Upcoming by due date, not Today) | R1-34 sets title, project, due and description only |
| 2026-10-12 | Meetings page is `Mod+5`; `Mod+4` stays Time | The UI brief puts Meetings at `Mod+4`, but Time already owns it and the owner uses it |
| 2026-10-12 | Today shows only "Yesterday: X of Y done · N still open" from R1-70; a click opens Tasks filtered to those tasks. Meeting follow-ups and pinned notes are not on Today | Owner chose only this |
| 2026-10-12 | Two global shortcuts are changeable (open/hide Pluto, new note); the pet's stays fixed. A combination needs Ctrl/⌘ or Alt plus a letter, digit or F-key, checked in the core and in the UI | Matches the existing settings keys; Shift-only combos would steal typing |
| 2026-10-12 | Log level changes apply immediately (reloadable filter), no restart | Debug logging is most useful right when a problem is happening |
| 2026-10-12 | Reset settings resets settings only, not data or layout preferences | "Reset" next to a Delete-all button must not be a second delete |
| 2026-10-12 | End-to-end tests drive the real binary with WebDriver (tauri-driver + selenium-webdriver, Node's own test runner) on Windows; macOS gets a launch smoke test only | Tauri's WebDriver works on Windows and Linux, not macOS; one small dependency, no new test framework |
| 2026-10-12 | `PLUTO_DATA_DIR` overrides where data and logs live | Tests (and anyone running a second copy) must never touch real data |

### Documented conflicts (code differs from a locked document)

| Document says | Code does | Resolution |
|---------------|-----------|------------|
| UI brief §8: `Mod+4` Meetings, `Mod+5` Daily Logs, global `Mod+Shift+T` quick-add | `Mod+4` Time, `Mod+5` Meetings, no `Mod+Shift+T` | Owner removed `Mod+Shift+T`; Time kept `Mod+4` |
| R1-02 autosave after 800 ms | 500 ms | U5 |
| R1-05 no trash, 5 s undo | 30-day Bin, undo toast | Owner addition; PRD amended in v1.4; U5 for the rest |
| R1-09 label list in the sidebar | Label chips on Notes | Owner decision 2026-10-04 |
| D-9 home = Today + Dashboard | Home = Today overview | PRD amendment v1.4 |
| R1-46, R1-84 hide activity and tracking until Phase 2 | Shown when tracking is on | PRD amendment v1.4 |

## 2026-10-22 — Owner decisions after testing v2.0.0 (source 0.2.0)

Source: the owner's V2 testing message. Issues are logged in `docs/V2_ISSUES.md`; specs are FR-41..FR-58 in `docs/features/FR-v2-features.md`.

| Decision | Detail |
|----------|--------|
| **Student-first positioning: APPROVED** | Students first, developers second, everyone else third. Milestone ids are kept; only the delivery order changes (see ROADMAP.md "Delivery order"). Supersedes the "proposed" note. |
| Backend: YES (closes D-BACKEND) | Needs a written privacy statement first: Pluto stays local-first, and nothing leaves the PC unless the owner of the data opts in. |
| Gallery: YES | Static catalog first (FR-56). |
| Rive dropped; sprite characters | Packs follow the OpenPets/Codex sprite-sheet layout (FR-50). Rive trial closed as not pursued. |
| Character Studio like OpenPets | Spec: `docs/character/CHARACTER_STUDIO_SPEC.md`. |
| Plugins downloadable from the website | `.plutoplugin`, permission prompt, sandbox (FR-55). Code signing is on hold. |
| Linux build: YES | AppImage and .deb (FR-57). Unverified until run on Linux. |
| Local MCP server: YES | Connects only to applications on this PC; shape proposed in D-MCP-SHAPE (stdio + local socket, no open port). |
| Pet window shortcuts editable, default OFF | FR-48. |
| Project Spaces: opt-in, default OFF | Setting adds a left-menu item (FR-53). |
| Developer reactions (M12): confirmed | Comes after the student pack. |
| Personal-photo characters: HOLD | Owner will say when. |
| Code signing: HOLD | Plugins and installers show an unsigned warning until then. |
| Quiz from notes | Waits for AI integration (M5). |
| Guide with a skip option | Credits "Built by QUORBIT TECHNOLOGIES" (FR-51). |

Still open: Q1-Q6 in `docs/V2_ISSUES.md`, D-SIZE (sprite cell size), D-MCP-SHAPE, D-PLUGIN-MODEL, D-LICENCE, AI provider.

## 2026-10-22 (later) — Owner answers Q2, Q3, Q6; auto-chosen items

| Decision | Detail |
|---|---|
| Backend: not now | Stay local-only. A written privacy statement comes first, when the backend is actually built. |
| Q2 (reverses V2-03) | Notifications **do** show above the pet, and emote speech bubbles too. V2-03 becomes "make the pop-ups above the pet work properly", not "remove them". |
| Q3 auto-delete | Applies to Time/activity history and completed tasks: data the user no longer needs after the days pass. Notes, meetings and open tasks are not auto-deleted. Deletion still goes to the Bin first. |
| Q6 | Yes: tasks converted from meeting action items appear on Today, labelled with the meeting name. |
| D-SIZE (auto-chosen) | 192×208 cells, 8×9 atlas: keeps compatibility with the hatch-pet/OpenPets layout. Revisit only if a real OpenPets pack proves different. |
| D-LICENCE (auto-chosen) | Built-in pack art: CC BY 4.0 (share and remix with credit to QUORBIT TECHNOLOGIES). Owner may change before the gallery opens. |
| AI provider (auto-chosen) | Local first: Ollama (MIT licence, runs on the PC, no account, nothing leaves the machine). A bring-your-own cloud key can be added later as opt-in. Note: no GPU is assumed, so small models only and slower answers. |
| D-MCP-SHAPE, D-PLUGIN-MODEL | **HOLD** (owner). |
| Sprite rows | All 9 rows now have drawn art; `running-left` is the right-facing art mirrored and re-lit (standard sprite practice). |

Still open: Q1 (toast stack vs bell), Q4 ("tabs opened"), Q5 (confirm the V2-01 link plan).

## 2026-10-22 (evening) — Owner answers Q1, Q4, Q5; AI on hold; OpenPets research

| Decision | Detail |
|---|---|
| Q2 confirmed | Notifications and emote bubbles above the pet stay and are fixed (FR-43). |
| AI provider: HOLD | Supersedes the auto-choice (Ollama) above. M5 and quiz-from-notes stay blocked. |
| Q1: toast stack | Bottom-right stack, auto-dismiss, action button (FR-41). No bell. |
| Q5: V2-01 plan confirmed | "Open note" on the task, "Linked tasks" in the note, "Create note from task" (FR-42). |
| Q4: browser tabs on the dashboard | Show the tabs open in the user's browsers, switch to one, close one, all from the dashboard. **Constraint:** no browser extension (locked). Proposed method: Windows UI Automation reads the tab strip of Chrome, Edge and Firefox, selects and closes tabs through the accessibility tree. Off by default, local only, titles never stored. Risk: breaks when a browser changes its UI; macOS/Linux need separate work. Needs a spike before it is promised. |
| Pack file format | OpenPets research (below) shows `spritesheet.webp` is the standard; packs now ship `spritesheet.webp` (and a PNG preview), and `pet.json` points at the WebP. |

Still open: none of Q1-Q7 except the Q4 spike result.

## 2026-10-22 (night) — Master plan; OpenPets source research

- `MASTER_PLAN.md` is the single plan: phases P0-P7, milestones, every feature with "done when". All owner questions Q1-Q6 are closed.
- OpenPets researched from its source (OpenPetsHQ/openpets 4.1.0, MIT): `docs/competitors/OPENPETS_RESEARCH_2026-10-22.md`. Their site does not resolve from our build environment.
- Packs: `pet.json` now holds only the four OpenPets fields; our own details moved to `pluto.json` so strict importers do not reject unknown keys.
- New features: FR-59 cursor gaze rows, FR-60 drag-and-throw and wander, FR-61 rename links (V2-16). Accessories (FR-49) will use the OpenPets `wardrobe` format; emotes export as OpenPets `activities`.

## 2026-10-22 (late) — Owner: all OpenPets features in Pluto

- Every OpenPets feature is planned: FR-59…FR-82, specs in `docs/features/FR-openpets-parity.md`, mapping table in `MASTER_PLAN.md`.
- Features needing on-hold decisions stay on hold: talk-to-pet AI (FR-75), coding-agent MCP (FR-76), plugin SDK (FR-77), AI Pet Studio (FR-80).
- Because plugins are on hold, OpenPets' plugin features (wellbeing, timer, fun pack, launcher, system badge) are built **into** Pluto.
- Not copied: Spotify Buddy, Higgsfield Watch (low value). Electron not adopted (Tauri stays).
- FR-49 accessories → FR-64 wardrobe; FR-49a → FR-62; FR-09 merged into FR-72.
- Open for the owner: hosting for the gallery (FR-66), first extra languages (FR-79).

## 2026-10-22 (final) — Planning closed; role profiles; cleanup

- Gallery hosting: **GitHub Pages** (static, no server, no accounts). First extra languages: **Hindi and Telugu**.
- **Role profiles (FR-83):** first run asks Student / Developer / Student who codes / General; each role sets which features start on or off; users can turn anything on; privacy features stay off for every role. Matrix in `docs/features/FR-83-role-profiles.md`.
- **Planning is closed.** Next phase is building only, in MASTER_PLAN order. Blocker options: `docs/BLOCKERS_AND_OPTIONS.md` (owner to decide: open-source yes/no, AI hybrid spike, plugin model B, MCP shape).
- Cleanup: removed unused UI code (`separator.tsx`, `tabs.tsx`, `charts/Ring.tsx`); pack PNG previews no longer committed (WebP is the pack file); superseded docs moved to `docs/archive/` (not deleted); docs README has a hierarchy map.

## 2026-10-22 (owner answers on blockers) — open source, AI, plugins, MCP; pet library built

| Decision | Detail |
|---|---|
| **Pluto is open source** | Code: MIT (`LICENSE`, copyright QUORBIT TECHNOLOGIES — owner may change the holder). Character art: CC BY 4.0. Unblocks code signing through **SignPath Foundation (free for open source)**; apply once the repo is public. |
| AI | Local first, **BYOK** kept, **we never pay for AI**. Local runtime: lighter than Ollama preferred — see `docs/BLOCKERS_AND_OPTIONS.md` §2 (llama.cpp sidecar or in-process Rust, small Apache-licensed models). Spike still needed to pick. |
| **Plugin model** | Plugins = **packs** (art only, no code): characters, wardrobe outfits, activities. Users add them to their library/wardrobe. Closes D-PLUGIN-MODEL. Code plugins (FR-77) not planned. |
| MCP shape | Approved: stdio + named pipe + per-run token; tools status / react / say. Closes D-MCP-SHAPE. |
| Backend | Closed for now. |
| Personal-photo characters | Still on hold (no answer). |
| Product name | Owner asks for suggestions only (`docs/BLOCKERS_AND_OPTIONS.md` §8). |
| Windows test | Owner will release a build, install it, then test. |
| **Codex pet library: built now** | FR-63 first slice: import a pet folder, auto-list `~/.codex/pets` (Petdex/Codex installs), preview, "Use" as the desktop pet; reactions map to OpenPets rows. ZIP import and catalog later. Third-party pets are **not bundled** in Pluto: each pet's licence belongs to its creator. Unverified on Windows. |
| Finding | Browser tabs on the dashboard (FR-62) already exist (`src-tauri/src/tabs.rs`, Time tab "Open tabs") but only appear when **both** app and website tracking are on. FR-62 reduces to making this visible/understandable. |

- 2026-10-22: Bundling third-party Codex/Petdex pets in Pluto: **no** without each creator's written permission. Petdex states pet assets are owned by their submitters under licences they choose, and Petdex claims no rights; the MIT licence covers Petdex's code only. Instead Pluto also scans `~/.petdex/pets`, so pets installed with `npx petdex install <name>` appear automatically. Owner asked (2026-10-22) whether crediting them as "Codex pets" allows bundling: **no** — credit is a condition of a licence, not a substitute for one. Bundle only pets whose creator declared an open licence (CC0, CC BY) or gave permission. Option for later: an opt-in "Get pets" browser that downloads from Petdex on the user's request (user fetches, we don't redistribute).

## 2026-10-22 — Pet sources: what we may bundle, how to make pets, community uploads

- **OpenPets' own pet (Hoodie Cat + pajamas/summer/halloween outfits)** is inside the OpenPetsHQ/openpets repository, which is MIT-licensed with no separate art licence found (checked LICENSE, README, docs/pets.md, docs/catalog.md). [Likely] It may be bundled **with the MIT copyright notice "Copyright (c) 2026 OpenPets" and credit**. Owner decides; recommend confirming with the OpenPets maintainer first because art licensing is easy to get wrong.
- **OpenPets catalog / Studio pets** (the 1,000+ online) are **not** in the repo and carry no licence: same rule as Petdex — not bundled; users install them themselves.
- **Making pets with Codex:** OpenAI's `hatch-pet` skill creates Codex pets from character art: output `pet.json` + `spritesheet.webp`, 8×9 grid, saved to `~/.codex/pets/<id>/` — exactly what Pluto's library reads. Our own characters can also be exported by our pack exporter.
- **Community uploads (owner wants):** planned as the gallery's next step: users submit packs (art only), Pluto validates them (FR-63 checker), a human approves, and each upload must carry a declared licence (CC BY / CC0) and an "I made this or have the right to share it" confirmation, plus a takedown process. Needs a place to accept uploads → backend or a GitHub-based flow (pull requests to a `pets` repo, no server). Backend stays closed, so the GitHub flow is the proposal.
- **OpenPets AI Studio:** not free for drawing — the site says "credits are only spent when Studio draws"; the price and any free allowance were not visible from here.
- Tests for everything built this round are listed in `TESTS_NEW_FEATURES.md` (automated + manual Windows steps).

## 2026-10-23 — Owner: community server, routine, diary, reactions; research findings

- **Backend reopened for the community pets website + upload server (FR-84)**, instead of pull requests. Everything else stays local. Privacy statement before launch.
- New features: FR-85 daily routine (built now), FR-86 private encrypted diary with task pick-up (local rules, no AI), FR-87 per-event reactions with a feature-by-feature event audit.
- Research (`docs/business/MARKET_RESEARCH_2026-10-23.md`): direction confirmed (pet + student tools + local tracking is an unfilled gap); scope warning (~87 features for one founder → P2 student release is the only goal until 100 weekly users); added FR-88 now strip and FR-89 quiet modes, the two strongest-evidence missing items.
- Business: stay MIT open core; money from a one-time supporter licence, paid art packs with artist revenue share, sponsors, later optional sync; never paywall study features, no ads, no data selling. GTM sheet `docs/business/GTM_PLAN.csv`.
- Pet art: `docs/character/PET_ART_SPEC.md` (format, sizes, rows/emotions, style, standard prompt for the first character).

- 2026-10-23: **Supabase** chosen for the community pets backend (FR-84). Routine reminder now also above the pet. Meeting tasks planned for today with the meeting named on Today (FR-52).
- 2026-10-23: Firecrawl social research saved (`docs/business/SOCIAL_RESEARCH_2026-10-23.md`). Reddit/LinkedIn/Instagram remain unreadable even with Firecrawl (excerpts only); Product Hunt and openpets.dev read in full. Adopted: no-guilt rule (FR-90), earned growth (FR-91), study hours per subject as the student pack's headline.

## 2026-10-23 — Companion principles (owner)
- Never make the user feel guilty (no-guilt rule, FR-92, test-enforced). Pets signal, never demand (attention ladder). No notification spam (FR-96 budget + quiet hours).
- Pet ages from the day you met, remembers the user's and its own birthday, greets once a day (FR-93/94). Year of birth never asked.
- Leaderboards only among friends, opt-in, weekly reset (FR-97) — no public global leaderboard (it recreates guilt/comparison).
- Backup: data export already includes preferences (routine, companion, chosen pet); FR-95 adds pet pack files and an automatic weekly backup to a folder the user picks (works with OneDrive/Drive folders, no server).
- Release: the owner wants to release after this phase. The source version is locked at 0.2.0 (D-VERSION, "leave it") and v0.2.0 already exists, so a new release needs a new version number — **owner to choose** (proposed 0.3.0).

## 2026-10-23 (afternoon)
- Notification limits are **user-adjustable** (Settings → Pet notifications); defaults stay 4/day, 1 h apart, quiet 22:00-08:00.
- Leaderboards: user chooses **Off (default) / Friends only / Everyone** (owner; supersedes friends-only), weekly reset, ranked by study hours not streaks.
- Pet packs can be imported from a ZIP. Owner's Kayadu pack: structurally valid, imports; its README says the frames are placeholder transforms of one image (no real poses yet). If the character is based on a real person, that is the on-hold personal-character feature and needs that person's consent before sharing.
- Testing before release: owner cannot test before a release → releases go out as **drafts/pre-releases for owner testing**; nothing is called Complete until tested.
- Docs: active work is FM-V2 + companion, not M1 (README, ROADMAP, PROJECT_STATUS, CLAUDE.md updated).

## 2026-10-23 (evening)
- Owner approved the pet-visibility fixes → implemented.
- macOS browsers: Arc and Firefox read with private windows excluded; **Safari opt-in** (`tracking.safari`, off by default) because Safari can't report private windows — the owner asked for Safari; the switch keeps the "private windows are skipped" promise true by default. Firefox tabs can't be closed from Pluto (no API without an extension).
- A once-a-minute wake/screen watcher is an accepted exception to ADR-009 (no portable OS event for wake/monitor change).

## 2026-10-23 (night) — Notifications only above the pet
- Owner: "i dont want any notifications inside the dashboard; i want them only above the pet as a bubble." **Supersedes Q1 / FR-41's bottom-right toast stack.** Every `notify.*` message (Task saved, Moved to Bin, errors, Export saved…) is now a pet bubble; the toast library (`sonner`) is removed.
- An action such as **Undo** (or a reminder's **Done**) is offered in the bubble ("· click: Undo"); clicking the pet while it shows runs the action instead of opening the dashboard. Reminder **Snooze** is no longer offered in the app (system notification stays).
- Known consequence (accepted for now, raise again if it bites): when the pet is hidden or turned off, these messages are **not shown anywhere**. Errors are the risky ones. Option for later: show errors inline next to the control that failed.
- Owner: stop building new features; fix the remaining FM-V2 items, then make the path clear and release a version (draft). Student-pack screens to be improved and a "now strip" (FR-88) preview built — previews only, no code.
- Previews done (same night): student pack redesigned and the now strip added as board 4 (`docs/features/FR-88-now-strip.md`). Choices made inside the preview, for the owner to confirm: leaderboard default **Nobody**; classes don't remind by default; suggestions are rule-based on this PC (no AI), at most one a day; the strip is not a notification. **Open:** the four FR-88 questions in that file.

## 2026-10-23 (late night) — Task upgrades, focus timer by the pet
- Owner: build now; the owner decides when to release ("ill give you command when we should release").
- Tasks: multiple **links** shown next to the task (FR-106); **star** for tasks and reminders (FR-107); **chosen days** (FR-108); **repeating** with a tick per day, an evening reminder for unticked ones and a record of days not ticked (FR-109). Spec: `docs/features/FR-106-110-task-upgrades.md`.
- No-guilt applied to FR-109: days not ticked are shown neutrally ("not ticked"), counted as "done N of the last M", reminder once a day through the nudge budget.
- Owner (same night): focus sessions are **saved** (count as study hours later); at the end the pet **cheers and offers a 5-minute break** (click the pet). Not a nudge: you started it, so it doesn't count toward the daily limit.
- Owner: when the pet is hidden, messages appear in the dashboard (refines "notifications only above the pet"). Hover card gets shortcuts Focus, Add note, Sleep, Wake, and tasks are highlighted (FR-111).
- Owner approved the FR-46 rules (time history + completed tasks only; never by default; preview first; completed tasks to a restorable Bin for 30 days; time history deleted). A task Bin was added for this (migration 006).
- FR-44 built as snapped layout presets (width + height) instead of free drag-resize: same outcome, far less to break in a webview. Owner may still ask for drag later.
- Owner: "release 0.3.0" → source version bumped 0.2.0 → 0.3.0 (supersedes D-VERSION "stays 0.2.0"); the release workflow builds a **draft**; the owner tests before publishing.
- **FR-88 now strip replaced by FR-110:** only the focus timer sits above/below the pet; the rest goes on the hover card. New setting to turn the hover card off; then hovering shows the info as a bubble. The four FR-88 open questions are superseded.

## 2026-10-23 (late) — page-mascot audit
- Audited koboyo.com/page-mascot (`docs/competitors/PAGE_MASCOT_AUDIT_2026-10-23.md`): MIT, head-only cursor-watching characters for websites. We may reuse the art with the MIT notice and credit, **except `kamran` (a real person's likeness)**. They don't fit the Codex full-body format; proposed FR-112 "head pet that watches your cursor" — **awaiting owner decision, not built**.
- Release test checklist: `RELEASE_0.3.0_CHECKLIST.md`.

## 2026-10-25 — UI reset requests (preview first)
- Owner: the task editor, Today, Notes, Character and Settings are confusing; "before changing the UI show me UI preview". A preview canvas was published; **no screen is changed until the owner approves it.**
- Fixed without waiting (bugs, not design): Save in the task editor was disabled when nothing changed, so clicking it did nothing; now it always closes. The daily hello could show twice when several checks started together; one check at a time now. File Explorer was counted for the desktop, taskbar, tray and Alt+Tab (all `explorer.exe`); only folder windows count now (Windows, Unverified; macOS Finder not changed).
- Claude's proposals inside the preview (owner to confirm or change):
  - The **next 7 days** go on the Tasks page as a **Week** view (large), not on Today: Today stays about today and links to it. Removed from the Notes tab (with Today strip and Links).
  - **Today** keeps four tiles: Today (overdue shows "N days overdue"), Focus (its own tile, the hover card's Focus opens it), Time today, Routine + Links. Activity and Done this week removed.
  - **Task editor**: one row per property; "When" is one menu (Today, Tomorrow, Next week, Pick a date, Several days, Repeats, Someday) instead of three toggles plus five presets; reminder "N min before" with −/+ and a sound; **focus length per task**; Activity collapsed. Save always enabled.
  - **Settings**: six groups (General, Notifications, Shortcuts, Privacy and tracking, Data, About); every pet setting lives only on Character; each setting in exactly one place. Archive becomes a Notes filter; the MCP "coming soon" item leaves the sidebar until it exists.
  - **Projects** (FR-53, pulled forward from P4): a project has its own tasks and notes, numbered, in the sidebar.
  - **Character**: the current pet first (name, age in days, animation preview); Outfits and Reactions shown as "Later" (FR-49/64, FR-68); default reactions listed so they can become editable.
  - **Music controls** under the pet use the OS media session (Windows SMTC; no browser extension, per the standing rule). macOS has no public API for this; media keys only.
  - **Daily quote**: a bundled list of public-domain quotes, on by default with a switch; no network.
  - **Analytics**: allowed as long as it is computed on this PC from data already stored and nothing is sent anywhere (local-first rule). Sending usage data out would break the rule.
- Open (owner): approve or change the preview; character-creation skill — when, and which image source (Codex image tool or the owner's OpenAI key; we never pay for AI); what exactly the "hello" looks like when it repeats (greeting text, or the wave when the pointer is over the pet).

## 2026-10-26 — Redesign request: task editor, Projects, tile sizes, J1–J3

- **J1 format, J2 skill and prompt, J3 reactions and hello** (owner, 2026-10-26). The "standard format" is the existing Codex/OpenPets V1 pack plus Pluto's pose → row map and reaction defaults (no new file format). Reactions are stored as `ui.reactions` and applied on top of the defaults when an event arrives (read fresh per event).
- **Hello is one text bubble** with the pet's name, then the most useful fact (overdue, else today's count, else the quote). It still comes once a day (notification budget); **Say hello now** is the owner's repeat and does not use up the day's one.
- **Suggestions in the task editor** are plain rules, no AI, and kind (the no-guilt copy test covers them). "Make it due today" and "Plan for today" only fill the form; Save makes them stick.
- **Resizable Today tiles**: three sizes per tile rather than free drag-resize, because the grid snaps to 12 columns (FR-44 decision). Open: free resize if wanted later.
- Renaming a project (added the same day): the name is rewritten on every task and note under it (archived notes excluded).

## 2026-10-26 — Time tracking audit

- The stretch in progress is shown in the totals but never stored until it ends (`UsageService::set_live`, set by the collector). Reason: storing partial checkpoints would split sessions and double count on reload.
- Pages that show usage refetch every 30 s while open (no new background timer in Pluto).
- macOS media keys use `osascript` (JavaScript for Automation) instead of a new crate, to avoid a dependency and a build step; Unverified.

## 2026-10-26 — UI reset batch 2 built (F, G, H, I2)

- **Settings has no sub-tabs or groups** (owner, G1). Pet settings only on the Character page; settings that belong to another tab moved there.
- **Time has two views**: General (unchanged) and Analytics (owner, I2).
- **Media buttons** use the Windows media keys (`SendInput`) only; no browser extension, ever. macOS is not implemented. They show beside the focus timer only while a session runs and only on Windows (Unverified). A standalone media strip or an opt-in setting is **not** built — open question for the owner.
- **Open:** J1–J3 (standard character format, one-prompt character-building skill and prompt using the owner's Codex image tool — Pluto never pays for AI — default changeable reactions, hello repeat as a text bubble). "J3" is not defined in the docs; treated as the character prompt/image pipeline until the owner confirms.

## 2026-10-25 (later) — UI reset batch 1 built
- Owner: delete the preview, then build A4, A6, B1–B7, C1–C5, D1–D4, E1 now; the rest next turn. The preview canvas was deleted.
- Owner: the Tasks page stays as it is, with a **separate Next 7 days tile** (not on Today). Extras in the task editor are **not collapsed**; they sit in neat cards. The quote is **bigger, editable, user quotes can be added**, in an empty place (beside the greeting).
- Claude's choices inside the owner's direction (owner may change):
  - Today's tiles: Today (left, tall), Focus and Daily routine (right), Time today and Links (below). Tiles stay movable.
  - Clicking a task on Today opens the full task editor; the small pop-up editor is removed (one editor, one way).
  - Task reminders are real reminders linked to the task (`task_id`), created at "start − N min"; N steps 0, 5, 10, 15, 20, 30, 45 min, 1, 1.5, 2, 3, 4 h, 1 day. Sound is per reminder, on by default. Windows sound "Reminder", macOS "Glass".
  - Focus length is one remembered value shared by the Focus tile and the task editor (5–240 min, steps of 5), not stored per task.
  - Note font is one choice for all notes (Sans / Serif / Mono). Formatting writes Markdown; Preview shows it.
  - A note's own window shows only that note; the dashboard's daily jobs don't run there.
  - Projects are names on tasks and notes (no separate table); a project exists while something uses it. Meeting action items are left out of Projects (their project field holds the meeting name).
  - Built-in characters: Bolt, Ghosty, Mochi, Pip ship as packs (the bear pack is left out; the drawn bear stays the default). ~3.9 MB added to the installer.
  - Small windows (< 1024 px): icon-only sidebar.
- Built-in quotes: 21 short lines by authors long dead (Aristotle … Theodore Roosevelt); misattributed favourites were left out on purpose.
- Owner: "build a draft release so I can test" → version 0.3.0 → 0.4.0; the release workflow builds a **draft**; the owner tests before publishing.

## 2026-10-26 (later) — Music option, session view, wardrobe

- **Music buttons are opt-in** (`pet.media`, default off). Reason: they press the system media keys, which also reach whatever app is playing; the owner asked for an enable/disable switch. With no focus session the buttons show alone under the pet.
- **Wardrobe works on every character** (owner, 2026-10-26, overriding my first cut that limited it to the bear). On the bear, accessories are SVG inside its head group. On sprite packs (Mochi, Pip, Bolt, Ghosty, imports) Pluto reads each frame's pixels once per sheet, finds the head top, width and neck (thin parts like antennas and sparkles ignored), and draws the same gear scaled onto it, per frame. It is a heuristic: a per-character **Fit** (x, y, size) is saved in `ui.wardrobe.fits` for packs where it sits wrong. If the browser cannot read pixels, a default spot is used. The bear's back-turn views have no accessories (open).
- **Everything is free from day one**: no unlocks, streaks or "earned" gear, in line with the no-guilt rule. One item per place (head, face, neck); an outfit is a preset of those. The party hat on birthdays is a rule, not a schedule engine; the seasonal and weekday schedule (FR-64) stays **Planned**.
- The pet window is a separate window, so after a change the dashboard sends a short "New look!" say; the pet reads `ui.wardrobe` again when it hears it (prefs have no change event).


## 2026-10-27 — Owner's polish list and the time-tracking gaps

- **Wardrobe has no manual fit.** Placement comes from the idle row only; per-frame head width was inflated by raised flippers. Reason: the owner asked for the up/down/left/right/size options to go; a pack that places badly is fixed in the pack, not by the user.
- **Music buttons parked.** Setting `pet.media` and the Rust command stay (default off); the UI is gone. Re-plan in ROADMAP before bringing it back.
- **Confirm every delete/remove/✕** through one shared `ConfirmAction`. Undo toasts remain where they exist.
- **Two tile sizes** (small, large) on Today and Time.
- **Drag/save diagnosis:** the pet's own spot is saved even while the card is open; controls on the card never start a drag.
- **Pluto's own windows are not tracked** (`IGNORED` in `usage.rs`). Reason: planning inside Pluto is not time spent elsewhere, and the owner listed it as a gap. Easy to flip if they want it back.
- **Idle:** the live total stops at the last input once a look finds the person away for a full interval (stored sessions already ended at the last input).
- **Store apps / Mac desktop:** Windows looks inside `ApplicationFrameHost.exe` for the real process; macOS treats Finder with no on-screen window (layer 0) as the desktop. Neither has run on a real machine.
- **Pet never moves by itself (2026-10-27).** Hover and reaction motions are in place (scale, tilt, shake); the window is moved and resized in one step where the OS allows it, and the page is laid out for the new window before it grows and after it shrinks.

## 2026-10-28 — Phase 1 of the owner's polish list

- **Nothing was taken out of the task editor.** The owner asked for fewer visible buttons, not fewer features, so the extras live in one "Advanced options" fold whose summary names what is set.
- **The pet steps aside in full screen** (`pet.hide_fullscreen`, on). Only the window is hidden; the setting is left alone, so the pet returns by itself. Checked every 2 seconds while the pet is wanted, one cheap call per look.
- **The right-click menu is a plain list** (`menu_spec`), decided from the settings alone, so what it offers is tested without a window.
- **Break and water nudges sit outside the daily nudge budget (2026-10-28).** Four a day would swallow a reminder meant to repeat every 50 minutes. They keep quiet hours, and one is shown at a time. They count screen time when app tracking is on, and the clock when it is off, because time away from the desk is already a break.

## 2026-10-28 (later) — Every delete asks

Owner: deleting a link did not ask; anything deleted should ask. Rule: every delete or remove goes through the shared `ConfirmAction` (Delete / Cancel, Cancel focused); no bespoke inline confirms. Reversible resets (wardrobe "Take everything off") are not deletes and do not ask.

## 2026-10-28 (later) — Reactions per character, one special each (D-REACT, answered)

Owner: each pack may have its own reactions, the events are common, the user can pick a specific animation per event; one special reaction per character; keep nine rows. Built as: `pluto.json` (pack default pose per common moment + one special: pose, line, trigger click / tasks / daily), layered Pluto default → pack → user. Because Codex and OpenPets only accept the nine-row sheet, a special reuses a row (pose, words and trigger are the character's own); truly new special art needs a tenth row, which the owner has ruled out for now. Research behind the skill rebuild: `docs/character/RESEARCH_PET_PIPELINES.md`.

## 2026-10-28 (later) — Tour, quiz and roles (FR-83 first step), owner answers

Owner: a first-launch tour, then a short quiz-like walkthrough on the dashboard that also shows the features users miss (privacy tracking in Time), and what differs for student, developer and other users. Answers: ask the role with one tap; spotlight tour on the real screens; a "Learn Pluto" card on Today with five questions per role. Built: `ui.role`, `ui.tour`, `ui.learn` preferences (no schema change). The role changes order and emphasis only; privacy features stay off for every role. Feature defaults by role (FR-83 matrix: student pack, flashcards, developer reactions, resource badge) are **not** built because those features do not exist yet; each will add its row to `DIFFERENCES` in `src/features/guide/roles.ts` when it ships. Changing role later never overrides a choice (nothing is applied by role yet).

## 2026-10-28 (later) — Diary finished: search and tray lock built, mood dropped

Owner asked for search and tray lock and for P2 to be marked complete. Built both. Mood faces were optional in FR-86 and are dropped, not built. Lock on hide goes through one function (`lock_diary`) called from the close handler and `hide_main`. Text typed in the last 0.4 s before the window is hidden can be lost (the lock happens first); the save delay was cut from 0.8 s to 0.4 s for that reason.

## 2026-10-28 (later) — Mira and Raja: originals, not likenesses

Owner asked for two characters "with likeness" of two real film actors. Declined: Pluto does not draw real people's likenesses, private use or not. Offered and approved ("build them") two original characters in the same spirit: Mira (cheerful heroine, red and gold saree, braid, jhumkas; owner sent a cartoon reference of a girl in a red saree) and Raja (cool hero, long jacket, sunglasses). Specials: Petal spin (every 5 tasks) and Shades on (every 2; the pack format clamps "every" to 2 to 50).

## 2026-10-28 (later) — Diary built as specced, with three deviations (FR-86)

Built: password-locked diary, Argon2id (19 MiB, 2 passes) + XChaCha20-Poly1305, entry bound to its day, key in memory only while unlocked, idle lock 5 min, local to-do detection. Deviations to confirm with the owner: (1) the **encrypted** diary goes into the normal data export (binary values are stored as hex text so the generic export works) instead of being excluded unless ticked; it is unreadable without the password, and leaving it out would make "export all my data" incomplete; (2) search and mood faces are not built (the recovery key was added the same day at the owner's request: a random data key wrapped by the password and by the recovery key, migration 010, which rebuilt the never-released diary empty); (3) auto-lock when Pluto goes to the tray is not wired (needs a shell event); idle and leaving the page do lock. A forgotten password is replaced with the recovery key; lose both and only Erase remains (unavoidable for encryption).

## 2026-10-28 (later) — Roles: only the student pack differs (owner)

Owner: course label, exam countdown and weekly report are on for Student and off for the rest; all other features are on for everyone. Built as `ui.studentPack` (true/false) overriding `studentPackDefault(role)` (student and student_dev on). Kept off for every role: app and website time (opt-in at Welcome), because switching it on by role would record without consent. "Student who codes" counts as a student; flag if that is wrong. Supersedes the FR-83 matrix.


## 2026-10-29 — Re-plan, crash-safe time tracking (owner)

| Decision | Detail |
|---|---|
| **Next milestone is MCP** | New P4 "Developer & MCP": MCP server first (shape already approved 2026-10-22: stdio + named pipe + per-run token; tools status / react / say), then the coding-agent link (FR-76, moved from the old P7), developer reactions (M12), Project Spaces (FM-PS). P3 Characters waits ("can be done later"). |
| **Voice is its own phase, built by a second developer** | New P6; one Rust module, one UI folder, one setting key and one shortcut, calls only existing commands, so it cannot collide with P4 or P5. On-device speech only; engine chosen after a spike. Handoff rules are in `MASTER_PLAN.md` P6. |
| **Small features are one phase** | New P5: Quick Actions, Launch Buddy, System resources, Privacy radar report, Calendar .ics import (excluding Voice and MCP). Linux, Wayland, languages and LAN mode form P7; AI is P8 and Online P9 (on hold). The Plugin SDK (FR-77) is dropped, consistent with "plugins are art packs only" (2026-10-22). |
| **Time tracking must not lose data** | Journal of the stretch in front (`usage_open`, migration 011), written every look and recovered at start. Chosen over "close and reopen every 10 minutes" (inflates session counts) and over doing nothing (lost a whole stretch on a crash). Bound: at most one look (about a minute; 30 s for sites) can be lost. No schema change to sessions; not exported. |
| Lists draw in steps | 100 rows, then 100 more near the end of the scroll, with a button as well, instead of virtual scrolling (no new dependency, every row stays reachable for screen readers and Find). Revisit if a real PC shows it is not enough. |
| Note cards are not buttons | A card that holds buttons cannot be a button for a screen reader; the card is a box with a real open button laid over it. |
| New dev dependency | `axe-core` (dev only, MPL-2.0), used by one test and by the scan recipe in the audit notes. |

## 2026-10-30 — Time-tracking accuracy audit (owner: "no unexplained time loss, no decreasing time")

| Decision | Detail |
|---|---|
| **The dashboard never shows more than it will keep** (corrected 2026-10-31: 0.5.4 only did this after a look had found the person away, so a drop of up to two minutes was still possible; the stretch is now shown up to the last input read from the OS at the moment of reading, 0.5.5) | The stretch in progress was shown up to *now* even after a look had found the person away, so the total climbed through the quiet minutes and fell back when the idle limit closed the stretch (the "50 min, then 47"). It is now shown only up to the last input. |
| **Finished sessions are in the totals until they are saved** | A session closed by switching apps waited up to a minute for its batch write and was in neither the database nor the live stretch, so the total dipped by its whole length. The collector now tells the service what is waiting, and reading the totals and writing the batch share one gate, so a session is counted once, never twice, never zero times. |
| **A held screen is activity (up to 2 h)** | A film, a video call or a presentation keeps the display on with a power request. Windows: `ES_DISPLAY_REQUIRED`; macOS: `PreventUserIdleDisplaySleep`. With one active, "no keyboard or mouse input" no longer ends the stretch, for at most 2 hours without input (a forgotten player is not work). Chosen over counting every fullscreen window (a game paused for an hour is not use) and over a lower idle limit (cuts reading and calls short). Applies to apps and sites alike. |
| **The look also asks which window is in front** | **Amends ADR-019's "timers only while a session is open":** the one-minute look now runs whenever tracking is on, because a missed focus event (after a lock, a sleep or a full-screen switch) left the tracker with nothing in front and nothing to wake it, so time was lost until the next window switch. Cost: one cheap call a minute. |
| **A clock set back is detected** | A reading more than 30 s earlier than the last one closes the stretch where it was last seen and starts a new one on the corrected clock. Before, the stretch stayed frozen at the old time until the clock caught up. Smaller steps are treated as jitter. |
| **Not changed, on purpose** | Windows that deny the process query (protected or anti-cheat programs) still record nothing: counting them would also count the lock screen and sign-in UI. The Alt+Tab switcher and sub-2-second blips are still not counted. Both are stated limits, not silent loss. |

## 2026-10-30 — The product is called Pluto (owner)

| Decision | Detail |
|---|---|
| **Brand: Pluto. "Small companion. Big universe."** | Every occurrence of the earlier working name is replaced: app and window names, the crate and package names (`pluto-core`, `pluto`), the data file (`pluto.db`), the identifier (`app.pluto.desktop`), the environment variables (`PLUTO_DATA_DIR`, `PLUTO_SCALE`), the pack file (`pluto.json`), file extensions, the MCP tool names, the docs and the character skill. The tagline is in the READMEs, the installer description and Settings. |
| **Existing data is carried over, never moved** | A new identifier means a new data folder, so an update would have opened empty. `legacy_data::carry_over` copies the database (with its backups and journal) and the installed characters from the old folder once, only when the new folder has no database, and renames each character's extras file. The old folder is left untouched. It is the one place the earlier name still appears, because it is what the old files are called. |
| **History is not rewritten** | Git history and published release names (v0.1.0 to v0.5.3) keep the earlier name; only the tree changes. |
| **Trademark and domain not yet checked** | "Pluto" is a common word and a planet. A search for conflicts in the app, software and entertainment classes, plus the domain and store names, is still to do before a public release. |

## 2026-10-31 — Brand text and integrations research (owner)

| Decision | Detail |
|---|---|
| **Brand text recorded** | `BRAND.md` holds the owner's text: "Your personal productivity ecosystem", six parts (Focus, Track, Notes, Projects, AI, Companion), four words (Small, Smart, Connected, Personal). The in-app tagline stays "Small companion. Big universe." |
| **Integrations research recorded, not decided** | `RESEARCH_INTEGRATIONS.md` records the answers on pet alerts for coding events, mail and calendar without an AI app, token expiry, costs and open-source options. Three decisions are open there (network fetch, MCP writes, order). |
| **MCP course stays out of the repository** | Removed from the tree and, with the owner's approval, from history; the owner keeps a copy. |


## 2026-10-31 (evening) — Local first; notes and Character layout (owner)

| Decision | Detail |
|---|---|
| **Local MCP first, network layer afterwards** | P4 is built with no network code. The calendar feed, the built-in connectors and CI reactions come after the local MCP server works, all through one opt-in network layer. Settles open decision E3 in `RESEARCH_INTEGRATIONS.md`; E1 and E2 stay open. |
| **"Tell me when it's done" plan recorded** | Four situations (assistant finished, commit/push from VS Code, build result, CI result), what detects each, and what each needs, in `MASTER_PLAN.md` under P4. CI is the only one that needs the network. |
| **A checklist in a note is a real list** | The editor is a plain text box, so a checklist is Markdown (`- [ ] item`). Fixed so it behaves as one: the button works on an empty note; Enter starts the next box (and ends the list on an empty item); the boxes in Preview can be ticked and the note is saved; note cards draw ☐ and ☑ instead of square brackets. **Not done:** boxes you can tick while typing. That needs a rich-text editor in place of the text box, a bigger change recorded as an open question for the owner. |
| **The Character page has no empty corners** | The Wardrobe card stretches to the height of the column beside it and fills the extra room with a live view of the pet in its current look. Checked at window widths of 1180, 1400 and 1700 (both columns end together). |

## 2026-10-31 (night) — Hover-card blink, 0.5.5, and what waits for MCP (owner)

| Decision | Detail |
|---|---|
| **0.5.5 carries the fixes; 0.5.4 and 0.5.3 stay as published** | The owner asked for a fixed version "cut 5.4". 0.5.4 is already published on the owner's PC and as a release, so the fixes are 0.5.5 (a published tag is never reused). The owner deletes 0.5.3 themself; nothing in the repository depends on it. |
| **Hover-card blink: the pet is made invisible for the resize** | A second pet appeared for a frame or two above the card each time the card opened. Probable cause (not reproduced; needs a real Windows window): the window grows upward, and until its first new frame is painted Windows shows the old surface, which is the pet alone, anchored at the window's top-left, i.e. above the card. The fix hides the pet only while the OS resizes the window (opacity, not `visibility`, so the pointer is still over it), shows it after the first painted frame, with a 250 ms failsafe. A pet blinking out for about two frames is the price. If the ghost is still there in 0.5.5 the alternative is a second running copy of the app. |
| **UI polish waits for MCP** | A rich-text note editor, Settings in two tabs (Main, Profile), a tidier task editor, richer Diary and Study: all after P4, each with a preview approved first. Listed in `MASTER_PLAN.md` ("After MCP"). |

## 2026-10-31 (night 2) — Moving from Loaf to Pluto without work for the person (owner)

| Decision | Detail |
|---|---|
| **The problem** | Windows tells programs apart by name and identifier. Pluto (`app.pluto.desktop`) is therefore a new program: a new data folder, a new install folder, a new login entry. After installing it the old Loaf stayed installed, could still be running (a second pet), and kept starting at login. The data copy of 0.5.4 already worked by itself; the manual part was removing the old program. |
| **Not chosen: Pluto reads and writes the old folder directly** | With the old program still running, two programs would have the same SQLite database open and write to it at once: lost or corrupted data is the realistic outcome. A copy is also never destructive: the old folder stays as a backup. |
| **Not chosen: keep the old identifier and product name for ever** | It would make updates seamless, but "Loaf" would stay in the install folder, the Add/Remove Programs list and the data path: against "I don't want to see the name Loaf anywhere". |
| **Chosen: the new installer removes the old program** (`src-tauri/windows/hooks.nsh`, `bundle.windows.nsis.installerHooks`) | Before copying files it checks for a Loaf registration; if found, stops `loaf.exe`, runs Loaf's own uninstaller silently (it keeps the data unless its "delete app data" box is ticked, which a silent run never does), and deletes the login entry. Nothing happens on a clean install or when one Pluto updates to the next. |
| **Also covered (owner, same night): the `.msi` and the Mac** | The `.msi` case: the hook looks for a Loaf registered by Windows Installer and removes it with `msiexec /x` (visible progress; an all-users install asks Windows for permission, a refusal just leaves Loaf in place). The Mac has no installer script to hook, so Pluto asks once, in a dialog, on its first normal start: Move to Bin / Keep it. Nothing is moved without that answer: silently trashing another program was judged too much to do without asking. |
| **Draft rebuild** | The Release workflow now rebuilds an unpublished draft on a push to the version file or itself, and sets the draft's target to the built commit; before, a draft could only be rebuilt from the Actions page and kept its first commit. |
| **Limits, stated plainly** | None of this has run on a real PC or Mac. The MSI lookup assumes Windows Installer files Loaf under its product code with the display name "Loaf" (how WiX does it); a Loaf installed some other way is not found. The tag `v0.5.3`'s own installer is unchanged, as is anything already installed: only people who install this version or later get the clean-up. |
| **Later, if wanted** | A one-time notice inside Pluto ("an earlier Loaf is still installed") for the cases the installer cannot cover; a "delete the old data folder" button once the copy has been used for a while. |

## 2026-10-31 (late) — MCP design questions answered (owner)

| Decision | Detail |
|---|---|
| **1. Agents may make the pet react** | `react` is allowed from any connected assistant. |
| **2. During a focus session** | `say` may show its bubble or a silent badge; it does not wait for the session to end. |
| **3. Rate limit** | 10 calls per minute per tool to start with; extra calls are dropped, not queued. Changeable later. |
| **4. What agents may read** | Everything except the diary. Owner may add exclusions later. Risk noted to the owner: an assistant that also browses the web can be tricked by a page into passing on what it read (tasks, notes, app history). |
| **5. How assistants connect** | **Owner chose option 1:** Pluto's own program started with `--mcp-bridge` (the assistant's config names Pluto and that flag), which forwards to the running Pluto over a local named pipe with a per-run token. No separate program to install or keep in step. |
| **E1. Network fetch** | Yes, in future, after the local MCP server. Local first. |
| **E2. MCP writes** | Full read and write (create, edit, delete), except the diary. **Safeguards confirmed by the owner:** an assistant's deletes go to the bin and can be restored, it can never empty the bin; each assistant can be switched off in Settings; a list of what each assistant changed. |

## 2026-10-31 (night 3) — Foreground events are checked, not trusted

| Decision | Detail |
|---|---|
| **Ask Windows what is in front** | A foreground event only means "something changed". Pluto records `GetForegroundWindow()` at that moment, uses the event's window only when Windows says nothing is in front, and asks again 1 s later (one thread timer). Reason: the owner's data showed events naming windows that were not in front and no event for the real one. |
| **Not chosen: count the gap back once the look sees the same app again** | It would also count real time on the desktop or lock screen as the app. The re-check closes the gap to about a second instead. |

## 2026-11-01 — Owner: idle limit and releases

| Decision | Detail |
|---|---|
| **Away after 10 minutes, not 5** | `IDLE_THRESHOLD_MS` = 10 min (apps and websites). Owner's reason: work with keyboard and mouse was being cut. Note recorded with it: in the owner's 0.5.6 report the gaps happened while they were typing, so the limit alone does not explain them; the 0.5.7 trace will. |
| **Releases only when the owner says** | No version bump, draft or tag from Claude without an explicit request. Code goes to `main`; the Release workflow only builds when the version file or the workflow changes, so ordinary pushes build nothing. (The 0.5.7 draft was started before this rule.) |

## 2026-11-01 (later) — Card window, and Pluto's own windows in the trace

| Decision | Detail |
|---|---|
| **The hover card is its own window (owner: "same as it is")** | A second transparent window, `pet-card`, 300×404 logical px, the same size as the card was. The shell places it where the card sat inside the grown pet window: flush with the pet's outer edge, above the pet with the same 8 px gap (below if there is no room), inside the work area (`pet::card_rect`). It is shown without taking focus (`SWP_NOACTIVATE` on Windows). The pet window no longer grows or hides on hover, which removes the flicker the 0.5.5 hide caused. The bubble and the focus timer still grow the pet window, as before. While the card is open the bubble waits; a drag hides the card and shows it again at the new spot. In the browser preview and the tests of the rest the card is still drawn inside the pet window. |
| **The pet and the card are seen through by time tracking (Claude, open to review)** | The 0.5.7 trace showed every remaining gap was `pluto.exe` in front for minutes while Windows reported input all along (20:46-20:48, 21:04-21:07, 21:41-21:45 and shorter ones): the pet window stays the foreground window after a click while the owner reads or scrolls in another app. When the pet or its card comes forward, Pluto now keeps counting the app that was in front before, and the minute look leaves it alone. The trace marks which Pluto window was in front (`[pet]`, `[pet-card]`, `[main]`) and writes `kept (Pluto's pet or card)`. |
| **Open (owner): count time in Pluto's dashboard?** | Today the dashboard and note windows are not counted, by design (`pluto.exe` is ignored). Options: (a) keep as is; (b) count them as "Pluto". Claude's recommendation: (a), the dashboard is not the work being measured; the trace label will show whether it causes gaps. |
| **Release builds only on a version-number change (Claude, after a mistake)** | Commit 2c1f9ba added the card window to `tauri.conf.json`; the Release workflow watched the whole file, so it rebuilt the unpublished **0.5.7 draft** from 2c1f9ba without the owner asking. The `plan` step now compares the version with the one before the push and builds nothing when it is the same; a rebuild of the same version is only by "Run workflow". The 0.5.7 draft was left as it is (now 2c1f9ba: the 10-minute limit, the card window and the see-through fix); the owner decides whether to use it, or to bump to 0.5.8 when they ask for a build. |

## 2026-11-01 (night) — MCP plan written; testing code to go (owner)

| Decision | Detail |
|---|---|
| **Remove testing code once the fixes are confirmed (owner)** | "Remove all this testing code, keep production-ready code and remove unnecessary extra code lines." When the owner confirms a day where Pluto's total matches the clock: remove the tracking trace, the trace part of the report script, the in-window card fallback, and history-style comments; old-name migration code later. List: `MCP_PLAN.md` §17. |
| **MCP plan written, no code (owner)** | `MCP_PLAN.md` documents P4 in full. Built on the owner's decisions of 2026-10-22 and 2026-10-31. |
| **MCP protocol versions (Claude, checked)** | The MCP specification's current version is 2026-07-28 (no start-up handshake, `server/discover` required); Pluto will also accept 2025-11-25 clients, because assistants will move at different times. |
| **The bridge runs before Tauri starts (Claude, from the code)** | `main` must handle `--mcp-bridge`, `--react` and `--run` before the single-instance plugin, which would otherwise hand the launch to the running Pluto. Whether the windowed release program can use piped stdio is proven by a first spike; the fallback (a console helper) would come back to the owner. |
| **Open for the owner** | Nine questions in `MCP_PLAN.md` §15 (settings off limits to assistants, own protocol code vs `rmcp`, bridge does not start Pluto, reminder/meeting deletes, focus start/stop, starting level, "by assistant" tag, hook block Copy-only, dashboard time). |

## 2026-11-01 (night, later) — Owner's answers to the MCP questions

| Decision | Detail |
|---|---|
| **Full potential of MCP over stdio (owner)** | Tools with output schemas and hints, resources and subscriptions, prompts, completions, elicitation, progress (`MCP_PLAN.md` §4). |
| **Q1 settings (owner)** | Assistants may change some everyday settings, each only after Allow in Pluto's own window; MCP, privacy, tracking and data settings never (`MCP_PLAN.md` §5.4). Optional "Ask me before every change". |
| **Q2 library** | Official `rmcp` (3.8.0, supports 2026-07-28 and 2025-11-25), server side only, no network features. Supersedes "write it ourselves". |
| **Q3 (owner)** | `open_pluto` starts Pluto when the user asks the assistant; never on its own. |
| **Q4 (owner)** | Reminders and meetings get a Bin; assistants' deletes go there. |
| **Q5-Q8 (owner, agreed)** | Focus start yes, stop no; new assistant at Read and write; "by <assistant>" tag; hook block Copy only. |
| **Q9 (owner)** | Time in Pluto's dashboard counts, as "Pluto"; built (Unverified). |

## 2026-11-02 — Owner: bridge rules, and ship the fixes with MCP

| Decision | Detail |
|---|---|
| **No console (owner: yes)** | Pluto stays a windowed program with no console window. The MCP bridge uses the stdin/stdout pipes the assistant gives it; proven by the P4.1a spike before anything else is built on it. |
| **One Pluto at a time (owner: record)** | The single-instance rule stays for the app. `--mcp-bridge`, `--react` and `--run` are read in `main` before that rule runs, so a bridge or hook launch never hands itself to the running Pluto or opens a window. |
| **Release (owner)** | No 0.5.8 on its own: the tracking fixes (pet and card see-through, dashboard counted, 10-minute limit), the card window and the release-workflow fix ship together with MCP, when the owner says. The owner's 2026-11-02 trace (old 0.5.7: 24 of 36 min, the 12 lost minutes were `pluto.exe` in front during input) confirms the cause the fix addresses. |

## 2026-11-02 — Owner: 0.5.8 now, MCP as 0.6.0

| Decision | Detail |
|---|---|
| **0.5.8 (owner)** | Every fix since 0.5.7, both OSs, built now for the owner to test time tracking and the hover flicker on a real PC and make it production-ready before MCP. 0.5.7 is set aside. Supersedes "ship the fixes with MCP" (same day). |
| **0.6.0 (owner)** | MCP is built on top of 0.5.8. Meanwhile the owner decides the name and runs the Mac test and real-world PC runs. |

## 2026-11-02 — MCP P4.1a technical choices (Claude, open to review)

| Decision | Detail |
|---|---|
| **First line** | `PLUTO1 <token> <assistant id>`; token 64 hex characters (two random v4 UUIDs), compared in constant time; first line must arrive within 5 s and be at most 256 bytes. |
| **Where** | Windows: `\\.\pipe\pluto-mcp-<user>`, first instance only, remote clients rejected. macOS: `mcp.sock` in the data folder, mode 0600. Token: `mcp-token` in the data folder (0600 on macOS), new each run, deleted at start-up when MCP is off. |
| **Switch for now** | `mcp.enabled`, read at start-up; turning it on takes effect after a restart until the MCP page adds a live switch. |
| **Assistant id for now** | From `--assistant <id>` (lowercase, digits, `-`); unknown ids are accepted until the assistant list (migration 012) exists, and named from the id ("claude-code" → "Claude Code"). |

## 2026-11-02 — MCP page preview (waiting for the owner)

| Decision | Detail |
|---|---|
| **Preview first (CLAUDE.md: ask before design choices)** | A preview of the MCP page, named **Assistants** in the sidebar, and of the pet's Allow card was shown to the owner. Open in it: the name "Assistants" vs "MCP"; dark only shown (light follows the app theme); where Developer reactions live (this page vs Settings). Nothing is built until the owner approves. |

## 2026-11-02 — Assistants page built (owner approved, simplified)

| Decision | Detail |
|---|---|
| **Owner's call** | Name **Assistants**; Developer reactions stay on this page; keep it simple: one connect switch, a capabilities section, and a developer preview with clean tiles for requests and changes. |
| **Built as** | Switch + 3 guided steps (shown only when on); capabilities as Now / Next / Never; developer preview with *Requests* and *What it changed* tiles. Per-assistant cards, levels and Undo from the preview are left out until write tools exist (P4.2), so the page does not show controls that do nothing. Developer reactions (git, build) are listed under "Make the pet react"; their own hook setup comes with P4.3. |
| **Request log** | Last 50 calls in memory only, never saved, no task or note text; page polls every 2 s while on. |
| **Switch is live** | `mcp.enabled` is followed through the event bus like `pet.typing`; off removes the token at once. |

## 2026-11-02 — Assistant tiles, auto-setup, read tools (owner)

| Decision | Detail |
|---|---|
| **Tiles, one Connect** | Owner: a tile per assistant with Connect; manual setup hidden inside the tile's settings; everything about one assistant lives there. |
| **One Claude setup** | Claude Code and the Claude app are one tile; Connect writes both (ids `claude-code` and `claude-desktop`, so the pet names them right). |
| **Auto-setup writes the assistant's own file** | Only the `pluto` entry; first change keeps `<file>.pluto-backup`; atomic write; unreadable file → refuse, show manual. Risk: Claude Code rewrites `~/.claude.json` itself, so connect while it is closed (said in the toast: restart it). |
| **Developer preview off by default** | Saved as a preference (`assistants.devPreview`). |
| **Read tools** | Read only; diary never; Bin never; caps 50 rows, 20,000 characters. |

## 2026-11-02 — Owner: hover card back as before; stretch reminder; MCP additions

| Decision | Detail |
|---|---|
| **Hover card in the pet window again** | The separate card window (2c1f9ba) did not show on the owner's PC; owner wants the card as before. Card window, its command and page removed. Known trade-off: the pet window grows on hover again (the reason it was moved). |
| **Coming back restarts the break count** | Wake from sleep, a new day, or (tracking off) more than twice the gap away. |
| **Assistants change things only with the person's OK** | Owner reminded: assistants may change things with permission. That is the write step (P4.1c: add/edit/done tasks, reminders, notes; settings behind Allow; everything listed with Undo). Read tools came first so the change list and Undo exist before anything can change. |
| **P4.5 additions** | Review (writes a note only when asked), meeting notes → tasks, focus guard (off by default, switch on the Assistants page), ask through the pet, resources, coding progress, what was I doing, study helpers. In `MCP_PLAN.md` §14. |

## 2026-11-02 — Completing MCP (owner: "complete the MCP part")

| Decision | Detail |
|---|---|
| **Changes with Undo, no deletes** | Assistants add and change; undo puts it back. Deleting stays with the person. Settings wait for the Allow card. |
| **Undo list is per session** | Kept in memory with the request log (50 entries); a restart clears it. A saved change list (migration 012) is left for later. |
| **Focus guard off by default** | Setting `mcp.focus_guard`, switch on the Assistants page. Held messages show when the session ends (the last one, plus a count). |
| **Developer reactions without a console** | `--react` only; builds chain it with `&&`/`||`. Claude Code hooks come with Connect on the Claude tile. |
| **Tracking trace kept for now** | Owner's check (16:44 → 4 h, 17:29 → 4 h 45 min) matches; the clean-up rule is a full day matching. The trace stays in 0.5.9 to diagnose any drift, then goes. |

## 2026-11-02 — No flicker, Allow card, Bin, what stays out

| Decision | Detail |
|---|---|
| **Fixed-size pet window** | Owner: "I don't want to see flicker in 0.5.9". Every hover resized the window and one old frame showed. Now the window keeps the size of pet + card, panels show inside it, and clicks pass through the empty part (pointer checked every 40 ms; `set_ignore_cursor_events`). Risk: if the pointer check fails, the empty area would catch clicks; it defaults to letting the whole window take the pointer only before the page has laid out. Timer moves to the card's side. |
| **Allow card on the pet** | One card for both settings (Allow/Deny) and questions (2-4 buttons); 2 minutes without an answer is no; a hidden pet is never asked. Settings allowed are listed; assistants, tracking, shortcuts and start-up are not. |
| **Bin for reminders and meetings** | Migration 012 (`binned_at`), 30 days like notes and tasks; binned items cannot be edited until restored. |
| **Left out on purpose** | Name completions (little use; the tools return ids). Git reactions in every project automatically: it needs `core.hooksPath`, which would replace each project's own hooks, so it stays copy-per-project. |

- 2026-11-02: Connect writes every Claude app config folder that exists (usual %APPDATA%\Claude and each Store/MSIX package folder), not just the usual one; missing folders are never created.

- 2026-11-02 (owner): Today overview has no layout choices; tiles in a row share it equally and size to content. Next on Now pauses it and starts the first in Next up; Next up has no limit; when Now ends the next starts without asking. Today keeps Tasks and Reminders sections only; other categories are tags beside a task. Daily routine keeps x/7 (FR-90) rather than a streak in days shown in the preview.

- 2026-11-02 (owner: "one-time setup, common for all projects"): commits and pushes are seen by reading each repository's reflogs (`.git/logs/HEAD` "commit…", `.git/logs/refs/remotes/*` "update by push") under folders picked once (`dev.git_roots`), not by per-project hooks. Polls every 3 s, rescans every 60 s. Reacts without needing assistants switched on. Builds stay a copy line: no log exists to watch.
- 2026-11-02: the next release is named 0.5.10, not "5.9.1": app versions must be three numbers (x.y.z) for Tauri, Cargo and the Windows installer.

- 2026-11-02 (owner): Project Spaces built as Split Pane (list left, space right, tabs Overview / Links & files / Activity). New git folders: both ways (Make a project from Found in your folders, or Link a folder by hand). Activity shows only Committed / Pushed with the time. Pet line names the project ("Pluto: pushed"). A pet per project (FR-67) stays after 0.6.0.

- 2026-11-02 (owner): Project Spaces follows preview v2 exactly (cards, then a project screen), replacing the list-beside-detail layout built first.

- 2026-11-02 (owner): Full-screen compatibility (FR-26) and Tab Tantrum (FR-08) are wanted: phase P4.5 (FS-1, TT-1), previews first. FR-08's "no-extension" blocker is resolved: on Windows the tab strip lists every tab's title, so the count is accurate (only background domains are unknown); macOS reads all tabs.
- 2026-11-02: the owner's 33-item list is mapped in docs/features/OWNER_FEATURE_LIST_2026-11-02.md (5 built, 7 partly, 18 planned, 3 new). Research, Freelance and Personal workspaces become FR-113 Project templates (one page, a template picks the first tabs), not three features.
- 2026-11-02 open decisions for the owner: D-NAME (rename to LOAF?), D-TELEMETRY (opt-in anonymous counts vs the local-first rule), D-AI, D-CRED, D-COMPUTER, certificates.

- 2026-11-02 (owner): the app stays **Pluto** (no LOAF rename).
- 2026-11-02 (owner, **overrides the local-first rule** for usage counts): Pluto may send usage data for install/active/feature counts. Advice recorded: notice in installer and Settings, counts and feature names only, an off switch (DPDP/GDPR).
- 2026-11-02 (owner): AI provider decided when P8 starts. Computer use is the last item. Code signing on hold.
- 2026-11-02 (owner): credentials stay in the user's own file on their PC; Pluto provides the file format (`NAME=value`, `# rotate:` dates) and links the file's path per project; values masked, revealed only on confirm, never stored by Pluto.
- 2026-11-02 (owner): new FR-114 Routine tracker (day-to-day progress, number of routines, performance), U-8 in the UI polish batch; routine history starts recording each day's habit count and keeps 365 days.

- 2026-11-03 (owner): Routine tracker is a calendar grid; hovering a day shows the habits planned that day, which were done, and the count. U-1 note editor preview published.

- 2026-11-03 (owner): U-1 built as previewed: ticked items move to a collapsed Done (n) like Google Keep; slash menu kept; Show Markdown kept in the ⋯ menu; "n of m done" on the editor and the card. TipTap 2.11.5 (+ tiptap-markdown 0.8.10) chosen; single line breaks stay line breaks.

- 2026-11-03 (owner): pet lines for Claude Code name the chat (folder + start of the first request) and tell a permission request (`agent_permission`) from waiting for a reply. Reaction line protocol gains an optional percent-encoded place word (old lines still work).
- 2026-11-03 (owner): U-2 approved: name/birthday/pet details move from Character to Settings › Profile (Character links there); nudges stay on Character; Settings always opens on Main settings.
- 2026-11-03 (owner): "needs you" wanted for all assistants and for any app the user sets up; next: U-9, U-4 Diary (date cards like a commit tracker, several notes per day), then A-6/A-1, U-5..U-8, FS-1, TT-1, and **release v0.6.0 directly** (no 0.5.10). A done that ends with a question counts as needs-you (a guess, kept to a message whose last character is "?").
- 2026-11-03: H-1..H-4 built. Codex's file is edited as text between marker comments (no TOML library, so nothing else in the user's file moves); Codex `notify` is added only when the user has none; OpenCode's plugin and Cursor's hook carry the "--react agent_done" line, and details reach Pluto as Codex's JSON argument, `PLUTO_CWD` (OpenCode) or stdin JSON (Claude Code, Cursor). No "needs you" for Codex, OpenCode or Cursor: none of them has a hook for it that Pluto could confirm. Windsurf: tools only until its hooks are checked on the owner's PC.
- 2026-11-03 (owner): U-3 approved with a different Priority tile: built as four choices in two rows (High ▲ shows first, Medium ■ this week, Low ▼ can wait, None) with the same marks as the lists, instead of signal bars. Reminder's header switch from the reference was left out: a task can have several reminders, so "Add reminder" stays. Assistants page approved without the ChatGPT and DeepSeek tiles (owner: show Codex instead; DeepSeek not on the page).
- 2026-11-03 (owner): A-1..A-8 all planned and listed on the Assistants page as "Coming". New assistants H-1..H-6 (Codex, Cursor hooks, OpenCode, Windsurf; ChatGPT and DeepSeek shown with why they cannot connect directly). U-3 follows the owner's reference image (cards: Schedule with calendar, Details, Reminder; Priority, Project, Focus, Notes, Links; History).
- 2026-11-03: The MCP pipe is kept alive: a failed connection is dropped and listening goes on; if the listener still stops it reopens (250 ms, doubling to 10 s); hook clients retry busy/not-found for up to 1 s (20 × 50 ms). Owner will send a reference for U-3; it waits.
- 2026-11-03 (owner): FS-1 and TT-1 go after the UI polish; U-3 starts now. New U-9: Character page cleaner, reactions folded behind one button (preview first).
- 2026-11-03: U-2 built. The Character page keeps a one-line summary of the pet (name and age) with Open Profile so nothing feels lost; the hello button is "Say it now" beside its switch; auto-delete rules moved inside "Your data" instead of a section of their own.
- 2026-11-03: Diary entries live inside the day's one encrypted row (`PLUTO-DIARY-2` + JSON list), not a new table: no migration, old days read as one entry, a day holds at most 30 entries. Square strength by words: 1-39, 40+, 120+, 250+. The streak lets yesterday keep it alive while today is empty.
- 2026-11-03 (owner): the Diary is a month of day tiles (not a year grid, no separate Recent list): slide to change month, written days lit, click flips the tile open into that day's entries. The year is reachable by a 12-month strip. Streak and tint rules unchanged.
- 2026-11-03 (owner): Diary colours neutral (grey tints, no orange); the accent stays only on the Write today / Open today button.
- 2026-11-03 (owner): colour themes. At most five: **Periwinkle (default)**, Twilight Indigo, Ultraviolet, Midnight Amethyst, Copper (the current look); no custom hue (free hues break contrast). The Diary uses the accent again (no grey tiles) once the theme lands; this replaces the grey-tiles decision of 1dea688, which was a reaction to the orange accent. Status, note and bear colours do not follow the theme. Open: whether the pet card follows the choice (proposed: yes).
- 2026-11-03 (owner): the pet's card follows the colour choice. Built as `general.colour` (periwinkle, indigo, ultraviolet, amethyst, copper); no custom hue. Committed before the owner saw the Settings row because the session's stop hook asked for a commit; open to changes.
- 2026-11-03 (owner): the Character page shows the pet once (the big preview, which wears the wardrobe); the small mirror in Accessories and outfits is removed.
- 2026-11-03: A-6 shows the tool as the first part of the pet line's place (`to use Bash · folder · request`) so no new wire format was needed. A-1 proposal (awaiting owner): a waiting list per assistant+folder, cleared by a reply (new UserPromptSubmit hook), by that chat finishing, or after 30 minutes; badge in the accent, warm when a permission is waiting. Study proposal (awaiting owner): Overview, Course page, Weekly report chart first (today's data); Timetable and Review cards need new storage.
- 2026-11-03 (owner, after the Study preview): review cards are out. Overview is stripped to the focus-by-course part, switchable off, with sliding tabs including the Weekly report. Course page is approved with fewer buttons. Syllabus becomes a real per-course topic list. Timetable is adjustable (day hours, slot length, exact class times) and imports CSV and Excel; people photograph a timetable, ask ChatGPT for CSV/Excel with our column names (Pluto offers a copyable prompt), and Pluto reads the file. Proposed CSV columns: `course,day,start,end,place,note` (day = Mon..Sun, times 24h `HH:MM`, one row per class). Proposed: Excel through a small pure-Rust reader (`calamine`) so no spreadsheet app is needed. Open: the owner wrote "Friends tab can be designed neatly"; Pluto has no Friends tab, asked what is meant. A-1 pet badge is not the Allow/Deny card (that is the assistant asking Pluto to change a setting); it counts chats waiting in the assistant's own app, so A-1 goes ahead as previewed.
- 2026-11-04 (owner): Study screens are on hold; the earlier Study scope (2026-11-03) stays recorded but is not to be built until the owner asks. A-1 built as previewed: hook-driven list in the shell (`WaitList`), event `pet://waiting`, command `pet_waiting`, silent reaction `agent_resumed` (not offered to the MCP react tool). One chat = assistant + folder.
- 2026-11-04 (owner): clicking a notification should take the user to that page, tab or chat. Plan: Pluto's own bubbles open the right page and item (small); a waiting/permission bubble or a badge row brings that chat's window forward (A-4, now wanted early, medium); the exact tab inside a shared terminal or the exact chat inside an editor is not reachable, and the owner was told. U-5..U-8 previews published: https://claude.ai/artifact/88MAXTqq2R1Az7kLnTKkEy
- 2026-11-04 (owner): U-5..U-8 approved from the preview. Builder's call: U-6 commit dots and U-7 Exams/Questions/Hours tabs left out (need new stored data / new screens); U-8 stores each day's plan from now on and its words stay encouraging only (a test enforces it).
- 2026-11-04 (owner-approved U-5): tile height is a minimum (rows), not a fixed height, so content is never cut; a row may leave a gap when tiles do not add up to 12.
- 2026-11-04 (owner: "go, start A-4"): click-to-go uses the process tree of the hook, not window titles; it reaches a window, never a tab or chat inside one (told to the owner before). The window handle is an opaque number carried as a last word `w=` on the reaction line (an encoded place can never start with `w=`, so old and new hooks mix safely). Pluto's own bubbles open a page only; opening the exact task or reminder needs a new navigation path and was left out. A chat whose hook finds no window gets no click rather than a wrong one.
- 2026-11-04 (owner: hand work to Codex and Antigravity while away): only tasks whose design is already decided were handed over (A-3, A-7, A-2, A-5). Anything needing a design choice or the owner's PC stays with Claude Code (FS-1, TT-1, A-8, Study, Windsurf). Other agents work on their own branches with draft PRs, never merge or release, add no dependency/setting/migration/screen the brief does not name, and report in `handover/reports/` rather than editing the five docs (avoids constant conflicts); Claude Code merges the docs. 'Away' for A-3 reuses the tracking idle limit (10 min); A-7 notifies at 25 and 60 minutes; A-2 matches chats to projects by the folder's last path segment (same-named folders collide: accepted limit); A-5 counts permission requests, not answers.
- 2026-11-09 (owner): Codex did all four handed-over tasks (Antigravity not used). Merged by Claude Code with a merge commit so the draft PRs close. Review notes: A-7 only covers Claude Code (only it sends the reply hook); A-2 matches by folder name only. Owner asked for a skip reason on routines and a daily tracker that does not look like the Diary's commit grid; the routine tracker's earlier rule (only kind words, no 'missed') stays: the reason is optional and the screen says 'skipped', never 'failed'. Typing bug: the 'work' pose and the typing pose must never look alike.
- 2026-11-09 (owner): routine tracker look = stepping stones; reasons for skipped days are optional, stored per day and routine in `ui.routine` (field `reasons`), kept with the day, counted over 30 days; wording stays kind ('skipped'). Student pack: owner asked to design it again; the earlier Study scope (2026-11-03) is reused except that month-grid looks are avoided; open questions: weekly goal per course, the unclear 'Friends tab' (left out), and one new dependency for .xlsx reading.
- 2026-11-09 (owner, Student pack and tracker round): .xlsx reading for timetable import approved as the one new dependency. Home and Setup tabs are removed from the Student pack; Study tabs become Courses, Timetable, Exams, Notes, Tasks. Stepping-stones tracker rejected; redesign previews published (Wave and Orbit), nothing built until approved. Antigravity added as a tools-only connector. Friends tab (study group) needs accounts and a backend, so it waits for P9 Online. Role mapping (Student gets Study, Developer gets Projects, Student who codes gets both) is proposed, not decided: it makes Projects role-gated, which needs the owner's yes.
- 2026-11-09 (owner, round 3 of Student pack and tracker): (1) Roles approved: Student gets Study, Developer gets Projects, Student who codes gets both by default, Something else gets Projects only; `ui.projects` overrides (built). (2) Stepping stones, Wave and Orbit all rejected for the routine tracker; round 4 previews Letters (sentence plus weekday letters plus one stacked reasons bar) and Daylight (routines grouped Morning/Afternoon/Evening under a sun arc; needs an optional time-of-day per routine). Not built. (3) Student pack v3 preview: three tabs (Courses, Timetable, Exams-notes-tasks in one); topic cards with a visible Open button; subtopics and short notes editable inline with a written marker per note; write-out mode is a two-pane editor (outline plus one big editable point, add subtopic/point); Timetable unchanged. Not built. (4) Assistants page: outside a tile only the state, Connect and Edit setup; tools, pet reactions and file paths move into the editor (tabs Tools, Pet reactions, Where it is set up). Not built; per-tool and per-reaction switches are new settings and need their storage designed. (5) Friends tab (study group) on hold, planned under P9 Online (see ROADMAP).
- 2026-11-09 (owner, assistants and Study round): assistants page is fine; per-tool and per-reaction switches are built as `mcp.perms` (off-lists by tile id; the assistant's display name maps to its tile in `perms::owner`); one choke point (`over_limit`) enforces tools, hook reactions are checked in `react_once_at` and never count as rate-limited tool calls; the `react` and `say` tools can be switched off without silencing hooks. 'Click goes to its window' off means no window is kept with the waiting chat. Study Courses redesign v4 (preview): first principle is that a student does three different jobs (see what to study, learn one topic, check exam facts), so each gets its own place: course tabs Topics / Exam and dates; Topics is a list on the left and ONE topic on the right (no accordion); a topic has a visible status control and two tabs, Outline (subtopics to tick) and Short notes (edit, written marker, ChatGPT, write-out, notebook sheet). Not built until approved.
- 2026-11-09 (owner): Course page v4 (topic list plus one topic) rejected; redesigned from scratch as two directions in one preview: A Notebook (the course reads as one editable notebook page: contents rail, topic headings with status and star, subtopics as ticked sub-headings, points on ruled lines with a written marker, Enter adds a point) and B Board (topics as cards in four readiness columns, drag or arrows, a side sheet opens one topic). Recommendation: A. Not built.
- 2026-11-09 (owner): Notebook/Board course page also rejected; the owner will get the course page designed elsewhere. Claude Code wrote the feature brief (desktop-pet-docs/design/COURSE_PAGE_BRIEF.md) and builds nothing for the Courses tab until a design arrives.
- 2026-11-09 (owner): course tab on hold for an outside design; next tasks handed to other coding agents (Kimi and others): K-1 Timetable (approved v3 look; migration 013 classes; calamine for .xlsx, the one approved dependency), K-2 Exams-notes-tasks tab (no per-exam topics until the syllabus exists), K-3 class reminders on the pet, K-4 deterministic timing tests. Same rules as the A-round (draft PRs, reports in handover/reports, Claude Code merges the docs).
- 2026-11-09 (owner: "you design the tracker", "pick some open source sounds", "do the FS-1 and TT-1 previews", "keep Friends and the release on hold"): (1) Routine tracker built as Letters (words first, weekday letters, no chart). (2) A-8 built: four moments, ten CC0 sounds from akx/Notifications, setting `pet.sounds` (on, volume, a sound per moment); sound is chosen in the pet window from a `sound` field on `pet://say`, so the focus guard and the per-reaction switches already silence it. (3) FS-1 and TT-1 previews published (https://claude.ai/artifact/2hbxTEKiZzdYuz8b3iVDeL); not built. Open question for the owner: Tab Tantrum lists tabs and goes to a tab; it does not close them for you. (4) Windsurf pet reactions: the owner asked whether to test it. Answer: yes, a 10-minute check on his PC (see PROJECT_STATUS).
- 2026-11-09 (owner: "pet should hide in fullscreen and tab tantrum should work, keep reacting, back to original position when the tab count is down"): FS-1 reduced to what already exists (hide in full screen, on by default); the three-way choice is dropped. TT-1 built as: pure rule in `pluto_core::tantrum` (rage immediately and every 20 s while over the limit, calm once when back at or under, quiet during focus or when hidden, unreadable count holds state); shell loop `src-tauri/src/tantrum.rs` every 8 s; `pet::tantrum_move` parks the pet at the top middle and restores its own spot (parked moves are not saved; `apply` does not reposition while parked); preference `pet.tantrum` {on, limit}. Earlier note that the pet would not close tabs was wrong: closing already exists in the Time page's open-tabs list (`pet_close_tab`), the bubble just opens it.

### 2026-11-18 (Claude, open to review)
- **Course page storage.** Course colour is an index 0 to 7 into a fixed palette (never a stored colour value); the badge letters come from the name. A topic holds subtopics, a subtopic holds short notes (the exam points), all in their own tables so deleting a topic or course removes what is under it. One read (`course_detail`) and one write (`course_edit`, a tagged enum) keep the IPC small. The status is only ever set by the student.
- **Exam topics.** An exam covers the topics ticked on it; none ticked means all of them. A topic of another course is ignored.
- **Deletes keep asking** (the existing rule) rather than offering Undo; the brief's "Undo" is not built.
- **Windsurf.** Not a blocker for the generic route: any app that can run a command can use `Pluto --react <reaction> --assistant <id>`. Only Windsurf's own hook file format is unverified; the editor will show the generic commands for assistants without a verified hook.
- **Timetable storage (2026-11-18, Claude).** A class stores its title so it survives deleting its course. Odd/even weeks follow the ISO week number. Import is one parser for CSV and Excel: Excel is converted to CSV text first, so both give the same line errors. Replace is one transaction. Excel uses the `calamine` crate, in the shell not the core (the core stays free of it).
- 2026-11-18 (Claude): competitor ideas (signed updates, Store listing, approve-from-screen, demo film, pre-meeting Join bubble) are recorded in `COMPETITORS.md` as options only; none is planned until the owner picks.
- 2026-11-19 (Claude): v0.6.0 scope is closed. Anything not built is on the on-hold list in PROJECT_STATUS section 00; none of it blocks a draft release. The release still needs the owner's word.
- 2026-11-19 (owner): bump to 0.6.0 once CI is green; done. Release itself stays a draft for owner testing.
- 2026-11-19 (owner): dislikes the free-resize Today tiles (U-5); restored the earlier reorder plus normal/full-width tiles. The final layout is judged at the owner's largest window (about 1185 CSS px on a scaled Windows screen) and must wrap, not scroll, when smaller. Tasks gain Missed and a month-long Upcoming with a day picker. Routine redesign waits for the owner's reference image; the design prompt was given.
- 2026-11-19 (owner): remove the Weekly report tab from Study. Colour bug root-caused to the production CSP blocking run-time style tags; fixed with a constructed style sheet. Open: Spider-Man character (Marvel trademark, cannot ship in a public release), the girl character and its reactions (P3 Characters is on hold), the new Course overview layout (waits for the owner's reference), and what "Tab Tantrum not working properly" means on the owner's PC.
- 2026-11-19 (owner): habit tracker follows the owner's reference image and must not discourage (no red, no strike-through, days to come never count). Course overview redrawn as three cards. Characters: an original spider hero ("Webb") and a restyled Mira were drawn, then the owner said "stop the characters, they look ugly"; both were removed before commit and Characters (P3) stays on hold. Spider-Man itself is a Marvel/Disney trademark and is never shipped. Mira and Raja stay out of the installer.
- 2026-11-19 (owner): P5 feature is **Calendar integration**, not .ics import. Open (owner to choose): how it connects. Options: (A) subscribe to a calendar's secret iCal link (Google, Outlook and Apple all give one; read-only, no login inside Pluto, polls a URL; recommended first step); (B) read the calendars already on the PC (Windows and macOS calendar apps; no login, platform code for each); (C) full Google and Microsoft sign-in (two-way, OAuth, a registered app and token storage; breaks "everything stays on this computer" unless tokens and events stay local). Claude recommends A then B.
- 2026-11-19 (owner): take items 1 to 5 from COMPETITORS section 7: (1) Calendar integration with a Join button, (2) Quick Actions bar, (3) approve an assistant's command from the pet, (4) assistant spend tile, (5) Launch Buddy. Release work (signed updates, Store listing, demo film) is excluded for now. Item 3 needs a written security design approved by the owner before any code. Connection method for item 1 is still open (options A, B, C above).
- 2026-11-20 (owner): wants **Google account calendar sync** (option C direction). Claude's staged plan, owner to confirm: (1) a calendar's secret iCal link first (works with Google today, no Google review), (2) Google sign-in read-only (calendar.readonly) once the Google app review is done, (3) two-way (calendar.events) only if asked. File shelf: optional, not scheduled. Quick controls, clipboard history, game strip and mute key: not added to the plan; Pluto-sized versions were described and wait for the owner's pick. Files to/from phone and phone remote: described, not decided (LAN server needed; belongs with P7 LAN).
- 2026-11-20 (owner): **skip Google sign-in for now**; keep calendar integration through the secret iCal link. **Quick controls** must cover whole-system settings, not only Pluto's. **Mute key** for both Pluto and the system microphone. Clipboard history and game strip are not added. Claude's notes: system controls are operating-system code (Windows documented for volume, microphone, Wi-Fi, Bluetooth, brightness, power plan; night light and Focus assist are undocumented and fragile; macOS partial), so they are grouped as P5b and stay Unverified until the owner tests them on Windows. P5b split proposed by Claude; owner to confirm.
- 2026-11-20 (owner): **all fixes go into the current version**; **next big item is PW: a dedicated website hosted on the internet plus a backend that counts how many users are active, with no user information collected.** Claude's design (owner to confirm the five decisions in MASTER_PLAN "PW"): anonymous daily ping with no ID (version, OS, three first-of-day/week/month flags), no IP stored, opt-in at first run with equal Yes and No, Cloudflare Pages plus a Worker and D1, privacy page written first. This is the first network call Pluto makes on its own account, so the "everything stays on this computer" wording changes.
- 2026-11-20 (owner): clipboard history, game strip (as "game mode"), keep-awake and call mode are **in P5b** (items 10 to 13), not on hold. Claude had listed them as "not scheduled" only because they were not in the owner's 1 to 5 pick; that was the wrong reading of "keep what is already in scope".
- 2026-11-20 (Claude, correcting the record): FS-1 (pet visible over full screen: Hide, Small in a corner, Stay) was never rejected. It sat at "preview awaiting the owner" and was cut back to hide-only on 2026-11-09 because it needs a PC test. It is back in the plan as the next item in the current version. Exclusive full-screen games cannot be drawn over; borderless full-screen can.
- 2026-11-20 (Claude): Tab Tantrum causes found in code: (1) Windows read only the browser in front, so the Open tabs panel (where Pluto is in front) was empty and Tantrum only worked while the browser was in front; fixed by reading the top-most visible browser window when the front window is not a browser. (2) The count included hidden and duplicate tab-strip controls; now off-screen and same-place-same-name copies count once. Whether (2) explains 3 to 4 tabs shown as 6 to 8 is **Unverified** (cannot run Windows here); the panel's "Copy tab report" gives the exact controls Pluto saw so it can be fixed precisely.
- 2026-11-20 (owner): website references chosen by Claude and shown first (openpets.dev, Finch, Forest, Raycast, Things, Desktop Goose); "use planned features also except AI for now"; Mira and Raja off the website; more characters will come; "the website colours can be changed, same like Pluto colours, keep this feature". Claude's choices, open to the owner: the page leads with the live pet demo (the one thing other pet sites don't do), Unbounded and Figtree fonts self-hosted (a privacy product should not send visitors to a font CDN), Periwinkle as the default because it is the app's default.
- 2026-11-20 (Claude, found while building the site): the app icon files (`src-tauri/icons/*.png`) draw a plain orange shape, not the bear; the site uses the bear's own head from its sprite instead. The Mac build runs on `macos-latest`, so the .dmg is Apple silicon only; the site says so and does not promise Intel.
- Open for the owner (website): domain name; Cloudflare Pages account; whether the GitHub repository is public (download links and "Source code" need it); whether to delete Mira and Raja from the app as well (they are already left out of the installer).
- 2026-11-20 (owner): **delete Mira and Raja from the app** too. Done 2026-11-21: `packs/mira`, `packs/raja`, `People.tsx`, their turned views, reactions, and the test lists. They were never in the installer, so no installed copy loses a character.
- 2026-11-21 (owner asked): rename the app to **Orbit**? Claude's check, not legal advice: **not recommended.** At least 15 apps already called Orbit, many in productivity (tasks, habits, daily planner, time and invoicing); pending US software filings for ORBIT (Orbit App LLC, Class 9, filed 2025-11; Orbit Endeavors, approved for publication) and UK Class 9/42 filings (Orbit Creative Technologies, Orbit Intelligence). Domains (Namecheap, 2026-11-21): orbit.com, orbit.app, getorbit.app (reserved), orbit.pet, orbitdesk.app taken; orbitpet.com for sale at $3,088; orbitpet.app free. Pluto by comparison: no live PLUTO productivity or desktop-companion mark found in a quick search (Pluto Financial Services has a pending Class 9 filing for banking software; Pluto TV is streaming); pluto.app is for sale at $48,000; **getpluto.app, hellopluto.app, meetpluto.app, plutopet.app, plutodesk.app, plutocompanion.app are free** (about $7.48 the first year, $22.98 after). quorbit.com is taken (since 2007), quorbit.app is free; tomodo.app and tomodo.com are taken. Renaming also means a second identifier change and data carry-over (the first was from LOAF). Recommendation: keep Pluto, register getpluto.app (or hellopluto.app), and use "orbit" as the name of the website's orbit scene, not the product. A trademark search by a lawyer before launch either way.
- 2026-11-21 (owner): **the name stays Pluto.** Website v2: the home page tells one story (problem, try it, a day with Pluto, trust, install) and the 3D serves it: the hero is a sunrise over Pluto with the bear on the horizon, not a decoration. The full feature tabs and the Coming next sketches moved to `features.html`. Claude's choices, open to the owner: pages built by a small generator with the output committed (no build step for hosting), the download buttons stay in the hero and the finale, and the privacy page states only what the code shows (tests check each claim).
- 2026-11-23 (owner): **remove "open source" from the website; a paid plan with AI comes later.** Done: no "open source", MIT or source-code link anywhere on the site (a test keeps it so). **Open for the owner, not decided by Claude:** (1) the code is still under the MIT licence in the repository, and earlier releases were published under it; removing the words does not change that. A closed or paid product needs a licence decision (keep MIT and sell AI as a service, change the licence for new versions, or make the repository private); (2) the download links point at GitHub releases, which visitors can open only if the repository is public; (3) the AI runtime decided earlier is "local + bring your own key; we never pay" (P8 table), which a paid AI plan would change. The pricing page shows no price and says "Not decided yet".
- 2026-11-23 (Claude, open to the owner): the pointer guide is on by default for mouse and trackpad visitors, sits below and beside the pointer, never takes clicks, goes see-through over buttons and links, and is off on touch screens and with reduced motion. The website's dressing room uses the app's own accessory drawings (copied by a test) and the app's placement rules, so what visitors try on matches the app. `characters.html` keeps its file name and is labelled "Pet library".
- 2026-11-24 (owner): **user counting changed: no yes/no question, count downloads from the website and active users, show both in a separate admin dashboard; the opt-in, ID-free design is dropped** (it undercounted and was easy to fake). New design in MASTER_PLAN PW "Revised plan": random install ID on by default, registration token, daily ping, download redirect counter, Cloudflare Worker + D1, admin site behind Cloudflare Access. Claude held one line and the owner may overrule it: **Settings keeps a switch to turn the count off** (no question is asked; the switch is there for people who look). Website privacy text changed the same day; the site must not be deployed before the count ships. Open: domain name, Cloudflare account, whether the admin dashboard shows country (not collected unless the owner says so).
- 2026-11-24 (owner): **no off switch for the count for now**; it records only whether the app is active. A "show when I'm active" choice comes with the Friends tab, like read receipts. The website keeps "Your day stays on your computer" and says the only thing kept is active or not. Claude disagreed and the owner decided: with an install ID and no way to stop it, a visitor who reads the privacy page closely may call it hidden tracking, and in the EU a pseudonymous ID with no way to object is a legal risk; revisit before launch there.
- 2026-11-24 (owner): **count website downloads as installs.** Built as a funnel instead: Downloads (website) → Installs (first open) → Active, all three on the dashboard. A download alone is not counted as an install (repeat downloads, files never opened, bots).
- 2026-11-24 (owner): the pet's hover card gets a small sun/moon button that switches the app between light and dark; the website shows the same hover card when you hover the pet. The Character page keeps the preview in view while you choose (sticky column on wide windows, small mirror on narrow ones).
- 2026-11-24 (owner): Character page order is preview, reactions, then characters or outfits (owner picked "reactions under the preview" in a two-column layout). The bear keeps all its poses; no reactions removed (owner: "keep the reactions, do nothing").
- 2026-11-24 (owner): **Follow my pointer** in the app, off by default, fixed small size. Claude's choices, open to the owner: 24 px beside the pointer (never under it), eases after it instead of sticking, paused while the card or a bubble is open, during a drag and while Tab Tantrum has parked the pet; positions are not saved while following.
- 2026-11-24 (owner): start the backend. Built: `server/` (Cloudflare Worker + D1) and `admin/` (static dashboard behind Cloudflare Access). Claude's choices, open to the owner: Cloudflare (free tier, no server to run), the admin site on its own host with the API under `/api` on the same host (so Access protects both), the token is derived from the scrambled install number (a ping without a hello is refused; hellos are rate-limited at Cloudflare's edge), and a spike warning when new installs per hour jump.
- Open for the owner: auto-updates. Possible without accounts (Tauri updater with a signing key the owner keeps); earlier excluded (2026-11-19). Needs a yes before building.
- 2026-11-24 (owner): no domain for now; the owner will give a Cloudflare account. Claude's choice, open to the owner: deploy on Cloudflare's free addresses (website on `*.pages.dev`; counting server and admin site as two Workers on `*.workers.dev`, admin behind Cloudflare Access) and move to a bought domain before taking payments. Free names (is-a.dev, Open Domains, EU.org) were checked; none is recommended for a paid product because they can be withdrawn and have their own rules. Cloudflare keys go into the session's secure credential form or `wrangler login`, never into chat.
- 2026-11-24 (owner): admin dashboard as tiles. Claude's choices, open to the owner: Windows blue, macOS orange, Linux aqua everywhere; retention as a one-hue heat map; a spike warning when new installs in one hour are 20 or more and five times the 48-hour average.
- 2026-11-24 (owner, for later): AI features will need Supabase. Plan unchanged from P9: Supabase for sign-in, subscriptions and a small server that holds the AI provider key; the free app keeps working with no account, and counting stays on Cloudflare.
- 2026-11-25 (owner: "build the app hello and ping"): Claude's choices, open to the owner: the install number lives in `count.json` beside the database, not in it (so a backup restored on a new computer counts as a new install, not the old one); the day is the UTC day, matching the server; a check every hour while open; only release builds with `PLUTO_COUNT_URL` set send anything; "Delete all data" does not reset the install number (it identifies nothing; say if you want it reset too).
- 2026-11-25 (owner: "continue building next phase"): P5 started with item 1, Quick Actions. Claude's choices, open to the owner: Ctrl/⌘+K inside Pluto, Ctrl/⌘+Shift+Space from any app (Ctrl+Shift+K would take over Firefox's console and VS Code's delete line); Enter on typed text adds it as a task; results search tasks, notes and courses.
- 2026-11-25 (owner: "continue building next phase"): P5 item 2, Launch Buddy. Claude's choices, open to the owner: sets live in Settings (not a page of their own) and open from Quick Actions; apps (.exe, .app, shortcuts) open, but scripts and installers are only shown in their folder (same rule as Project links); at most 20 items; focus after is No, 25, 50 or 90 minutes. Ctrl/⌘+K stays "search notes" on Notes and Archive (its existing meaning) and opens Quick Actions everywhere else.
- Open for the owner: the frontend dependency audit fails on Tiptap 2 (note editor, GHSA-cp6q-959q-f8rh, moderate; fixed only in Tiptap 3). Claude's recommendation: upgrade the editor to Tiptap 3 as its own change with a Markdown round-trip test, rather than adding an audit exception. Proposed as a separate task.
- 2026-11-26 (owner): declined giving Claude a Cloudflare API token. Deploy goes through the Cloudflare website by hand: Claude ships a one-file bundle of the server (`server/dist/pluto-api.js`, kept current by a test) and click-by-click steps. The admin site's deploy is planned after the counting server works.
- 2026-11-27 (owner: "if they click download, the application should install directly, not redirect to GitHub"): a web page cannot install software by itself (browsers forbid it). Claude's choice: the button downloads the installer at once through GitHub's direct-download link for fixed-name files; the person then opens it. The counting server address keeps the owner's spelling "desktop-productivty".
- 2026-11-29 (owner: yes to the Tiptap 3 upgrade). Claude's choices: notes keep being stored as Markdown; HTML typed in a note is kept as text (safer than Tiptap's default of turning known tags into formatting); a bare web address is saved bare; trailing empty paragraphs are not added. Known and accepted: two neighbouring lists with different bullet symbols merge into one list after two saves.
- 2026-11-29 (owner: "continue building next set of features"): P5 item 3, calendar. Claude's choices, open to the owner: the link is kept in Pluto's settings on this computer (it is a private address); events appear in the Tasks page's 7-day view, not yet on Today; the reminder comes 5 minutes before and only for timed events; refresh every 10 minutes; a calendar bigger than 5 MB is refused.

- 2026-11-29 (owner): Today tiles get free resize again (U-5), reversing the 2026-11-19 "restore previous version" choice. The dashboard window opens at 1180×760, which is also its largest size; it can only be made smaller, with maximize off. Claude's reading of "fullscreen is default size it opens… cannot be maximized" is open to the owner.
- 2026-11-29 (Claude, open to the owner): the resources badge sits under the dashboard sidebar, not on the pet, and its switch is in Settings → General. It reads every 3 s while the dashboard is visible. Amber from 70 %, red from 90 %; battery amber under 20 %, red under 10 %.
- 2026-11-30 (owner): U16 settled as option d. The privacy radar report lists visited sites and known tracker companies only; no browser extension.
- 2026-12-03 (owner): Profile lives on Character (bottom), Launch Buddy on Today (a tile), not in Settings. Try-it prompts fold under each capability on Assistants; installed assistants first. Claude's reading, open to the owner: the window's largest size 1226×790 assumes the owner's display runs at 125 %; and choosing a role resets the Student pack and Projects ticks to that role's defaults.
- 2026-12-03 (owner, later): your profile in Settings, only the pet's profile on Character. East of the pet compass is Quick add (for now). Claude's choice, open to the owner: idle animation rests 6 s between loops to cut CPU and GPU use.
- 2026-12-03 (Claude, open to the owner): the compass panels open where the card opens (above or below the pet), not to the pet's left and right, so the pet window doesn't grow sideways and cover more of the screen. The buttons sit on the pet's top, left and right edges. Hovering the pet still opens the card first.
- 2026-12-03 (owner): release 0.6.2 for testing; the dashboard is closed for real when put away to free its memory, at the cost of about a second to reopen.
- 2026-12-03 (Claude, open to the owner): the website shows the install count only from 25 installs up, counting every install that ever said hello (not only active ones).
- 2026-12-03 (owner): install count on the website from 10 installs. Admin dashboard signs in with a long password (`ADMIN_KEY`) instead of Cloudflare Access, which asks for a card.
- 2026-12-03 (owner): calendar through the iCal link (with a guide on Tasks) and through assistants; Google sign-in stays out. Claude's choice, open to the owner: the ready-made calendar is Google's public Holidays in India.
- 2026-12-03 (owner): skip FS-1; continue P5b. Claude's choice, open to the owner: keep-awake lives in the pet's right-click menu with 30 min / 1 h / 2 h / until off, and is never remembered across restarts.
- 2026-12-03 (owner): new character = a cute human girl in the owner's reference style; the owner generates the sprite sheet with an image tool in Pluto's 8x9 grid and Claude packages it. No copyrighted characters (Doraemon, Jaggu), no back-turn shake for a human character.
- 2026-12-04 (Claude's choice, open to the owner): call mode = "microphone in use" from Windows' privacy record (no camera, no app list, no audio access); on by default; pet fades to 35% and skips reactions, reminders still show. macOS/Linux: no detection yet (macOS has no public "mic in use" API without extra permissions).
- 2026-12-04 (owner: "ok" to clipboard history as proposed; "build all 3"). Claude read "all 3" as clipboard history, game mode and quick controls (approve-from-pet needs a security design first; assistant spend not started). Claude's choices, open to the owner: clipboard history lives in a Today tile (copy back, make a task), 25 items, Windows only for now; game mode = reminders wait while any app fills a screen (no game list yet); quick controls start with speaker volume, mute and the Mic button in the System tile, Wi-Fi/Bluetooth/brightness later.
- 2026-12-04 (owner: "quick controls part 2"). Claude's choices, open to the owner: Wi-Fi, Bluetooth, brightness and power plan sit under the volume row in the System tile; brightness and the plan go through PowerShell/powercfg (a short hidden process, about a second) rather than more COM code; power plans offered are Windows' three built-in ones (on many new laptops only Balanced exists, so the others fail with a message); night light and Focus assist left out as undocumented.
- 2026-12-04 (owner: "assistant spend tile, approving an assistant's command from the pet"). Claude built the spend panel and, per the plan's rule, wrote the approval security design (APPROVE_FROM_PET_DESIGN.md) instead of code; open: owner to approve it. Claude's choices, open to the owner: spend shows tokens only, no money; panel on the Assistants page; Claude Code and Codex logs only.
- 2026-12-04 (owner: "go, do items 1-5, do the 2 steps, write the security review"). Approve-from-pet built with both steps (show and go to terminal; Allow/Deny on the pet). Claude's choices, open to the owner: 55 s answer wait (Claude Code hook timeout 60 s); 0.7 s arming delay; at most 5 waiting; deny-list per window now, allow-list later; Pluto refuses to open the pipe if it cannot build the access list. Open for the owner: code signing (cost), whole-database encryption, signed auto-update.
- 2026-12-04 (owner: "release 7.0", read as 0.7.0): version bumped; the release workflow builds a draft; the owner tests and publishes. Owner asked for character prompts including Zoro: Claude declined Zoro (One Piece, copyrighted, same rule as Spider-Man) and offered an original swordsman; prompts in desktop-pet-docs/design/CHARACTER_PROMPTS.md. P3 stays paused until the owner brings sprite sheets.
- 2026-12-04 (owner): skip the character process for now; focus on bringing AI into the pet (P8); update the website with the app's updates. Claude's choices, open to the owner: website calls the P5/P5b features "New in 0.7.0 … being tested now" (not "available") until 0.7.0 is published; Pluto's own AI stays "Coming soon". Open for the owner: AI provider and who pays (see the chat of 2026-12-04).
- 2026-12-04 (owner): Settings back to two tabs (Main settings, Profile); Quick controls separate from System and on the compass east instead of Quick add; Time tile must show the top 3 apps and websites; no empty space by Focus; quick controls felt slow. Claude's choices, open to the owner: the Profile tab holds Your profile and Help; a browser's sites are listed only under Websites (the nested list under Chrome is gone from the tile); Quick add's code is kept but no longer on the compass; the pet window is allowed the seven quick-control commands (a narrow exception to the 2026-12-04 window rules).
- 2026-12-04 (owner asked to move the compass off the pet because the pet stops responding): Claude kept the compass; the cause is the stale click area (any window resize triggered it, the hover card too), fixed instead. Open to the owner if it still happens after the fix.
- 2026-12-04 (owner): bump to 0.7.1 for the test; AI later (provider decision still open).
- 2026-12-04 (owner: "keep them in the hover card … ensure correct design for click and hover", bump version): compass removed; Today/Launch/Controls are buttons on the hover card, on the edge nearest the pet; click pet = dashboard, double-click = hide, right-click = menu, hover = card. Claude's choices, open to the owner: buttons labelled Today, Launch, Controls; card opens on Today every time; with the hover card switched off, Launch and Controls live on the Today page only. Compass code (CompassButtons, Quick add) kept unused for now.
- 2026-12-04 (owner): waiting chat click didn't bring Claude up; quick controls values wrong; show which app uses most memory, battery or CPU. Claude's choices, open to the owner: top 3 by CPU and by memory in the System tile, grouped by app; no battery per app (Windows doesn't offer it to other apps); a chat with no known window says so on click.
- 2026-12-04 (owner asked whether the dashboard memory change caused the freeze): yes. Claude kept the memory saving (dashboard destroyed when closed) and moved the rebuild off the main thread instead of reverting it. Open to the owner: if any freeze remains, the fallback is to hide the dashboard instead of destroying it (more memory, no rebuild).
- 2026-12-04 (owner: "in tasks page i want 7 days view and 30 days view, for all months same as calender view - dont release build without asking me"). Claude's choices, open to the owner: "30 days" built as the calendar month (1st to last day, weeks from Sunday like the task editor's month picker) rather than a rolling 30 days, so each month is one page; the 7-day view keeps starting today and moves a week at a time; three items per month cell with "+N more". Owner rule now in CLAUDE.md: never bump the version or start a release build without asking first.
- 2026-12-04 (owner: "diagnose this error properly"). Claude's choices, open to the owner: a main-thread hang detector logs (never acts) after 8 s without an answer, naming the last command; "+N more" in a Month cell switches to the 7-day view starting that day rather than opening a pop-up.
- 2026-12-12 (owner: "push to your maximum, improve the website UI … 3D interactive elements"). Claude's choices, open to the owner: the first change is a hero that shows the product (3D-tilted real screen + live pieces) rather than a 3D library, because the old hero never showed the app and there is no 3D pet model yet; CSS 3D only (no three.js, no CSP change); the "Big universe." headline made smaller to fit beside it. Open questions for the owner are listed in `WEBSITE_UI_PLAN.md` (version line 0.6.2 vs published 0.7.x, a real 10-second capture, 3D route A or B, shorter page, colour dots).
- 2026-12-12 (owner: "this is moderate … I want outstanding UI, real 3D elements"). Claude's choices, open to the owner: three.js bundled and self-hosted (CSP unchanged, ~150 KB gzipped, lazy) rather than a CDN; the 3D bear is built from shapes in code because there is no 3D model (a designed glTF can replace it); 3D only on screens ≥ 861 px with WebGL 2, motion allowed and no Save-Data, the flat stage everywhere else; `three` added as a dev dependency.
- 2026-12-12 (owner: "keep the bear that tells the story", "bear drop from above to below", "do all the necessary changes"). Claude's choices, open to the owner: one fixed page-wide 3D layer with the bear standing in each 2D bear's place (the 2D bears stay underneath, invisible, so their buttons and bubbles keep working); the dress-up section keeps its 2D pet (outfits are drawn for sprites); the pointer-following guide pet is hidden on desktop while the story bear runs (two bears on screen read as a mistake); no video yet: the only honest one is a real capture from the owner's PC.
- 2026-12-12 (owner: "remove the Pluto screen in hero", "bear looks AI generated, render it smoothly"). Claude's choices, open to the owner: the four live cards stay in the hero without the screen; the bear is moulded in code (marching cubes, three.js addon) rather than waiting for a designed model; its look is a plush toy (matte fabric, glossy eyes) to match the 2D bear.
- 2026-12-12 (owner: "remove those tiles, time tile, timer, other tiles in hero section"). Done in both the 3D hero and the flat fallback; the headline goes back to its original size, since nothing sits beside it now.
- 2026-12-12 (owner: bear half cut when it drops near the top, follow-pointer not working, 3D bear slow to load). Undid Claude's earlier choice to hide the guide pet while the story bear runs: both show now. Near the header the bear shrinks to fit rather than drawing over the header.
- 2026-12-12 (owner: plan 24 ideas; "should we do credentials, or does it take extra space and memory?"). Claude's recommendations, open to the owner: order P5c updates and reliability → P5d dashboard and Time → P5e developer workspace → P8 AI → P9 online → P10 computer use. Credentials: space and memory are negligible (a record is a few hundred bytes); the cost is risk, so keep the owner's 2026-11-02 design (values in the user's own keys file, never in Pluto's database), add env templates and rotation reminders, OS keychain only if users ask. Auto-update does not wait for code signing (the Tauri updater has its own key). Character unlocks only for new characters (the site promises today's five are free). Leaderboards opt-in and by consistency, never hours.
- Open for the owner (2026-12-12): (1) agree the order above; (2) sign off the Time tab view list in `ROADMAP_2026-12.md`; (3) create the updater key pair when M-UPD starts; (4) the AI provider (unchanged).
- 2026-12-12 (owner): credentials store **values** too, "encrypted or separate from the database, leak-proof"; this replaces the keys-file design of 2026-11-02. Claude's design, open to the owner: separate `vault.bin`, XChaCha20-Poly1305 per value, vault key in Windows Credential Manager / macOS Keychain, optional password via Argon2id, auto-lock, Rust-only access, reveal/copy from the main window only, clipboard cleared after 30 s and kept out of clipboard history, never in logs/exports/MCP/AI, canary tests. Honest limit: malware running as the user is out of reach of any app. Also: old P5d removed (only rich Time analytics, FR-115); FR-16 held until AI; FR-121 removed; FR-17 parked (recommend dropping); phone ↔ PC file transfer planned as P5f (FR-123).
- 2026-12-12 (owner: "plan and research how we can bring in AI into Pluto"). Claude's recommendations in `AI_PLAN.md`, open to the owner: local + your own key first (free, no accounts), Pluto Cloud (paid plan) in P9; local engine = llama.cpp `llama-server` sidecar downloaded on first use, Ollama used when already installed but never required (its installer is 1.9 GB); default model Qwen3.5-2B or Gemma 4 E2B (both Apache 2.0), picked by the M-AI0 spike; AI reuses `mcp::read`/`mcp::write`, writes only as proposals you confirm; AI off by default; diary, vault values, window titles and clipboard history never sent; first feature Ask Pluto (FR-124). Open for the owner: the contradiction between "we never pay for AI" and the website's paid AI plan — which ships first.
- 2026-12-29 (owner): characters are **un-paused**: nine new ones from the owner's two concept pictures, made with a reusable Character Studio skill; previews are shown to the owner before any animation. New characters unlock through invites, cosmetic only, both people rewarded after real use. Waitlist near the paid plan and wherever it fits.
- 2026-12-29 (Claude's choices, open to the owner), invites: "real use" = the friend's install open on 3 different days after entering the code; only installs 14 days old or younger can enter one; one credit each; one credit = one of the nine, your choice; at most 9 rewards; no swapping codes. The first five characters stay free. A second install on one PC can't be caught without keeping addresses or fingerprints, which the privacy page rules out; accepted, because the prize is a cartoon.
- 2026-12-29 (Claude's choices, open to the owner), waitlist: kept on our own server, not a mailing service; the wish question doubles as a test of what people would pay for, with "bring a project back" and "client report" first.
- 2026-12-29 (Claude's recommendations, open to the owner), `REVENUE_PLAN.md`: charge freelancers, not students; first paid product = Resume + Worklog, which needs no AI and no server; Pro $6 a month or $48 a year, founding offer $39 once for 200 people; nothing free today becomes paid. `FREEFALL_STUDY.md`: do not embed Freefall or build screen control now; take its safety rules (one gate, a list that always asks, a stale check) for Pluto's own writes and approvals.
- 2026-12-29 (Claude's choices, open to the owner), previews: parts that float in the concept art now touch the body (Puddle's rain cloud, Linklings' ring, Glitchbit's pixels), Jelli's tentacles are thick and solid, and Patch carries one satchel, because loose or thin parts vanish or break at desktop size. All nine were made with one image tool so they match.
- 2026-12-30 (Claude's choice, open to the owner): security updates change only the affected packages. `cargo update` also moved unrelated links to older `windows-sys` versions and `pnpm update` pulled in newer rollup and babel; both were left out. No advisory is ignored.
- 2026-12-30 (owner): the **nine characters of collection 1 are approved** as shown. Eleven more are asked for (collection 2: Axie, Lumi, Waddles, Prickles, Ember, Sunny, Moony, Echo, Mallow, Nib, Wobble), preview first. **Invites: two successful referrals unlock one character.** The waitlist goes live. Cloudflare's production deployments are fine; the failing checks are branch previews only.
- 2026-12-30 (Claude's choice, open to the owner), invites: the friend keeps one character for joining, because the owner's first brief asked for rewards on both sides and the new rule only speaks about referrals made. "Successful" stays: open on 3 different days.
- 2026-12-30 (owner): no Gemini API key for this project (declined); the Gemini CLI is on the owner's PC only.
- 2026-12-30 (Claude's choice, open to the owner): collection 2 is **modelled in 3D** (Blender's Python package) instead of generated. Free, no account, really transparent, and one posed model gives the same character in every frame, which is where image tools fail. The owner's pictures were used as ideas only: several look like stock art, so nothing is traced and no picture of theirs is in this public repository. Echo in particular is redrawn from scratch.
- 2026-12-30 (owner): **all eleven characters of collection 2 are approved.** With collection 1 that makes twenty; next are the nine rows and one special each.
- 2026-12-30 (Claude's choice, open to the owner): the website shows the twenty as "not in the app yet", with the invite rule called a plan, so nobody downloads Pluto expecting them.
- 2026-12-30 (Claude's choice, open to the owner): the admin site's branch previews get no connection to `pluto-api`. A preview address is open to anyone who has it and has no password set, so it must not reach real numbers.
- Open for the owner: the name **Axie** (Axie Infinity is a game whose creatures are based on axolotls, so the name can bring a trademark complaint; rename before it ships). Freelancers first, yes or no; seller of record; code signing now. A special with its own animation needs a small addition to the pack format (a separate strip), because today a special plays one of the nine rows; planned as part of integration.
- 2026-12-30 (owner): the **end goal for Pluto is a privacy-first local memory for AI tools, turned into a business**: a free part limited by retrievals, a subscription that keeps background monitoring going, monitoring stops when it lapses (from the owner's research file, which is not in this public repository).
- 2026-12-30 (Claude's recommendations, open to the owner), `BUSINESS_MODEL.md`: keep "monitoring is the subscription" and "stop on lapse, the past stays yours"; replace the retrieval limit with "free searches what is still on your computer, Pro keeps it", because searches cost nothing and competitors don't limit them; $9 a month or $79 a year, ₹399 or ₹3,499 in India; founding offer $39 for the first year instead of for good; test demand before writing licence code.
- Open for the owner (2026-12-30): the free limit (what is kept, or a count of lookups); freelancers who use AI coding tools as first customers; **the Pro part in a private repository** (this one is public and MIT, so a paid part here could be copied with the check removed); prices; when to do the character animations.
- 2026-12-31 (owner): **the business plan in `BUSINESS_MODEL.md` is accepted**, with a wish for a concrete piece of software people already pay for. **Dropped:** more than one pet at once; commit dots per project. **Wanted:** the Hours tab, P5c, Time analytics, P5e, all twenty characters moving, a plan for P9 with sign-in. **On hold:** P6, P7, P8; P8 will be in the paid plan and work with local models. After this list: PM.
- 2026-12-31 (Claude's choices, open to the owner), characters: the eleven of collection 2 come with the installer for everybody; the nine of collection 1 are the ones invites unlock (the server's list already says so), so their packs are in the repository but not in the installer until the invites page exists. A special can have its own eight pictures (`special.webp`); packs without one still play a regular row.
- 2026-12-31 (Claude's choices, open to the owner), updates: Pluto asks GitHub once a day for the newest version (can be turned off) and downloads only when told to; it never restarts by itself; a package is checked against the announced version and never goes back to an older one. Off until the owner's key is in.
- 2026-12-31 (Claude's choice, open to the owner), Hours tab: counts only the focus timer on tasks of that project. Guessing a project from window titles would put wrong hours on a client's page.
- 2026-12-31 (Claude's choice, open to the owner), privacy wording: the sentence "we don't take any data" is not used for accounts, because a sign-in is data. True sentences are in `ONLINE_PLAN.md`.
- 2027-01-01 (Claude's choices, open to the owner), vault: built to the design of 2026-12-12; what it can't protect against is in `VAULT_THREAT_MODEL.md`. The choices a person notices: (1) with a vault password the key leaves Credential Manager / the Keychain, so a forgotten password means the values are gone; (2) it locks after 15 minutes without use (5, 15, 30 or 60), and when the PC sleeps or its screen is locked; (3) setting, changing or removing the password encrypts every value again with a new key; (4) importing a `.env` never replaces a value already in the vault; (5) storing a new value clears a due date that has passed unless a new one is picked; (6) deleting a project keeps its credentials; (7) erasing the vault keeps the names; (8) a shown value hides after 30 seconds and is copied only with the button; (9) on Windows the npm and pnpm versions are read from their files, not by running them.
- 2027-01-01, vault, known limits (not solved): on a Mac the key is wiped when it wakes, not before it sleeps; a power cut during a `.env` write can leave `.env.pluto-new` with the values until the project is next opened; putting back an older, complete `vault.bin` is not noticed; Linux has no key store here, so a password is required and Copy is refused.
- Open for the owner (2027-01-01): the one-time "Limits" licence as a second offer in the payment test, yes or no (`PAID_USE_CASE.md`); publisher name for the Store, own or Quorbit Technologies (can't be switched later); adults only for sign-in and the other questions in `ONLINE_PLAN.md`; **a new name for Axie before a release contains it**; the update key.
- 2027-01-01 (owner): build throw and wander, and the invites page in the app; **test whether people pay before building Memory and Pro**, and do that next; Cloudflare's preview builds for the website are off.
- 2027-01-01 (Claude's choices, open to the owner), throw and stroll: no gravity (a pet that always falls to the bottom would cover the taskbar side of the screen): it slides, bounces softly and stays where it ends. Throw is on, stroll is off. A stroll stays within about 240 px of its own spot, which is not overwritten; it never strolls while you point at it, while its card is open, or while it follows the pointer. A throw passes between touching screens only when they use the same scale.
- 2027-01-01 (Claude's choices, open to the owner), invites: the nine characters can be looked at before they are unlocked; choosing one asks first and can't be swapped; once "Get my code" was pressed, the page asks the server by itself when it is opened. The server's own sentences are never shown, only Pluto's. The packs are files on the computer, so somebody determined can copy one; that is accepted.
- 2027-01-01 (Claude's choices, open to the owner), payment test: the page stays closed until real payment works, because visitors spent on a page that can't take money prove nothing. Both offers open together or not at all. No renewal by itself for the $39. The page names free tools as an alternative.
- 2027-01-01 (owner): won't test from source, the PC has no disk space for it. Claude's recommendation, open to the owner: a draft release (0.8.0) next, so the test is one small installer; no version bump until the owner says yes.
- 2027-01-01 (owner, later the same day): **invites unlock the characters in a fixed order, one friend for each; nobody chooses.** "If a person wants 20th character, should invite 20 people." Replaces "2 friends = 1 character of your choice" (2026-12-30) and "eleven for everybody, nine to unlock" (2026-12-31). The order is the owner's own numbering: 1 Linklings, 2 Patch, 3 Glitchbit, 4 Scrib, 5 Zip, 6 Puddle, 7 Mushi, 8 Jelli, 9 Astro, 10 Axie, 11 Lumi, 12 Waddles, 13 Prickles, 14 Ember, 15 Sunny, 16 Moony, 17 Echo, 18 Mallow, 19 Nib, 20 Wobble. None was in a release, so nobody loses one.
- 2027-01-01 (Claude's choice, open to the owner): a friend who joins through a code still starts with the first character. It counts as their first step, so they need 19 friends of their own for the twentieth.
- 2027-01-01 (owner): **the four small extras are on hold** (weekly full backup, "Now strip" beside the pet, Exams and Questions tabs in a project, Windsurf's own hook format).
- 2027-01-01 (owner): **in the paid plan:** "see your Claude and Codex limits before they stop you", and making your own character. The Character Studio skill is already public under MIT, so the skill itself can't be sold; what is paid is a guided "make your own character" inside Pluto (Claude's reading, open to the owner).
- 2027-01-01 (owner): **sign-in stays in the plan**, and the privacy page says exactly what would be stored. After it: sharing characters, friends, leaderboards, group projects. Leaderboards (Claude's choice, open to the owner): inside a group, off until you switch yours on, one number a week: days with a focus session. Replaces "ranked by study hours" (older decision), because hours must never leave the computer.
- 2027-01-01 (owner): **submit Pluto to the Microsoft Store**; the package it needs (MSIX) gets built.
- 2027-01-02 (Claude's choices, open to the owner), Microsoft Store copy: one program for both, which finds out while running whether it is a package; it starts with a *copy* of the website copy's data and the two never share a database; the vault's key stays in Windows' Credential Manager, where both copies read it, so changing the vault password in one locks the other out of its old copy; the Store's version number is one major higher (0.8.0 is 1.8.0.0), because the Store refuses a 0 in front.
- 2027-01-02 (owner): PR 14 merged. **Version 0.8.0 contains everything that is built so far.** Its "What's new" text is written; the version number itself changes only after the owner's yes, because that starts the build.
- 2027-01-02 (owner): **"see your Claude and Codex limits before they stop you" is for later, not now.** It stays in the paid plan. Consequence (Claude): both offers on the closed payment page (`website/early.html`) lean on it or on work the research advises against, so the page stays closed until the owner picks what to test.
- 2027-01-02 (checked): **"Axie" is a registered trademark of Sky Mavis**, also for downloadable software and toys ([filings](https://trademark.justia.com/owners/sky-mavis-pte-ltd-4567990)), and its game's creatures are like axolotls. The character needed another name.
- 2027-01-02 (owner, later): **use some other name, and no release build yet: get things ready first.** Claude chose **Gilly** (an axolotl's frills are its gills), open to the owner: one web search found no axolotl character, pet app or toy called that; not a legal check. Renamed everywhere, the pack's id too, because no release contained it. Older entries here keep the old name.
- 2027-01-02: unfinished work was lost when the cloud machine was replaced, and rebuilt the same day with the owner's yes. From now on finished parts are pushed at once.
- Open for the owner (2027-01-02, from `REVENUE_RESEARCH.md`): test a **live strip** ($9.99 once) instead of the two offers in the payment test? Take the $39 worklog offer off? Ask the payment company in writing whether it accepts a page that sells something not ready yet.
- Open for the owner (2027-01-01): the **date** both offers are promised for, and whether you will really refund everybody by hand if it is missed; the payment company (seller of record); the prices $9.99 and $39.
- 2027-01-02 (owner): **a help page, and `pluto.desktop@gmail.com` is Pluto's address** for contact and branding. Built. The mailbox is at Google, and the privacy page says so.
- 2027-01-02 (owner): wants one-time codes, password recovery and news sent to users by email. **Claude's advice, open to the owner:** (1) sign-in stays optional, as the privacy page promises; nothing that works today may need it. (2) No passwords at all: a code by email or GitHub, so there is no password to steal or recover. (3) The app can't send from a gmail.com address, because that needs a domain we control; buy one before any email is sent. (4) News only to people who asked for it, with a way out in every message. (5) Buying needs an email address for the licence, not an account.
- 2027-01-02 (owner): **Razorpay** for payments. Before setup, get two answers in writing (`PAYMENTS.md`): whether they accept a downloaded app (their terms name "software download"), and foreign buyers (an individual can take those only through PayPal). First stage is a hosted payment page, which needs no key. Every secret is typed by the owner straight into Cloudflare; none goes through a chat or the repository.
- 2027-01-02 (owner): **the help page belongs in the app, and sign-in too; the owner sets up Resend for email.** Built. Claude's choices, open to the owner: (1) one way in, a six-digit code by email, no passwords; GitHub sign-in isn't built. (2) The server never stores an address, only a scrambled form, so sign-in can't send news. (3) A server and database of its own, apart from the anonymous count. (4) 18 or over, as in the plan. (5) At most 90 codes a day for everybody, because Resend's free plan allows 100 emails. (6) It stays closed until the owner sets the secrets; Claude advises opening it together with friends, not before, and after the lawyer's answers. (7) Help in the app replaces the Guide list in Settings; the website keeps its own page for people who can't open Pluto.
- 2027-01-02 (owner: "these calculations are wrong?"): yes. India's prices now follow one rule, a bit under half of the dollar price: $9 and ₹399 a month stay, the strip is **₹449 once** instead of ₹299, and $39 is ₹1,749 (`BUSINESS_MODEL.md`). Open: whether to give India a discount at all.
- 2027-01-02 (owner): **no new features until everything built is finished and ready for production.** Antigravity CLI and Copilot CLI write the code; Claude Code splits the work, reviews, fixes and merges (`handover/README.md`, round R). The company name is **Swayam Krushi Labs** instead of Quorbit Technologies; older documents keep the old name as history.
- 2027-01-02 (owner): **the repository will become private.** Claude's advice, open to the owner: not before the downloads have a public home. Every download button (`scripts/site-pages.py`, `server/src/api.ts`) and the app's own updates (`src-tauri/tauri.conf.json`) point at this repository's releases, and a private repository answers strangers with "not found". Steps in `UPDATES.md`, "Before the repository goes private". Code already published under MIT stays MIT for whoever has a copy.
- 2027-01-02 (owner): **sign-in is optional, and some features will need it.** Claude's proposal, open to the owner: only what can't work without knowing who you are: friends, sharing characters, leaderboards, group projects, the paid plan. Nothing that works today. Signing in on the website with the app confirming it comes after the first email code has been sent for real (`SIGN_IN.md`).
- 2027-01-02 (Claude's choices, open to the owner): in the character list only the one you point at plays; the others are stills (322 MB less with all 25 listed). Old documents are deleted instead of kept in an archive folder, because Git keeps them.
- 2027-01-02 (Claude's advice, open to the owner): **stay with Cloudflare D1, no Supabase.** D1 is SQLite, not PostgreSQL. Counting, waitlist, invites and sign-in are built and tested on it; a second company would hold people's data, need another key and another privacy entry. Look again if friends or group projects need live updates.
- 2027-01-02 (Claude's choices, open to the owner): "memory is at its peak" means the computer's memory, 90% for a minute, at most once an hour (R-6); "active" is split into *open* and *used*, which adds one yes or no to the daily message and to the privacy page (R-3); `website`, `admin`, `src-tauri` and `server` keep their folder names, because Cloudflare and the workflows build by those names (R-8).
- 2027-01-02 (owner): **encrypt notes and tasks.** Built for the whole database, because titles are also in reminders, time plans and the daily log. Claude's choices, open to the owner: (1) on for everybody on Windows, without a question and without a password at start; the key is kept by Windows. (2) A recovery key can be saved in Settings and the pet mentions it once. Whoever never saves it and loses their Windows account (new installation, password reset by an administrator) loses their data; before, a copied file was enough. An export stays the other safety net. (3) Not on a Mac until Pluto is signed by Apple: macOS would ask for the login password after every update before Pluto could start. (4) Exports stay readable files. (5) Data in the folder of the very first builds (`app.loaf.desktop`) is left as it is. Limit: programs running as the same person can still read it, as in every app.
- 2027-01-02 (owner: change how installs, running and active are tracked): *installed* = first open, *open* = was running that day, *used* = the window was opened or the pet picked up that day, *active install* = open in the last 30 days. This adds one yes a day to what is sent.
- 2027-01-02 (owner: "an uninstall still can't be seen, we should see this also"): the Windows uninstaller sends the same four fields as the daily count, once, to `/v1/removed`; the server keeps the day; a removed install stops being active but stays an install. Claude's choices, open to the owner: no question "why are you leaving" and no page that opens in the browser; at most five seconds, and silence when it fails.
- 2027-01-02 (owner): **on hold, keep on record:** encryption and counted uninstalls stay Windows only. Mac: encryption waits for Apple signing; a Mac app dragged to the bin can't say goodbye. Linux: there is no Linux version yet (FR-57, phase FM-LIN); the code is only tested there, and it has neither.
- 2027-01-02 (owner): videos on hold. A 30-second draft was made and sent, nothing is in the repository.
- 2027-01-02 (owner): the admin page gets light and dark. Claude's choice, open to the owner: three settings, *Same as computer* first.
- 2027-01-02 (Claude, open to the owner): on Windows Pluto uses the power-saving graphics card when there are two (322 to 238 MB on the owner's PC). Turning the graphics card off altogether (18 MB, 143 MB less in total) is **not** done yet: measured, it also halves the processor use (120 to 63% of a core), but the cause of that idle use comes first.
- 2027-01-02 (Claude, open to the owner): the page memory is cleaned by asking the engine after 2.5 s on a page (or after 8 quick switches), not by a browser flag, because the flag's cost in speed isn't known.
- 2027-01-02 (Claude, open to the owner): a quick note from a course's overview is saved as a title only (R-1), like the Plan tab.
- 2027-01-02 (owner): Antigravity takes all remaining cards of round R; one prompt in `handover/README.md`. Claude Code built R-3.
- 2027-01-02 (owner): **yes to 0.8.0**, together with the signing secrets. The version is bumped after the owner says both secrets are saved.
- 2027-01-02 (owner): a public repository for downloads, then this one goes private. Name used in the code: `yokshith09/pluto-releases`.
