# Automatic updates: how they work and the one thing only the owner can do

*Built 2026-12-31 (FR-36). **Switched off** until the key below exists. Unverified on a real PC: no installed Pluto has updated itself yet.*

## What a user sees

1. Once a day, and on **Settings, Updates, Check now**, Pluto asks GitHub for one small file (`latest.json` of the newest published release).
2. If there is a newer version, the pet says so once. **Download**, then **Restart now** or **Later**. It never restarts by itself.
3. After the update the pet says one line about what is new; the page **What's new** has the rest.

A package is installed only if it is signed with your key, signed for exactly the version announced, and newer than the one running. It is checked after the download and again just before installing.

## The one thing only you can do: make the key pair (10 minutes, once)

The key proves an update came from you. **Never send it to anybody, paste it into a chat or put it in this repository.** Whoever has it can put software on every Pluto user's computer.

1. On your PC, open a terminal in the project folder, get the newest code and run:

   ```
   git pull
   pnpm install
   pnpm update-key
   ```

   Type a long password when it asks, twice. Nothing shows while you type. It makes `pluto.key` (private) and `pluto.key.pub` (public) in the folder `.tauri` of your user folder, and puts the public half into `src-tauri/tauri.conf.json`. Running it again never makes a second key.
2. If GitHub's command line tool `gh` is signed in, it offers to store the two secrets for you. Otherwise, on GitHub: **Settings, Secrets and variables, Actions, New repository secret**. Add two:
   - `TAURI_SIGNING_PRIVATE_KEY`: everything inside `pluto.key` (open it in Notepad)
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password

   Copied text stays in clipboard histories: Windows + V, and Pluto's own. Delete it there afterwards.
3. Commit the changed `src-tauri/tauri.conf.json`. The public half is safe to publish; a test fails if it is not whole.
4. Save `pluto.key` and the password in two safe places that are not this PC only (a password manager and a USB stick).

**If the key is lost, no installed Pluto can ever update itself again**: everybody has to download a new installer by hand. If it is stolen, publish a version with a new public key at once, signed with the old one.

## What happens at the next release

The release workflow sees the key, signs the installers, and adds `latest.json` and the signatures to the draft. Nobody gets anything until you **publish** the draft. If only one half of the key is in place, the workflow warns and builds normal installers.

**The first update needs two releases.** Versions up to 0.7.4 have no updater, so people install the next one by hand. The one after that is the first that arrives by itself.

## Checklist for 0.8.0

**Before the build (Claude)**

- [x] "What's new" text
- [ ] Every check green on `main`
- [x] No other company's name among the characters
- [x] UI, server, script and Rust tests pass with the version set to 0.8.0 (tried without committing it)

**Before the build (owner)**

- [ ] Both secrets are in GitHub: Settings, Secrets and variables, Actions shows `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Claude can't see this. If one is missing, 0.8.0 builds but can never update itself
- [ ] `pluto.key` and its password are saved in two places outside this PC
- [ ] The new `server/dist/pluto-api.js` is pasted into `pluto-api`
- [ ] A yes to the version change

**Before publishing the draft (owner, on a real PC)**

- [ ] `latest.json` is among the draft's files. If not, don't publish
- [ ] It installs over 0.7.4; notes, tasks and time are still there
- [ ] The pet can be dragged, thrown and right-clicked; the dashboard opens, closes and opens again
- [ ] Time page, a project's setup and Hours tab, the vault with a made-up key
- [ ] "Get my code" on the invites page answers

**After publishing (Claude)**

- [ ] `VERSION` in `scripts/site-pages.py`, and the website stops saying the characters are "not in the download yet"

## Test before you rely on it

1. Publish version A with the key in it, install it on your PC.
2. Publish version B. On the PC: Settings, Updates, **Check now**, Download, Restart now.
3. Check: Pluto comes back as version B; notes, time and settings are still there; the pet says what is new.
4. Repeat on a Mac. Not tested at all there: an unsigned app may be stopped by macOS after an update.

## Good to know

- This is not a Windows certificate. Windows can still show "unknown publisher" at the first install.
- A Microsoft Store build must not update itself. Pluto asks Windows whether it was installed as a Store package and leaves all of this out then (`src-tauri/src/store.rs`); there is no separate build.
- Every version needs an entry in `src/features/whatsnew/notes.json`; a test fails without one.
- Code: rules in `crates/pluto-core/src/updates.rs`, the rest in `src-tauri/src/updates.rs`, `scripts/updates/latest-json.mjs`, `scripts/updates/make-key.mjs`, `.github/workflows/release.yml`.

## Before the repository goes private

Do these in order. Switching to private first breaks every download button and every update.

1. **Owner:** create a second, **public** repository that will hold only installers, for example `pluto-releases`, with a README and no code.
2. **Owner:** make a fine-grained GitHub token that can write *Contents* of that one repository only. Save it in this repository under Settings, Secrets, Actions, with the name `RELEASES_TOKEN`. Never in a chat or a file.
3. **Claude Code:** the release workflow puts the installers and `latest.json` there; the website, the counting server and the app's update address point there.
4. **Owner:** publish 0.8.0 from there, install it, press Download on the website, press *Check now* in the app.
5. Only then: Settings, General, Change visibility, Private. Try Download again in a private browser window.

Worth knowing: checks on GitHub's computers are free for public repositories; private ones have a monthly allowance, and every push here runs several Windows and macOS jobs. Finish round R while the repository is public, and look at the billing page before switching.
