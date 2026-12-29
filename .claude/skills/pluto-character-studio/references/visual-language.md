# Visual language

What makes a character look like it lives in Pluto, whoever it is.

## The look
Soft 3D, like a vinyl or plush toy photographed in soft light. Not flat vector, not pixel art, not realistic fur or skin. Even a character "made of" paper, pixels or cloud is a *toy* of that thing.

| Element | Standard |
|---|---|
| Light | One soft key light from the top-left, a thin warm rim light on the right edge. The same in every row, also when facing left |
| Shadow | On the body only. Never on the ground, never a drop shadow: the background is cut away |
| Edge | Clean and closed, slightly darker than the fill. No hair-thin parts: nothing thinner than 1/40 of the height |
| Eyes | Large, dark, glossy, wide apart, below the middle of the head; one big highlight top-left, one small bottom-right |
| Mouth | Small, close under the eyes. Expression comes from eyes and brows first |
| Cheeks | Soft blush, the one detail every character shares (a screen face may glow instead) |
| Colour | 3 main colours + 1 accent. The main colour covers at least half the body |

## Proportions
- Head (or the part with the face) 45-55% of the height; two heads tall at most.
- Limbs short and thick. Feet flat and wide enough to look steady.
- Face at least 40% of the head's width; each eye at least 9% of the character's height, so it is 5-6 px at 64 px.
- Whole character close to 5:6 (width:height), so it fills a 192x208 cell without a wide tail or wing shrinking the body.

## Bodies that are not an animal on two legs
| Body | Decide in the brief |
|---|---|
| Floats (jellyfish, spirit) | What the lowest point is: it stays on the baseline in every row. Bobbing is squash and stretch, not travel |
| Two characters | They touch or are linked in every frame, are the same size, and move as one silhouette |
| No arms (star, cloud, mushroom) | Which part waves, types and holds the page. Prefer a body part over new arms |
| Screen face | Which few shapes make the expressions; the screen never shows text |
| Breaks up (pixels, paper) | Pieces stay touching the body. Loose pieces are lost or mistaken for another frame when the background is cut |

## Materials, in words an image model follows
plush: matte short-pile fabric, soft folds - vinyl: smooth matte toy, soft broad highlights - paper: crisp folded planes, one tone per plane, visible thickness - jelly: translucent, opaque enough that the outline is solid, inner light not outer glow - robot shell: satin plastic, rounded panels, two seams at most - cloud: dense whipped puffs with a clean edge, no mist.

## Palette
Give hex values. Check on both a white and a near-black desktop: at least one of the fill or the edge must stand out on each. A very light character needs a darker edge; a very dark one needs a lighter rim. The eyes must stand out from the face by a wide margin.

## A set
Same light, eyes, blush, edge weight and head size. Different silhouette, material and main colour. The test: fill each one black; can you still name it?
