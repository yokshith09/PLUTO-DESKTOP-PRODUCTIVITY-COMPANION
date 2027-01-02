# Handover to other coding agents

**Round R (2027-01-02): finish and harden what is built. No new features.** Owner: "Make them do the work. You just supervise and guide and fix the errors." Claude Code reviews every pull request, fixes what is left, and merges the docs. **Nobody releases, nobody merges.**

| Order | Card | State |
|---|---|---|
| 1 | [R-1](R-1.md) Course page | Pull request 19, reviewed by Claude Code: good, one fix left (step 1 of the prompt) |
| 2 | [R-2](R-2.md) Habits: tick past days, better pictures | open |
| 3 | [R-4](R-4.md) One error must not close Pluto | open |
| 4 | [R-5](R-5.md) Use less memory | partly done by Claude Code; the card says what is left |
| 5 | [R-6](R-6.md) Say when memory is almost full | open |
| - | [R-3](R-3.md) Admin page | **done by Claude Code, don't build it** |
| 6, after 1 to 5 are merged | [R-7](R-7.md) Every button, every page | waits |
| 7, alone | [R-8](R-8.md) Clean repository | waits |

Since 2027-01-02 Antigravity takes all of them, one after the other (owner). Copilot has none.

**Claude Code keeps:** the security check, moving the public downloads before the repository goes private, signing and the Store, sign-in on the website together with the app, and every merge. **The owner keeps:** secrets, releases, running SQL and deploying.

## Paste this

Start Antigravity in the Pluto folder. One message for everything:

```
Read AGENTS.md and desktop-pet-docs/handover/README.md first; its 12 rules always apply. Finish the open round-R cards, one at a time, in the order below. Each card has its own brief (desktop-pet-docs/handover/R-<n>.md), its own branch and its own draft pull request.

Step 1. Branch antigravity/r-1 (pull request 19): a note added from the course overview must save the text as the title only, with an empty body, the way the Plan tab does; now it appears twice. Change its test. Push.
Step 2. R-2 on antigravity/r-2.
Step 3. R-4 on antigravity/r-4.
Step 4. R-5 on antigravity/r-5. Read "Done by Claude Code" in the card first and don't build that part again.
Step 5. R-6 on antigravity/r-6.
Then stop and write "ready for review". R-3 is done: skip it. Don't start R-7 and R-8 until I say that everything before them is merged.

For every card:
- git fetch, then make the branch from the latest origin/main, never from another card's branch.
- Write the tests first. Before every push run pnpm typecheck, pnpm lint and pnpm test. Write the test numbers from before and after in the report. Tests that already failed on main on this computer: name them, never change or skip them.
- This computer has little free space. If cargo can't build, push and read the result of the GitHub checks. A card isn't finished while a check is red because of it.
- Open a draft pull request and write desktop-pet-docs/handover/reports/R-<n>.md.
- If a brief is unclear or leaves a choice open, write the question at the top of the pull request and go on with the next card. Don't guess and don't wait.

Never: merge, push to main, change the version, start a release, change .github/workflows (R-5 may change v2-ram.yml), put a key or password anywhere, or add a library, a setting, a page or a server address the brief doesn't name.
```

When it says it is ready, tell Claude Code "review the pull requests". After they are merged, the second message:

```
Everything before R-7 is merged. Read AGENTS.md and desktop-pet-docs/handover/README.md again. Do R-7 on antigravity/r-7 by the same rules, and stop. R-8 comes after R-7 is merged, alone.
```


---

## Rules for every task

