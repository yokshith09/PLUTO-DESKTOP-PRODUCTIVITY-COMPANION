# Website UI plan: from "nice" to "can't miss it" (2026-12-12)

Owner's ask: "push to your maximum, improve the website UI, plan how we can improve the UI to top
notch and hero visuals, 3D interactive elements; it should grab the users."

## What is actually holding the site back (in order of cost to downloads)

1. **The first screen didn't show the product.** A headline, a small bear and a planet: nothing
   said "this lives on *your* desktop". Fixed in Phase 0 (below).
2. **Stale and scary download details.** The hero says "Version 0.6.2" while 0.7.0–0.7.2 are
   published on GitHub, and the installer is unsigned, so Windows SmartScreen warns on first run.
   That warning loses more people than any animation wins back. Code signing is on hold (owner).
   *Needs the owner:* point the site at 0.7.x? sign the app?
3. **The page is very long** (about 15,000 px at 1440×900): seven pinned scroll scenes, with
   large empty areas between them. People who don't scroll to the end never see the finale.
4. **No proof.** No install count shown (the counter exists but is hidden), no quotes, no
   "made by" line. One honest number beats three effects.
5. **The header's five colour dots sit next to Download** and compete with it.

## Phase 0: built 2026-12-12 (in this change)

- **Hero stage**: the real Today screen as a tilted glass window floating above Pluto, in CSS 3D
  (no library, nothing loaded from other sites). It follows the mouse (eased; touch keeps a resting
  angle). Four live pieces float at their own depths: a focus timer that really counts down from
  25:00, a task that ticks itself off every few seconds while the bear on the planet jumps, a
  "Standup in 5 min · Join" reminder, and "5h 53m focused today" with a sparkline.
- Headline a little smaller beside the stage; phone and tablet layouts checked (stage drops under
  the copy on phones, two pieces hidden on mid widths).
- Reduced motion: no tilt, no bobbing, no timer; the task shows as done. Screen readers skip the
  stage (it repeats what the copy says). Test in `src/website.test.ts`.

## Phase 0b: real 3D hero, built 2026-12-12 (owner: "this is moderate, I want outstanding, real 3D")

- **WebGL scene over the planet** (`scripts/site-3d/hero.js` → `website/hero-3d.js`, three.js 0.186
  bundled and self-hosted, ~150 KB gzipped, loaded after the page shows, only on wide screens with
  WebGL 2, motion allowed and no Save-Data).
- **A 3D bear made in code** (no model file existed): soft fur with sheen, cream belly and muzzle,
  pink ears and cheeks, glossy eyes and nose. It breathes, blinks, follows the pointer with its head,
  waves when clicked (with the hello bubble), jumps with squash and stretch when a task is finished,
  and spins when dragged, then turns back to face you.
- **The real Today screen as a thick glass slab** with a crisp title bar and an accent-coloured glow,
  turning toward the pointer and lifting away as you scroll.
- **Four 3D cards with live content**: a 25:00 focus timer that counts down (click to pause), a task
  you can click to finish (bear jumps, 3D confetti), a calendar reminder with Join, today's focus time.
  Hover lifts a card toward you.
- **Dust drifting in the light**; the colour picker recolours the glow and cards live.
- The flat CSS stage stays as the fallback on phones, reduced motion and no WebGL.

## Phase 0c: the story bear, built 2026-12-12 (owner: "keep the bear that tells the story of Pluto", "bear drop from above to below")

- One 3D bear for the whole page instead of six separate 2D bears. It stands on Pluto in the hero,
  then drops (a little hop, a fall with arms up and one turn, a squash and a puff of dust on landing)
  to each next part as you scroll, and hops back up when you scroll back.
- Its part in each section: gathers the scattered notes into the window (arms up, jumps when they
  land); sits by the Try-it list and jumps for each ticked task, with confetti when all are done;
  in the day it stretches at 08:30, types at 10:00, looks at the screen with a paw at its chin at
  13:00, writes at 17:30 and sleeps with floating Zzz at 22:00; balances on the Companion moon in
  the orbit; waves beside the last Download button.
- Click it anywhere to wave (the hero and Try-it bubbles still answer), drag it to spin; it looks
  toward the pointer from wherever it stands. The pointer-following guide pet steps aside while the
  story bear is on (desktop only).
- Phones, reduced motion and no WebGL keep the 2D bears exactly as before.
- **Video:** waits on a real 10-second capture from the owner's Windows PC (not made here).

## Phase 0d: plush bear, no screen in the hero (2026-12-12, owner: "remove the Pluto screen", "the bear looks AI generated, render it smoothly")

