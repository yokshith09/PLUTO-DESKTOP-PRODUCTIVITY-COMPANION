# Pluto security review — 2026-12-04

Written by Claude from the code at commit `d4a002e` plus this change. Not an external audit. [Certain] marks what was read in the code or run; [Likely] is a strong inference; **Unverified** means it needs a real PC.

## Where Pluto stands against standards
Pluto is **not certified** against any standard. ISO 27001, SOC 2 and similar certify an organisation and its services; nobody certifies a small offline desktop app. The useful yardsticks for an app like Pluto are the **OWASP Application Security Verification Standard (ASVS)** checks that apply to a desktop app, **OWASP's desktop app risks**, and **Tauri's own security guidance**. This review checks Pluto against those, area by area. Roughly: the Tauri-specific practices are followed; the main gaps are release integrity (no code signing) and data at rest outside the diary.

## Summary
| Area | Status | Notes |
|---|---|---|
| Web content in the windows | ✅ | Strict CSP: `default-src 'self'`, no outside scripts or fetches [Certain] |
| Built-in Tauri features per window | ✅ | Pet: events and dragging only. Notes: events, close, open links. Main: events, notifications, open links [Certain] |
| Pluto's own commands per window | ✅ new | Pet and note windows refused system, clipboard, data, diary, assistant-access and file commands; only the pet may answer an assistant's question or permission request. **Unverified on a real PC**: if a pet or note feature used one of those commands, it would now fail with "This window can't do that" |
| Assistant pipe | ✅ fixed | Windows access list now this user and SYSTEM only (was Windows' default); network clients rejected; 244-bit per-run token, constant-time check; Unix socket 0600 [Certain] |
| Assistant changes | ✅ | Settings changes need your Allow on the pet; optional "ask before every change"; activity list with Undo; rate limit [Certain] |
| Approve commands from the pet | ✅ new | Off by default; only an exact "Allow once" press allows; everything else falls back to the terminal (`APPROVE_FROM_PET_DESIGN.md`). **Unverified** |
| Diary | ✅ | XChaCha20-Poly1305, key from Argon2id, held only while unlocked; recovery key [Certain] |
| Other data at rest | ✅ Windows, ⚠️ Mac | From 0.8.0 on Windows the database, its log and its backups are encrypted (SQLCipher, AES-256, random key in Credential Manager; `crates/pluto-core/src/db/cipher.rs`). On a Mac still a plain SQLite file, protected by your account and FileVault [Certain in code; Unverified on a real PC] |
| Clipboard history | ✅ | Off by default, memory only, skips copies marked secret; Windows only [Certain] |
| Network | ✅ | Only the anonymous daily count (https only, no content) and calendar links you add (https/webcal, 5 MB cap). Assistant use reads local logs only [Certain] |
| Dependencies | ✅ fixed | `cargo audit` + `pnpm audit --prod` run in CI weekly and on every lockfile change (`audit.yml`). Run today: **1 vulnerability, now fixed**: calamine RUSTSEC-2026-0628 (crafted spreadsheets could crash Pluto or use unbounded memory), 0.38 → 0.39. 11 warnings remain (unmaintained crates such as chrono, zbus_names; yanked pin-project-lite): none is a known vulnerability [Certain] |
| Release integrity | ❌ | Installers are **not code-signed**: Windows SmartScreen warns, and users can't verify the file came from you [Certain] |
| Updates | ⚠️ | No auto-update: no update-hijack risk, but users only get security fixes if they reinstall [Certain] |
| Reporting | ✅ new | `SECURITY.md` with a private reporting route |
| Counting server and admin | ✅ | Admin behind a 32+ character password checked in constant time; forged admin headers stripped; public route returns only a cached total [Certain] |

## What Pluto does not protect against
- **A program already running as you.** It can read your files, fake mouse clicks and keystrokes, and run commands itself. No app in your account can stop that; that's antivirus and Windows' job.
- **Someone with your unlocked PC.** Everything except the locked diary is readable.
- **Lost disk without disk encryption.** Turn on BitLocker (Windows) or FileVault (Mac).

## Fixed in this change
1. Windows assistant pipe: explicit access list (`src-tauri/src/pipe_acl.rs`); Pluto refuses to open the pipe rather than open it to everyone if Windows can't say who the user is.
2. Per-window command check (`src-tauri/src/window_policy.rs`), applied to every call.
3. calamine upgraded (RUSTSEC-2026-0628).
4. `SECURITY.md`.
5. Approve-from-pet built to the corrected design; the design's two wrong claims corrected.

## Still open (in order)
1. **Code signing** (owner): Azure Trusted Signing (about $10 a month) or a code-signing certificate (about $100–400 a year) for Windows; an Apple Developer ID ($99 a year) for macOS.
2. **Allow-list per window** instead of the deny-list: safer, but needs a list of every command each window uses, checked on a real PC.
3. *(Built 2027-01-02 for Windows.)* **Encryption of the whole database** (SQLCipher) for people without disk encryption. Costs: a password at start or the OS keychain; migration.
4. **Auto-update with signed updates** (Tauri updater with its own signing key), so fixes reach people.
5. Replace unmaintained crates when maintained versions are ready (chrono's warning is about maintenance, not a vulnerability).

## Second check, 2027-01-02 (commit c7b833a)
Done by Claude, by reading code and asking the live servers. Not an outside audit.

| Checked | Result |
|---|---|
| Secrets in the whole Git history | None found. The one match is the test of the key maker, which checks that a key is never printed [Certain for the patterns searched] |
| Packages with known holes | None (`pnpm audit --prod`, `cargo audit` in CI) [Certain] |
| Live server: admin numbers and list | Refused with no password, a wrong password and a forged Cloudflare login [Certain] |
| Live server: bad input | Refused with 400 or 404, no details given away [Certain] |
| Server database queries | Every value is bound; no query is put together from what someone sends [Certain] |
| Website and admin | Strict rules on what may load; can't be framed; no outside scripts [Certain] |
| Windows of the app | Pet and note windows can't reach the diary, vault, `.env`, clipboard, export, delete, updates, invites or account [Certain, tested] |
| Programs Pluto starts | Only known tools, started directly without a shell, output capped, time limit [Certain] |
| Sign-in | Code works once, five tries, ten minutes, stored scrambled; session key stored as a fingerprint [Certain, tested; never used with real mail] |

**Not checked:** a real attack on a running Windows PC; sign-in with a real server and mail; payments (not built); macOS beyond CI.

**Still open:** installers are not signed; the window list above is a list of what is *refused*, so a new command is open to the pet until somebody adds it (a list of what is *allowed* is safer); tasks and notes are encrypted on Windows from 0.8.0, not on a Mac; the owner should switch on GitHub's secret scanning and push protection.
