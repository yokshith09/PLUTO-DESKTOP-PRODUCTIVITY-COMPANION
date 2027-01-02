# Handover to other coding agents

**Round R (2027-01-02): finish and harden what is built. No new features.** Owner: "Make them do the work. You just supervise and guide and fix the errors." Claude Code reviews every pull request, fixes what is left, and merges the docs. **Nobody releases, nobody merges.**

| Order | Antigravity CLI | Copilot CLI |
|---|---|---|
| 1 | [R-1](R-1.md) Course page: add from the overview, exam switch | [R-4](R-4.md) One error must not close Pluto |
| 2 | [R-2](R-2.md) Habits: tick past days, better pictures | [R-5](R-5.md) Use less memory |
| 3 | [R-3](R-3.md) Admin page in plain words, "open" and "used" | [R-6](R-6.md) Say when memory is almost full |
| 4, after 1 to 3 are merged | [R-7](R-7.md) Every button, every page | wait |
| 5, alone | wait | [R-8](R-8.md) Clean repository |

The two columns touch different files. R-3 and R-4 both edit `src-tauri/src/count.rs`: R-4 only wraps its loop, R-3 changes what is sent; if they conflict, keep both.

**Claude Code keeps:** the security check, moving the public downloads before the repository goes private, signing and the Store, sign-in on the website together with the app, and every merge. **The owner keeps:** secrets, releases, running SQL and deploying.

## Paste this

Start each CLI in the Pluto folder, on an up-to-date `main`. First message, Antigravity:

```
Read AGENTS.md, desktop-pet-docs/handover/README.md and desktop-pet-docs/handover/R-1.md. Do exactly R-1, nothing else, on the branch antigravity/r-1. Write the tests first. Run pnpm typecheck, pnpm lint and pnpm test before every push. Open a draft pull request and write desktop-pet-docs/handover/reports/R-1.md. Do not merge, do not change the version. If something is unclear, write the question in the pull request and stop.
```

First message, Copilot:

```
Read AGENTS.md, desktop-pet-docs/handover/README.md and desktop-pet-docs/handover/R-4.md. Do exactly R-4, nothing else, on the branch copilot/r-4. Write the tests first. This computer may not have room for a Rust build: if cargo runs out of space, push to the draft pull request and read the result of the GitHub checks instead. Write desktop-pet-docs/handover/reports/R-4.md. Do not merge, do not change the version. If something is unclear, write the question in the pull request and stop.
```

For the next card change the number in all places. When a pull request is up, tell Claude Code "review R-1".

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
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace
cargo clippy --workspace --all-targets --target x86_64-pc-windows-gnu -- -D warnings
pnpm check:core-deps
pnpm gen:types        # only if you changed a core type that is exported to TypeScript; commit the result
```

`pnpm check:core-deps` enforces that `crates/pluto-core` never depends on Tauri. Pure logic goes in the core; anything that touches the OS, windows or Tauri goes in `src-tauri`. One Rust test, `usage_collector::tests::a_film_or_a_call_with_no_input_keeps_counting`, is timing-sensitive and can fail when the machine is busy; run it alone before calling it broken, and report it rather than editing it.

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