- The app screen is out of the hero (3D and flat fallback); the four live cards float on their own.
- The bear is rebuilt: body, head and arms are each one seamless surface moulded from a smooth blend
  of rounded shapes (marching cubes over signed distances), with true-distance normals (no facets),
  colours painted into the surface (cream muzzle, belly and paw pads, pink inner ears, blush), soft
  shade baked into creases, a faint fabric grain, and soft studio light (a room environment) with a
  warm key and a cool rim. Eyes and nose stay glossy, like a plush toy's.

## Next for the hero: elements to bring in (owner to pick)

1. **Pick your companion in the hero**: the same moulding makes 3D Mochi, Pip, Bolt and Ghosty;
   a small switcher swaps the character on the planet, and the story bear follows the choice.
2. **Wish on a shooting star**: stars streak past now and then; click one and it turns into a task
   card that drops into the floating cards ("Make a wish: added to today").
3. **Drag the sun**: a small sun on the horizon you can drag from dawn to night; the light, sky and
   the bear follow (stretching at dawn, asleep at night), previewing the day story below.
4. **Charon and depth**: Charon orbiting behind Pluto, and three layers of stars at real depth for
   parallax as the mouse moves.
5. **The bear's corner of Pluto**: a tiny desk, lamp and mug on the horizon; left alone for 10 s the
   bear sits and types.
6. **Cards as toys**: the task card flips over to a big check when finished; the timer becomes a
   small 3D clock ring.
7. **A satellite with the Download banner** circling Pluto; click it to jump to downloads.
8. **Atmosphere**: a soft aurora along the horizon and a gentle glow on bright accents.

## Phase 1: hero that sells in 5 seconds (about 1–2 days)

| Item | Why | Needs |
|---|---|---|
| **10-second real capture**: the pet walking on a real Windows desktop, a task ticked, confetti | Nothing convinces like the real thing; we can't fake an OS screen honestly | Owner records on Windows (OBS, 1920×1080, 10 s); we encode to WebM/MP4 under 1.5 MB with a poster |
| Show the install count in the hero ("Installed 1,2xx times") once it is worth showing | Proof | Owner's call on the threshold |
| Fix "Version 0.6.2" → the published version, read from one place | Trust | Owner yes |
| Smaller hero image (`srcset` 800/1200/1600) | Hero image is about the largest paint; phones download 1600 px today | None |
| Magnetic primary button + soft glow that follows the pointer | Draws the eye to Download | None |

## Phase 2: interactive 3D moments (about 3–5 days)

Real 3D needs a 3D pet, and **we don't have one**: every pet is a 2D sprite sheet. Two routes:

- **A. Pre-rendered 3D (recommended first).** Render the bear as a turntable (36 angles) and a few
  3D poses in Blender or an AI 3D tool, export as sprite sheets. The site's sprite engine already
  plays them; drag left/right spins the bear in "3D" with no WebGL library and no CSP change.
  Cost: one model. Owner or a designer makes it (the Canva route failed: downloads blocked here).
- **B. Live 3D (three.js, self-hosted, about 150 KB gzipped).** A glTF bear on the planet that
  turns to the cursor, can be spun, and wears outfits. Most impressive, heaviest, and needs a
  rigged model. Do after A proves the model looks right.

Other moments, no model needed:
- **Drag the pet onto a fake desktop** (the "Try it" section): it walks to where you drop it,
  waves, sits on the window edge, exactly like the app. Uses existing sprite rows.
- **Orbit you can spin**: the WebGL planet in "A small world" turns with drag; the five feature
  cards orbit it in 3D and open on click.
- **Outfit try-on in 3D-tilted cards** in the dressing room.

## Phase 3: tighten and polish (about 2 days)

- Cut the page to five beats: Hero → Problem/fix → Try it → A day with Pluto (one pinned scene,
  not four) → Download. Move the rest to Features. Target under 9,000 px.
- Section transitions: the night sky fades to dawn as you scroll (one gradient driven by scroll).
- Colour dots move into the footer or a single swatch button (owner's call).
- Performance budget, checked in CI with Lighthouse: LCP < 2.5 s on a mid phone, CLS < 0.05,
  total JS < 120 KB without three.js.
- Accessibility kept: every effect off with reduced motion; nothing that moves takes clicks
  unless it says so.

## Decisions the owner needs to make

1. Point downloads and the version line at 0.7.x?
2. Record the 10-second capture (Phase 1's biggest win)?
3. 3D: the live three.js route is now in use for the hero. Next: a designed glTF bear (better than the shapes-in-code one) and 3D in the orbit and finale scenes?
4. Can the page be cut to five beats, with the rest on Features?
5. Colour dots: keep in the header, or move?