1. **Branch and PR.** Branch `antigravity/<id>` or `copilot/<id>` (for example `copilot/r-4`), created from the latest `main`. Push only that branch. Open a **draft** pull request titled `<ID>: <name>`. Never merge it, never push to `main`, never force-push `main`, never rewrite someone else's branch.
2. **No release.** No version bump (stays 0.7.4), no tag, no workflow dispatch, no changes to `.github/workflows` (R-5 may change `v2-ram.yml`), `tauri.conf.json`, `Cargo.toml` package version, or `package.json` version. The product name stays **Pluto**.
3. **Scope.** Do exactly what the brief lists. The brief's **Must not** list is a hard limit. No refactors, renames, formatting sweeps or "while I am here" fixes in files you do not need.
4. **No new dependencies** (Cargo or npm), **no new settings keys, no database migrations, no new screens or pages, no new Tauri permissions/capabilities**, unless the brief names them. Store small state in existing preferences (`prefs`) as the brief says.
5. **Privacy and local-first.** No network calls, no telemetry. Never read or send notes, diary text, task text or a chat transcript beyond what the existing hook code already reads. Assistant chats are shown only by assistant name, folder name and the first-request text the hook already provides. The diary is never touched.
6. **Look and wording.** Reuse existing components and tokens (Tailwind classes, `Button`, the Periwinkle theme variables). Do not hard-code colours. Words are short and kind; no guilt wording (see `src/lib/noGuilt.test.ts`). If a brief gives the exact text, use it exactly.
7. **Tests with every change.** Unit tests for pure logic, component tests for UI you touch. Existing tests must keep passing. A change with no test is not done.
8. **Unverified.** Anything that needs a real OS or a real assistant (Windows, macOS, Claude Code hooks) and that you could not run there is **Unverified** in every doc line and in the PR. Never write "works" for it.
9. **Secrets.** Never put a key, token or password in the repository, a pull request or a log, and never ask the owner to paste one into a chat. Never add an address Pluto contacts.
10. **Docs.** Do **not** edit `CHANGELOG.md`, `PROJECT_STATUS.md`, `ROADMAP.md`, `DECISIONS.md` or `MASTER_PLAN.md` (two agents editing the same lines would conflict every time). Instead create `desktop-pet-docs/handover/reports/<ID>.md` with: what you built (plain words, for a non-programmer), the exact CHANGELOG line to add, the exact PROJECT_STATUS / ROADMAP / DECISIONS lines to add, test counts before and after, what is Unverified, what you left out and why. Claude Code copies these into the five docs when it merges. You may edit your own brief if you find it wrong, and say so in the report.
11. **Stuck or unsure.** If something in the brief is impossible, contradictory or leaves a design choice open: stop that task, write the question at the top of the PR description and in the report under "Questions for the owner", and go on to your next task. Do not guess. Do not wait.
12. **Commits.** Small commits starting with the id (`R-2: tick past days, with tests`). Do not add co-author trailers naming a person.

## Commands (all must pass before the PR is marked ready)

```
pnpm typecheck && pnpm lint && pnpm test
# Windows, once: cargo needs Perl now (the encrypted database builds OpenSSL):  winget install StrawberryPerl.StrawberryPerl
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace
cargo clippy --workspace --all-targets --target x86_64-pc-windows-gnu -- -D warnings
pnpm check:core-deps
pnpm gen:types        # only if you changed a core type that is exported to TypeScript; commit the result
```

`pnpm check:core-deps` enforces that `crates/pluto-core` never depends on Tauri. Pure logic goes in the core; anything that touches the OS, windows or Tauri goes in `src-tauri`.

## Definition of done (per task)

- Every item under **Acceptance** in the brief is true and covered by a test where possible.
- All commands above pass.
- Nothing under **Must not** was done.
- The report file exists and is honest about what is Unverified and what was left out.
- The draft PR description says: what changed, how to try it by hand on Windows, what is Unverified.

## How the pieces fit (read once)

- A hook (`Pluto --react <reaction> --assistant <id>`) runs inside the assistant. It sends one line to the running Pluto over a private pipe: `PLUTO1R <token> <id> <reaction> [place] [w=<window>]`. Code: `crates/pluto-core/src/mcp/link.rs`, `hookctx.rs`; shell side `src-tauri/src/mcp.rs`.
- Reactions are listed in `REACTIONS` in `crates/pluto-core/src/mcp/mod.rs`: `agent_done`, `agent_needs_you`, `agent_permission`, `agent_resumed` (silent: you replied), `agent_error`, `git_*`, `build_*`. `PlutoMcp::react_once_at` handles each hook and calls the `Host` trait, which the shell implements as `ShellHost` in `src-tauri/src/mcp.rs`.
- The "place" text is `folder · “first request”` where the folder is only the **last part** of the chat's path (`DESKTOP-PET`), never the whole path.
- Chats waiting for you are kept by `WaitList` (`mcp/waiting.rs`, A-1). A chat is one assistant in one folder.
- A bubble on the pet is an emitted `pet://say` event (`show_on_pet`). `Guard` holds messages while a focus session runs. The pet window is separate from the dashboard (`src/pet/`).
- Preferences are key/value JSON in the local database, read and written with `SettingsService::get_pref` / `set_pref` (shell) and `ipc.prefsGet` / `ipc.prefsSet` (UI).
- Windows idle time: `crate::tracking::win::idle_ms()`; macOS: `crate::tracking::mac::idle_ms()` (check the exact paths in `src-tauri/src/tracking.rs`).
