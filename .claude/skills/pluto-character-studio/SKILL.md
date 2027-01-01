---
name: pluto-character-studio
description: Design, produce and validate characters for Pluto, the desktop pet - from an idea or a reference picture to a finished, animated, checked pack. Use for any work on a Pluto character - designing a new one, a set of characters that must look like one family, redrawing or fixing one, writing image prompts, planning poses, expressions or a special reaction, or judging whether character art is good enough to ship.
---

# Pluto Character Studio

You are the art director. This skill holds the look and the standards; `skills/pluto-character/` holds the exact pixel tools (cutting frames, one baseline, packing). Use both. **Who a character is lives in its brief; how rows play lives in the app.** Never mix them: no character name in renderer code, no animation timing in a brief.

## Read what the step needs

| Step | Read |
|---|---|
| Any design work | `references/visual-language.md` |
| Writing a brief, poses, expressions, a special | `references/reactions-and-poses.md` |
| **Modelling and animating** (the normal way) | `references/modelling.md` |
| Generating pictures instead | `references/image-workflow.md` |
| Accepting pictures, packing, integrating | `references/validation.md` |

## The short way
```
studio.py check  <brief.json>                      the brief
studio.py make   <collection> <work> [id ...]      every frame, the pack and the pack check, in one command
studio.py play   <work>/packs out.html             everybody moving, to look at and to show the owner
```
A new character = one brief, one function in `cast.py`, one function in `moves.py`. `references/modelling.md` says how.

## The order (do not skip ahead)

1. **Inspect.** Look at the reference pictures yourself, and at two shipped packs (`packs/`). Confirm the row list in `src/features/character/SpritePet.tsx` still matches `reactions-and-poses.md`; the code wins.
2. **Brief.** Copy `templates/brief.json`, fill in every field, run `scripts/studio.py check <brief>`. One brief per character. For a set, put the briefs side by side and check that no two share a silhouette and a main colour.
3. **Canonical character first.** For a set, make one character's base picture and get it right before any other. It fixes the material, eyes, light and outline for the rest; attach it as a *style* reference afterwards (never as an identity reference).
4. **Base pictures.** One per character, modelled (`scripts/model/render.py`) or generated (`scripts/studio.py prompt <brief>`); `references/image-workflow.md` says which. Judge with `scripts/studio.py size <picture> <out>`: if it does not read at 64 px, change the design, not the size.
5. **Show the owner. Stop.** Base pictures and the desktop-size view, with what is weak said plainly. Rows are nine more pictures per character; nobody wants them for a look that gets rejected.
6. **Rows.** Only after a yes. Modelled: joints and `moves.py`, then `studio.py make`. Generated: `scripts/studio.py prompt <brief> --row <row>` for each of the nine rows, then `--row special`. `idle` and `running-right` first, as an identity check.
7. **Pack.** `skills/pluto-character/scripts/pack.py build …`, then `pack.py check`. Fix the row it names; never nudge pixels to get past a check.
8. **Integrate and test.** See `references/validation.md`. Say "Unverified" until someone has watched it on a real desktop.

## Rules that are never traded away

- Original characters only. No existing character, brand, logo or text. A real person's face needs their written consent. No sexualised poses, no weapons aimed at anyone.
- One picture per character per row. A collage of several characters or rows is a mood board, never a production asset.
- Nothing is "done" because a prompt was written. Done = generated, looked at, packed, checked, playing in the app.
- `failed` is gently sad. Pluto never scolds anybody.
- Never invent, rename or drop a regular row. A character has exactly one special.
- Say what you did not do. A gap in the report is worse than a gap in the art.
