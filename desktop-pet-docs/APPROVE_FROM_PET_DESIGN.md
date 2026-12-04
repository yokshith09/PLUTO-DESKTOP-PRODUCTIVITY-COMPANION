# Approve an assistant's command from the pet — security design (P5b item 9)

Status: **Built 2026-12-04 (owner: "go … do the 2 steps"). Unverified until the owner tries it with Claude Code on Windows.**
History: the first draft (same day) claimed two things the code did not do; both are corrected below (see "Corrections").

## What you see
Assistants page → **Approve Claude Code from the pet** (off by default). When on, and Claude Code wants to run something that needs permission, the pet shows:

> **Claude Code · pluto wants to use Bash**
> `git push origin main`  (exact text, in full, in a code box)
> [Allow once] [Deny] [Ask in the terminal]

- **Step 1 (show and go):** "Ask in the terminal", or no answer in 55 s, brings that chat's terminal window forward and Claude Code asks there as usual.
- **Step 2 (answer on the pet):** "Allow once" or "Deny" answers Claude Code directly.

## The one rule
**Only an exact "Allow once" press ever allows.** Every other path (timeout, error, Pluto closed, switch off, wrong token, broken message, unknown answer, more than 5 waiting, pet hidden) becomes "ask": the hook prints nothing and exits 0, so Claude Code shows its own prompt. The worst a bug can do is make you answer in the terminal, as before.

## How it works
1. Switching on writes a `PermissionRequest` hook into `~/.claude/settings.json`: `"Pluto.exe" --approve --assistant claude-code`, with `"timeout": 60`. Your own hooks there are kept. Switching off (or disconnecting Claude Code) removes it. On: hook first, then the switch; off: switch first, then the hook.
2. The hook reads Claude Code's request (`tool_name`, `tool_input`, `cwd`; format from Claude Code's hooks documentation, read 2026-12-04) and sends `PLUTO1A <token> <assistant> <length> [w=<window>]` plus a JSON body (max 16 KB) over Pluto's private pipe.
3. Pluto checks the token (constant time), the assistant id and the length, reads the body within 5 s, and checks the switch itself (the hook file alone is never trusted).
4. The pet card: command shown with control and invisible characters (bidi overrides, zero-width, escape codes) made visible as `⟨U+XXXX⟩`; over 4000 characters the rest is counted, never cut silently. Buttons accept a press only 0.7 s after the card appears, and only a press that starts and ends on the same button.
5. The answer goes back on the same connection: `allow`, `deny` or `ask`. Hook output, per Claude Code's docs: `{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}` (deny adds `"message":"Denied on the Pluto pet."`); nothing for ask.

## Who can press Allow
- **Only the pet window** may send an answer (`pet_answer`), enforced in the shell for every call (`src-tauri/src/window_policy.rs`). The dashboard, note windows and assistants (MCP) can't.
- Assistants can't reach the card: approvals are a separate line type (`PLUTO1A`) that the MCP side never sends or handles.

## What it never does
- Never "always allow"; no rules remembered. Each request is one press.
- Never stores commands: in memory until answered, not logged.
- Never more than 5 waiting; the rest go to the terminal.

## Threats and answers (honest)
| Threat | Answer |
|---|---|
| Another account on the PC | Windows: the pipe's access list allows only you and SYSTEM (from 2026-12-04). macOS/Linux: socket 0600 in a 0700 folder. Token file readable by you only. |
| Another program running **as you** (malware) | **Out of scope, and Pluto can't stop it.** It could fake the hook (you'd see a card for a command), and it can fake mouse clicks: Windows doesn't let an app tell a synthetic click from a real one. It could also run any command itself without Pluto. |
| A misleading command (hidden characters, very long) | Shown visibly and in full (counted beyond 4000). |
| A click meant for something else | 0.7 s arming delay; press must start and end on the same button. |
| Pluto crashes, hangs or is slow | Hook gives up at 58 s (Claude Code's limit 60 s) → terminal asks. |
| A web page or note inside Pluto trying to answer | Strict CSP (no outside scripts); only the pet window may call `pet_answer`. |

## Corrections to the first draft
1. It said the Windows pipe allowed "this user and nobody else". **It didn't:** it used Windows' default access list, which lets other accounts open it for reading; the token was the only lock. Fixed: explicit access list (`src-tauri/src/pipe_acl.rs`).
2. It said "Allow only works from a real click". **No app can promise that** against a program running as you (synthetic input). Replaced with what is true: arming delay and press-on-same-button stop accidents, not malware.

## Tests
Core: only the exact Allow allows; ask prints nothing; header needs token, id and sane length; hidden characters shown; hook read for Bash, Edit, unknown tools; full round trip over an in-memory pipe for allow, deny, ask, wrong token, broken body, closed Pluto; hook added with timeout and removed without touching your hooks. Shell: window policy. UI: card arming and drag guard; switch.
