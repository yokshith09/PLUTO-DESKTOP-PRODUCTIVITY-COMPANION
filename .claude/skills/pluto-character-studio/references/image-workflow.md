# Making the pictures

## Two ways
| Way | Good for | Cost |
|---|---|---|
| **Model it** (`scripts/model/`) | Toy-like characters made of simple shapes. Every frame is the same character by construction, with a real transparent edge | Free, runs anywhere, no account |
| **Generate it** (an image tool) | Fur, folded paper and other looks that are hard to model | The owner's credits; strips drift |

One set uses one way where it can; if it mixes them, compare the two side by side at 96 px for light, eyes and strength of colour.

### Modelling
1. Python 3.13 with `pip install bpy==5.2.6 pillow` in its own environment.
2. One function per character in `<collection>/cast.py`, built from `toy.py`: `ball`, `tube`, `box`, `lathe`, `petal`, `plate`; `melt` joins shapes into one soft body; `Skin` finds the surface; `eye`, `smile`, `grin` and `line` sit on it. Colours and blush are painted with `spots`.
3. `python scripts/model/render.py <collection> <out> <id> --samples 24 --scale .7` for a look in ten seconds, without the options for the final picture.
4. The studio light in `shoot` is the same for everyone. Change it for the whole set or not at all.

## Before the first picture
- Which tool? It must accept a **reference picture** and give back the **full-size** file. A tool that only returns a small preview is good for choosing a look, not for production.
- Whose money? Say what a run costs before using anything that charges, and ask.
- Uploading the owner's concept art to a tool gives that company a copy. Only do it with a tool the owner connected or named.
- A blocked host is asked for once, not worked around.

## Base picture
1. `scripts/studio.py prompt <brief>` prints the finished prompt. Attach the concept picture as identity, and the approved canonical character as style.
2. Make 2-3, pick one. Look for: right identity, whole body, feet flat, flat background, no ground shadow, no loose parts, no text.
3. `scripts/studio.py size <picture> <out.png>` and look at it.
4. Change **one thing per retry** and say it first in the prompt ("Same picture, but the tail is thicker"). After three tries at the same fault, the design is the fault: simplify it in the brief.

## Row strips
- One wide picture per row, with the base picture *and* the slot guide (`pack.py prepare` makes them) attached.
- Say the number of frames twice, and list what each frame shows.
- Strips drift. Compare each one to the base for: eye size, colours, which side the prop is on, height.
- If a tool cannot hold eight frames, make two halves of four with the same base, or single frames posed from the base. Do not fill a row by nudging one picture: it reads as a glitch.

## Background
A flat colour far from every colour in the character: green normally, cyan for a character with green or red parts, magenta for a green one. The colour is in the brief (`background`). Glow, mist and see-through edges mix with the background and leave a coloured fringe: ask for a solid edge and light *inside* the body.

## Keep
Base picture, strips, the exact prompts and the tool's name, in the run folder; the brief in the repository. Without these nobody can redo one row a month later.
