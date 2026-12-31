# Reactions, rows, poses and the special

Checked against the code on 2026-12-29. If they disagree, the code is right: fix this file.

## The nine regular rows (every character has all nine)
`SPRITE_ROWS` in `src/features/character/SpritePet.tsx`. 192x208 cells, 8 columns, unused cells transparent.

| # | Row | Frames | One loop | What it must say at a glance |
|---|---|---|---|---|
| 0 | `idle` | 6 | 5.5 s, then rests 6 s | Breathing, one blink. Also used while asleep, so frame 1 is calm |
| 1 | `running-right` | 8 | 1.06 s | Going somewhere, to the right |
| 2 | `running-left` | 8 | 1.06 s | The same to the left (mirror only if nothing is one-sided) |
| 3 | `waving` | 4 | 0.70 s | Hello, look here |
| 4 | `jumping` | 5 | 0.84 s | Joy. First and last frame on the ground |
| 5 | `failed` | 8 | 1.22 s | A little sad, wants a hug |
| 6 | `waiting` | 6 | 1.20 s | Patient, looking at you |
| 7 | `running` | 6 | 0.82 s | Busy working: typing (the name is from the Codex format; it is not a run) |
| 8 | `review` | 6 | 1.03 s | Reading and thinking |

## What plays them
The app picks a *pose*, and `ROW_FOR_POSE` turns the pose into a row: idle, sleep, back → `idle`; wave, ring, toss → `waving`; cheer, party, jump → `jumping`; worried, sad → `failed`; work, type → `running`; wait, stow → `waiting`; catch, review → `review`; turn → `running-right`.

Seven regular moments a character may answer with its own pose (`REACTION_KEYS` in `crates/pluto-core/src/pets.rs`), with the app's defaults:

| Moment | Default pose | Row |
|---|---|---|
| `task-added` | catch | `review` |
| `task-started` | work | `running` |
| `task-done` | cheer | `jumping` |
| `all-done` | party | `jumping` |
| `task-deleted` | toss | `waving` |
| `reminder` | ring | `waving` |
| `focus-done` | from the focus result | `jumping` or `waving` |

Choose 1-3 to change in `pluto.json` where the personality asks for it. Leave the rest: people learn what the defaults mean.

## The special
Exactly one, in `pluto.json`: `name` (≤ 30 characters), `line` (≤ 80, in the character's voice), `pose`, `trigger` (`click`, `tasks` or `daily`), `every` (2-50).

**The special has its own picture:** `special.webp` beside the sheet, eight frames of 192x208 in one row (since 2026-12-31). The app plays it once, holds frame 6 for about a second and ends on frame 8; the times are `SPECIAL_MS` in `SpritePet.tsx`. Still set `pose` to the closest regular row: older Pluto versions, and packs without the file, play that instead. A pack's `pluto.json` cannot claim frames that are not there; the app looks at the file.

Plan a special as 8 frames: 1 calm - 2 anticipation - 3-5 the one idea - 6 the peak pose, which must work as a still - 7 settle - 8 equal to frame 1. One idea only, done with the body or the thing the character always carries.

## Expressions
Happy (eyes curve up), focused (upper lids lower, eyes down), sad (inner brows up, one tear touching the cheek), curious (head tilt, one brow), asleep (closed, curved down). Draw them as the same face moving, not as new faces.
