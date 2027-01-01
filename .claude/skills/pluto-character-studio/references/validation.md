# Validation: when is it good enough?

Five gates, in order. A character that fails one goes back, it is not patched later.

## 1. Brief
`scripts/studio.py check <brief>` passes.

## 2. Base picture
- [ ] Name three things that make it *this* character. All three are visible at 96 px.
- [ ] `studio.py size`: eyes readable at 64 px; edge visible on the white and the dark desktop; the black shape is recognisable.
- [ ] Beside the canonical character it looks like the same toy maker.
- [ ] Not close to a known character. If unsure, search by picture; if still unsure, change it.
- [ ] The owner has seen it and said yes.

## 3. Every row
- [ ] Right number of frames, whole body in every frame, nothing touching a neighbour.
- [ ] Same character as the base: markings, colours, prop side.
- [ ] The row says its one thing when seen as a GIF for two seconds, without a caption.
- [ ] The last frame leads into the first.

## 4. Pack
Modelled characters: `studio.py make` does this. Generated strips:
```
python3 skills/pluto-character/scripts/pack.py build <strips> <out> --id <id> --name <Name> --extras <pluto.json>
python3 skills/pluto-character/scripts/pack.py check <out>/<id>
```
Look at `qa/contact-sheet.png` and the GIFs. The check measures feet, centre, size, empty cells; it cannot see a wrong face. You must. `studio.py play <packs> out.html` shows every character moving at the speed of the app.

## 5. In the app
- [ ] `packs/<id>/` holds `pet.json`, `pluto.json`, `spritesheet.webp` and `special.webp` (the special's own eight frames in one row, 1536x208), and all four are in `src-tauri/tauri.conf.json` under `bundle.resources`; `src/features/character/bundle.test.ts` lists the id.
- [ ] `pnpm vitest run src/features/character src/pet` and `cargo test -p pluto-core pets` pass.
- [ ] Accessories sit on the head (wardrobe). A head that is not a head (star, jellyfish) needs a look.
- [ ] Watched on a real Windows and macOS desktop, at 100% and 150% scaling, on a light and a dark wallpaper. Until then: **Unverified**.

## Reporting
A table per character: base, nine rows, special, pack check, in the app, watched on a real desktop. Each cell is yes, no or not started. No other words.
