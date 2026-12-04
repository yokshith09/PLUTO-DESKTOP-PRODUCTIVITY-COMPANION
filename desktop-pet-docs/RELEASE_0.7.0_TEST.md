# 0.7.4 — owner test on Windows (about 30 minutes)

(Written for 0.7.0; 0.7.1 adds the owner round of 2026-12-04, checked in the last section.)

Install the draft from GitHub Releases over 0.6.x. Tick each line; for anything wrong, note what you did and what you saw (a screenshot helps).

## First: nothing broke (window rules, new in 0.7.0)
- [ ] Pet: hover card and its three buttons, right-click menu, focus start/stop, tick a task from the card. **Any "This window can't do that" message = bug.**
- [ ] A note in its own window: type, add a link, close.

## Assistants
- [ ] Assistants page → **Approve Claude Code from the pet** on. Restart Claude Code. Ask it to run `git status` with a command that needs permission (or any Bash command not allowed yet).
  - [ ] The pet shows the exact command. Buttons are grey for under a second.
  - [ ] **Deny** → Claude Code is told it was denied.
  - [ ] **Allow once** → it runs.
  - [ ] **Ask in the terminal** → the terminal comes to the front and asks.
  - [ ] Wait 60 s without pressing → the terminal asks.
  - [ ] Switch off, restart Claude Code → no card, terminal asks as before.
- [ ] **Assistant use** panel: numbers for today and this week look plausible.
- [ ] Assistants still connect and the pet still says "done" / "needs you" (pipe permissions changed).

## System tile and quick controls
- [ ] Volume slider and speaker mute follow Windows. Mic button mutes/unmutes (pet says so).
- [ ] Wi-Fi off and on, Bluetooth on and off (Windows may ask once for permission), brightness slider (laptop screen), power plan Saver / Balanced / Best (a "doesn't have that plan" message is expected on some laptops).

## Calls, games, keep awake
- [ ] Join a Teams/Meet/Zoom call → the pet fades within ~5 s; back after hanging up.
- [ ] Set a reminder 2 min ahead, play a full-screen video → no pop-up until you leave full screen, then the pet says how many waited.
- [ ] Pet menu → Keep awake → 30 minutes: the screen doesn't dim.

## Clipboard history
- [ ] Today → Clipboard → turn on. Copy three things: they appear. Copy a password from your password manager: it does **not** appear. Copy back, Make a task, Clear, Turn off.

## P5 (built earlier, never tested)
- [ ] Quick Actions, Launch Buddy (open a set), calendar on Tasks (add Holidays in India), events on the Today tile, System tile numbers, privacy report.

## 0.7.1 additions
- [ ] Use the pet for a while (open the card, compass, panels, drag it around): it keeps taking clicks, drags and right-clicks.
- [ ] (0.7.2) Hover the pet: card with Today / Launch / Controls buttons next to the pet; switching keeps the card open; switches move at once.
- [ ] (0.7.2) Time page → Open tabs: only real tabs, right count; close one, it disappears within a second. If not: press "Copy tab report" and paste it to Claude.
- [ ] Settings shows two tabs: Main settings and Profile.
- [ ] Today: Time tile shows at least three apps and three sites; no gap beside Focus; Quick controls is its own tile.

## 0.7.3 additions
- [ ] Quick controls (pet card → Controls, or the Today tile): "Reading…" briefly, then your real volume and brightness.
- [ ] System tile: Most CPU / Most memory lists look right compared with Task Manager.
- [ ] A Claude Code chat waiting: click its row on the pet; its window comes to the front (or the pet says it doesn't know which window). Tell Claude where the chat runs: Windows Terminal, VS Code, Cursor or the Claude app.

## 0.7.4 (the freeze)
- [ ] Open the dashboard, close it with X. Click the pet: the dashboard comes back within a second or two. Right-click the pet: the menu shows. Hover → Controls: real values.
- [ ] Repeat close-and-reopen five times, from the pet, the tray icon and the pet menu.
- [ ] Open a note in its own window (Notes → open in window).

## Report back
Paste the unticked lines with what happened.
