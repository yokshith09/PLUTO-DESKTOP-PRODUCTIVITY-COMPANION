# Character prompts (2026-12-04)

Pluto plays **2D sprite sheets**. "3D" here means a 3D-rendered look (soft lighting, depth, like Clash Royale or Pixar stills) drawn as flat 2D frames.

## The grid Pluto needs (every character)
- One PNG/WebP, **1536 × 1872 px**, transparent background, 8 columns × 9 rows, each cell **192 × 208 px**, character centred, feet on the same line in every cell, same size in every cell.
- Rows (frames): 1 idle (6) · 2 walk right (8) · 3 walk left (8) · 4 wave (4) · 5 jump (5) · 6 sad (8) · 7 thinking (6) · 8 typing on a laptop (6) · 9 reading a book (6). Unused cells stay empty.

## How to make them (works with any image tool)
Image tools rarely draw 60 matching frames in one go. Do it in two passes:
1. **Reference sheet:** the character from the front, side and back, plus three expressions, on white. Generate until you love it; this fixes the look.
2. **One row at a time:** attach the reference sheet and ask for one strip, **1536 × 208, 8 frames left to right, transparent background**, for one row. Same character, same size, feet on the same line.
Send Claude the reference and the nine strips; Claude stitches the sheet, checks alignment and packages `pet.json` + `spritesheet.webp`.

Add this line to every prompt: *"Consistent character, same proportions and colours in every frame, no text, no watermark, no background, soft 3D-render style with gentle rim light, readable at 96 px."*

---

## 1. The girl (your saree reference)
**Before use: is the face a real person? If yes, Pluto needs that person's written OK.**
> Reference sheet of an original cute young Indian woman, chibi-realistic proportions (head about 1/3 of body height), big expressive dark-brown eyes, warm brown skin, long black hair in a loose braid with a jasmine string, small bindi, wearing a soft pastel-pink cotton saree with a gold border and a short-sleeved blouse, simple gold studs, barefoot sandals. Front, side, back views and three faces: happy, surprised, sleepy. Soft 3D-render style, white background.

Row example (typing):
> Using the attached character, an 8-frame animation strip, 1536×208, transparent background: she sits cross-legged typing on a small laptop, head bobbing slightly, one blink in frame 5, loops smoothly.

## 2. Panda (realistic lookalike)
> Reference sheet of a giant panda cub, realistic fur texture and true panda markings (black eye patches, ears, legs and shoulder band), slightly enlarged head and eyes for cuteness but clearly a real panda, round belly, holding a short bamboo stalk. Front, side, back views and three faces: content, curious, sleepy. Soft 3D-render style with natural fur shading, white background.

Row example (sad):
> Using the attached panda, an 8-frame strip, 1536×208, transparent: sits down slowly, ears droop, hugs the bamboo, small sigh in frame 6, loops.

## 3. Rabbit
> Reference sheet of a cute fluffy lop-eared rabbit, cream and light-caramel fur, big glossy brown eyes, pink nose, small round tail, slightly oversized head, tiny soft paws. Front, side, back views and three faces: happy, startled, sleepy. Soft 3D-render style, realistic soft fur, white background.

Row example (jump):
> Using the attached rabbit, a 5-frame strip, 1536×208 (frames in the first 5 cells), transparent: crouch, spring up with ears flying, peak, land, settle.

## 4. Squirrel
> Reference sheet of a cute red squirrel, russet-orange fur with a cream belly, big bushy curled tail, tufted ears, bright black eyes, holding an acorn, slightly oversized head. Front, side, back views and three faces: cheerful, curious, worried. Soft 3D-render style, realistic fur, white background.

Row example (thinking):
> Using the attached squirrel, a 6-frame strip, 1536×208, transparent: taps its chin with a paw, tail flicks once, looks up, small "idea" ear twitch on the last frame, loops.

## 5. Original swordsman (instead of Zoro)
Zoro belongs to One Piece (Eiichiro Oda / Shueisha / Toei) and can't ship in Pluto. An original anime-style swordsman, deliberately different (no green hair, no three swords, no haramaki or earrings that copy him):
> Reference sheet of an original anime-style young swordsman, chibi proportions, spiky dark-indigo hair with a white headband, calm amber eyes, a small scar on the chin, wearing a navy hakama and a short grey haori with a wave pattern, one katana in a red scabbard at his hip, straw sandals. Front, side, back views and three faces: confident grin, focused, sleepy. Soft 3D-render anime style, white background.

Row example (reading):
> Using the attached swordsman, a 6-frame strip, 1536×208, transparent: sits with the katana leaning on his shoulder, reads a small book, turns a page in frame 4, loops.

## Rules
- No real person's face without their written OK. No characters owned by others (Zoro, Doraemon, Chhota Bheem's Jaggu, Spider-Man).
- Nothing sexualised; ordinary, friendly poses only.
