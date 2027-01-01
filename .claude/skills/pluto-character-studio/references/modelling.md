# Modelling and animating a character

The way all twenty characters of collections 1 and 2 were made. No account, no credits, no drift: every frame is the same model in another pose, so size, colours and markings cannot change between frames.

## Set up once
Python 3.13 in its own environment: `pip install bpy==5.2.6 pillow numpy`. `bpy` is Blender as a package; nothing else to install.

## One command
```
python .claude/skills/pluto-character-studio/scripts/studio.py make desktop-pet-docs/design/collection-2 <work folder> [id ...]
```
Checks the brief, renders 65 frames per character, packs them, runs the pack check. Stop it whenever you like: the next run goes on where it was. Change one character's code and only that one is rendered again. About 3 to 5 seconds a frame on four cores, so 4 to 6 minutes a character.
Then `studio.py play <work>/packs out.html` makes one page with everybody moving. **Look at it, and at `<work>/frames/<id>/qa.png`. The check cannot see a wrong face.**

## The files
| File | What it is | Touch it when |
|---|---|---|
| `<collection>/<id>.json` | the brief: who it is, reactions, the special in words | first |
| `<collection>/cast.py` | one function per character: the model | the body is wrong |
| `<collection>/moves.py` | one function per character: what it does its own way, and the special | the acting is wrong |
| `scripts/model/toy.py` | shapes, colours, eyes, mouths, laptop, page, light, camera | the whole set should change |
| `scripts/model/rig.py` | the pose, joints, and the nine rows everybody shares | the whole set should move differently |
| `scripts/model/fx.py` | bubbles, sparkles, dots, ribbons for specials | a new kind of effect |
| `scripts/model/sheet.py` | frames to pack | the pack format changes |

## A new character, step by step
1. Brief from `templates/brief.json`, `studio.py check`.
2. Model: `def <id>():` in `cast.py`. Start with `about(tone=eyelid colour, front=(y, z, x))`: where the hands meet in front of the belly. Body with `melt([...])`, `s = Skin(b)`, then eyes, mouth, blush on the skin. End with `return dict(top=height, wide=width, neck=(from, to))`.
3. **Joints, while you model** (this is what makes it move):
   - an arm or leg: `tube(limb("armR", [points from the body outwards])[0], colour)`; the second thing `limb` returns is a matrix for the hand or shoe: `put(M, hand)`. Names: `armL armR legL legR`, L is the viewer's left.
   - a foot without a leg: `put(leg("legL", hip, foot), foot_object)`.
   - whatever trails behind: `tag(object, name, pivot)` with a name from `ear tail hair wing gill leaf plume` (+ L or R). These swing by themselves in every row.
4. Look: `render.py <collection> out <id> --samples 24 --scale .7`, then `animate.py <collection> out <id> --rows idle,running-right,running --frames 0,3 --px 60 --samples 6` (seconds, not minutes).
5. Acting: `def <id>(p, row, i):` in `moves.py`. The shared pose is already set; change only what makes it *this* character: a waddle, a slow blink, a tail. `p.set(...)` refuses a name it does not know.
6. The special: eight frames, `if row == "special":`. 0 and 7 calm, 1 wind up, 2 to 4 the move, **5 the peak (the app holds it for a second)**, 6 settle. Extra objects with `fx`, through `p.fx["after"]`.
7. `studio.py make`, look, fix, again.

## What a pose can say
`turn lean fwd roll pitch hop dx squash` move the whole toy · `nod tilt yaw` the head · `eyes` open/closed/happy, `look`, `lid`, `brows` up/sad/focus, `tear`, `mouth` smile/grin/big/sad/o/flat, `blush` · `limbs` = `raise_`, `swing`, `aim` + `reach`, `at` "type"/"hold"/(x, y, z), `step` (forward, up, toe) · `parts` degrees, `sizes` factors · `prop` laptop/page · `glow` · `fx` anything the model function reads itself.

## Learned the hard way
- A raised arm disappears behind a big head: aim it **out**, not up.
- A mouth or an eye hides behind the laptop or the clipboard: lower `front` z, or only for that row with `fx=dict(hands=-.2)`.
- Python's own words are taken: a character called `zip` needs `from builtins import zip as pairs` in `cast.py`.
- One wide pose makes the character small in all rows, because one size fits all of them. `sheet.py` says which frame limits it ("limited by width of waving 1"): fix that frame. The special may be wide; it is fitted on its own.
- Thin lines vanish at 128 px. Nothing thinner than a fingertip.
- 104 px a unit and 10 samples look the same at pet size as three times the work. Do not turn it up for the sheet.
