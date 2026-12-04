# Approve an assistant's command from the pet — security design (P5b item 9)

Status: **Draft by Claude, 2026-12-04. Waiting for the owner's approval. No code is written until the owner says yes.**

## What the owner would see
Claude Code wants to run something that needs permission (for example `git push` or editing a file outside the project). Instead of only the terminal asking, the pet also shows a card:

> **Claude Code · pluto** wants to run
> `git push origin main`
> [Allow once] [Deny] [Ask in the terminal]

Whatever you don't answer within **60 seconds** goes back to the terminal's own question, as if Pluto weren't there.

## The one rule
**Pluto can only ever answer what you clicked.** No timeout, error, crash, missing Pluto or a strange message ever turns into "Allow". Every failure becomes "ask in the terminal" (Claude Code's normal prompt). So the worst a bug can do is make you answer in the terminal, as today.

## How it works
1. Claude Code's `PermissionRequest` hook runs `pluto --hook approve` with the request as JSON on its input. Pluto adds this hook only when you switch "Approve from the pet" on (off by default), next to the done and needs-you hooks it already adds. (The exact hook name and answer format are checked against Claude Code's current documentation before any code.)
2. The hook connects to **the same private pipe Pluto's assistant link already uses** (`MCP_PLAN.md` §3):
   - Windows: a named pipe for this Windows user only (its access list allows this user and nobody else).
   - macOS/Linux: a Unix socket in Pluto's data folder, mode 0600, folder 0700.
   - Every message carries this run's random token, read from a file only this user can read. A wrong token is dropped.
3. Pluto checks the request: known assistant, size under 16 KB, a command text it can show. Anything else → no card, answer "ask".
4. The pet shows the card with the **exact** command (shown in full, never shortened in a way that hides parts: long commands scroll). The buttons only work on a real click on the pet window, not from a keyboard shortcut, an assistant or Pluto's own assistant tools.
5. The answer goes back on the same connection. The hook prints Claude Code's "allow" or "deny" answer only for Allow/Deny; for "Ask in the terminal", a timeout or any error it prints nothing and exits 0, so Claude Code asks as usual.

## What it never does
- Never "always allow" or remember an answer. Each request is its own click. (A remembered rule would be a second permission system; Claude Code already has one.)
- Never answers for an assistant whose request came over the network: the pipe/socket is local-only and user-only.
- Never lets Pluto's own assistant tools (MCP) press Allow: approvals are a separate message type the MCP side cannot send, and an MCP client cannot reach the card.
- Never stores the commands: kept in memory until answered, then dropped. Not in logs.
- Only one card at a time; more requests queue (max 5); beyond that they go to the terminal.

## Threats and answers
| Threat | Answer |
|---|---|
| Another program on the PC pretends to be the hook and sends a harmless-looking command | It can't make anything run: the pet's answer only goes back to the connection that asked. Faking a request just shows you a card. |
| Another program tries to click Allow | Allow is only taken from a real pointer click in the pet window. |
| Another user on the same PC | Pipe/socket and token file are this user's only. |
| A program running as you (malware) | Out of scope: it could already run anything as you. Documented, not hidden. |
| Pluto crashes or is slow | Hook times out (60 s) → terminal asks. |
| Command text built to mislead (very long, hidden characters, `\r`) | Control and invisible Unicode characters shown as visible marks; full text shown. |
| You click by accident while dragging the pet | Buttons need a click that starts and ends on them; the card appears 0.5 s before buttons accept clicks. |

## Tests before calling it done
Unit: every failure path prints nothing (timeout, bad token, bad JSON, Pluto closed, queue full); Allow only from the click handler; hidden characters shown. Integration: a fake hook over the real pipe. **Unverified until the owner tries it with Claude Code on Windows.**

## Scope
Claude Code first. Cursor, Codex: only if their hooks offer a documented allow/deny answer; checked later.

## Owner decisions needed
1. Approve this design as written (or say what to change).
2. Timeout 60 s, OK?
3. Off by default with a switch on the Assistants page, OK?
