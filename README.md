# PLUTO

**Small companion. Big universe.**

A lightweight, local-first desktop companion for Windows and macOS: notes, tasks, meetings and an automatic daily work log, with a desktop pet.

**Progress:** [Project status](desktop-pet-docs/PROJECT_STATUS.md) · [Roadmap](desktop-pet-docs/ROADMAP.md) · [Decisions](desktop-pet-docs/DECISIONS.md) · [Changelog](desktop-pet-docs/CHANGELOG.md).

**Status:** see [`FEATURE_STATUS.md`](desktop-pet-docs/FEATURE_STATUS.md) for what is built and what is not. Start reading at [`desktop-pet-docs/README.md`](desktop-pet-docs/README.md).

## Layout

| Folder | What | Side |
|---|---|---|
| `src` | the app's screens (`main.html`) and the pet (`pet.html`), React | front |
| `website`, `scripts/site-pages` | the public website | front |
| `admin` | the owner's numbers page | front |
| `crates/pluto-core` | the app's rules, database and its migrations. **Never depends on `tauri`** (ADR-002); checked by `pnpm check:core-deps` | back |
| `src-tauri` | windows, tray, Windows and macOS | back |
| `server` | counting, waitlist, invites, sign-in (Cloudflare Workers, D1) | back |
| `src/ipc/generated` | types made from Rust for the screens (`pnpm gen:types`) | between |
| `packs`, `skills/pluto-character` | the characters and the tools that pack them | art |
| `e2e`, `scripts` | tests on a real window, and build helpers | tools |
| `desktop-pet-docs` | plan, decisions, specifications | docs |

Cloudflare, Tauri and the workflows find these folders by name, so they stay where they are.

## Develop

Prerequisites: Rust (pinned in `rust-toolchain.toml`), Node 22, pnpm 10, and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```
pnpm install
pnpm tauri dev          # run the app
pnpm test               # frontend tests
cargo test --workspace  # Rust tests
pnpm typecheck && pnpm lint && cargo clippy --workspace --all-targets -- -D warnings
```
