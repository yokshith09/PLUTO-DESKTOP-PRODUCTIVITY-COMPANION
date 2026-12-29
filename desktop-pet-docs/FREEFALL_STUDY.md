# Freefall: what Pluto can learn from it

*Read 2026-12-29 at the owner's request: [walidboulanouar/freefall](https://github.com/walidboulanouar/freefall), commit `07f9462` (v0.4.0), MIT licence. Read only; nothing changed there, nothing copied here. It was read, not run: the numbers below are Freefall's own. Tags: [Certain] seen in its code or ours, [Likely] inference, [Guessing] needs a spike.*

## The answer first

**Do not put Freefall, or a copy of it, inside Pluto.** [Likely] It is about 64,000 lines of Python plus three native clients, built by people doing only this, and still a preview on Windows, which is Pluto's main platform. Its safety gate alone is over 4,700 lines. [Certain]

What is worth taking is its **rules**, and most of them make Pluto better even if Pluto never moves a mouse:

1. The gate sits in one place, between "the model said" and "it happened", and nothing goes around it.
2. Some things ask every time, whatever the settings say.
3. An answer can go stale: check the target again at the moment of acting.
4. You touching the mouse beats the agent.
5. A task passed when the computer's real state says so, not when the model says "done".

If someone wants computer use beside Pluto today, Freefall already speaks MCP. Pluto can stay the place where you see and approve what agents do, which is the better product (see `REVENUE_PLAN.md`).

## How it works

```
screen + accessibility list → planner model (streams one command per line)
        ↑                               ↓ each line, while the model still writes
   fresh picture ← executor ← safety gate ← parser
                     ↑ Esc twice, or your own mouse and keyboard
```

| Part | What it does [Certain, from its code] |
|---|---|
| **Loop** (`brain/loop.py`) | One picture in, several commands out. Each complete line runs while the model is still writing the next one. This is why it feels fast. It then waits for the screen to settle and looks again |
| **Commands** (`commands.py`) | Plain text, a small fixed list: click, type, press, scroll, open, wait, done. Limits on length and time. Anything else is refused |
| **Seeing** (`elements.py`, `uia.rs`) | The picture plus a numbered list of buttons and fields from the system's accessibility service. "Press #14" is far more reliable than "click at 812,344". Password fields are never read |
| **Stale check** | The client looks at element #14 again before pressing, and refuses with `stale_target` if it changed |
| **Gate** (`safety/gate.py`) | Forbidden → always ask → risk score from a small fast model (with offline rules if it fails) → a list of button names that always ask ("Send", "Delete", "Pay") |
| **Stopping** | Esc twice within a second. Real input pauses it; its own input is tagged so that it can tell the two apart |
| **Modes** | Dry run (default), background (posts messages to a window, your pointer stays put), drive (real mouse), guide (points at things, never acts; the client refuses by itself) |
| **Models** (`providers/`, `decide/`) | One thin interface, plain HTTPS, no company's library. Planning and quick yes/no questions are separate jobs, so a cheap model can do the second |
| **MCP** | Other agents can start, follow and stop a task. Bearer token, this computer only |
| **Clients** | The brain (Python) talks to thin native clients over a local socket with a written schema that both sides test against |
| **Privacy** | Pictures go only to the provider you set up. Typed text is logged as a length. A downloaded project can't loosen the settings |
| **Tests** | Over 500 test entries, fake screens, and a 100-case suite that checks the real state at the end. It says "not measured yet" where it has no number |

**Its own model numbers** (2026-12-15, ten practice tasks, three runs each): the best two models finished 87%, at about 3.5 seconds and $0.0013 a task. A cheaper one finished 67% **and deleted a file without asking**. Take from this: one task in eight fails on easy practice tasks, and the model can't be the thing that keeps you safe.

## What to do with each part

| Part | Verdict | In Pluto |
|---|---|---|
| Whole program | **Don't embed** | A Python runtime inside a Tauri app: large, slow to start, two update systems |
| Native Windows client in Rust (`uia.rs`, `hooks.rs`) | **Read, don't lift yet** | MIT allows reuse with its notice. Pluto already uses UI Automation in `src-tauri/src/tabs.rs`; compare if we ever build acting |
| One gate, fixed order | **Adapt now** | For Pluto's own writes: one `gate` module in `crates/pluto-core` that `mcp/write.rs`, approvals and any later AI all pass through. Today the checks sit in `mcp/perms.rs`, `mcp/limit.rs` and `mcp/approve.rs` |
| "Always ask" list that no setting turns off | **Adapt now** | For pet approvals: `git push --force`, `rm -rf`, publishing, anything with a password. Shown in red, never covered by a later "allow always" |
| Stale check | **Adapt** | When you press Allow on the pet, check the request is still the one shown (the id is already sent; add a hash of the command) |
| Fixed command list with limits | **Adapt for AI** | Pluto's AI proposes one of a few typed actions (`add_task`, `append_note`), never free text to run. Same idea as `AI_PLAN.md` §3 |
| Planner and quick-decision model apart | **Adapt for AI** | Small local model for "is this a task?", bigger one only for writing |
| Provider interface | **Build our own** | One small Rust client as planned in `AI_PLAN.md`. Take the idea of marking each piece of a streamed answer with its try number, so that a retry never runs a line twice |
| Dry run and Guide | **Adapt** | Every AI action first shows "this is what I would do". Guide fits the pet: it can walk to a button and point. It is the only computer-use mode with no damage to fear [Guessing: needs a spike on Windows] |
| Stop key, your input wins | **Needed before any acting** | Not needed while Pluto only proposes |
| Settings can't be loosened by a project | **Already our rule** | The hook file alone is never trusted (`APPROVE_FROM_PET_DESIGN.md`). Keep it |
| Schema shared by both sides | **Already have it** | `pnpm gen:types` makes the TypeScript types from Rust |
| MCP server | **Already have it** | Pluto's is a data server; Freefall's is a hands server. They can run side by side |
| Tests on the end state | **Adapt** | For each AI feature: a set of sentences with the expected row in the database |
| Risk score by a model | **Don't take** | Pluto's actions are few enough for plain rules. A model guessing at danger adds cost and a new way to fail |

## Order, if the owner agrees

1. **Gate module** for Pluto's writes, with the always-ask list and the check on Allow. No AI needed. [Likely] a few days.
2. **Typed proposals** for the AI features, on the same gate (P8).
3. **Guide spike**: can the pet find a named button in another app through UI Automation and stand beside it? One week, thrown away if it doesn't work in 8 of 10 common apps.
4. **Acting on the screen** (P10): only after 1-3, and only if the waitlist asks for it ("Do small tasks for me").

## Not looked at

Freefall's Mac app in Swift, voice, billing of its own, and most of the safety gate's word lists. I did not run it, so nothing here says how well it works on a real PC.
