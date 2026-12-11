# Art style v0

Reference: the owner supplied `concepts/capy-dealer-concept.jpg`. Its upright, broad, faceted capybara and crisp dealer uniform anchor the cast.

## Scale and silhouette

- Character height is 1.6 m; the floor pivot is midway between the feet. +Y is up and the muzzle faces +Z.
- Head is about one quarter of standing height. Keep a long, blunt muzzle, high eyes and ears, wide barrel torso, short legs, tiny tail, four front digits and three hind toes.
- Dealers keep a straight vest line. Guards broaden the shoulders; the Big Cheese grows in width as well as height. The face and feet stay recognizably capybara across outfits.
- The M0 capsule is a static blockout on this silhouette. The shared skeleton defines later skinned LODs and clips.

## Facets and surfaces

- Show deliberate planar changes at brow, cheeks, muzzle, shoulders and haunches. Avoid smooth spheres and tiny noisy triangles. Flat shade character geometry; let Gouraud lighting soften transitions.
- Keep LOD0 near 2,500 triangles, LOD1 near 1,200 and LOD2 near 400. Four skin weights at most per vertex. The M0 capsule is below the LOD2 ceiling.
- Body and most props use palette based vertex colors. Painted fur textures are out. The shared atlas is 256 by 256, with flat swatches, nearest sampling and no mip bleed.

## Color and Deco UI

- Fur ranges from honey to umber with lighter muzzle planes and dark brown paws. Dealer vest is burgundy, shirt warm cream, bow tie charcoal, buttons brass. Visor uses burgundy and cream stripes. These are sampled from the owner concept; exact swatches live in `palette.json`.
- Lounge UI uses deep plum panels, cream text and brass rules. Use stepped corners, thin parallel lines and restrained fan shapes. Burgundy signals selected controls; mint is reserved for positive action. Never make a losing result look celebratory.
- Preserve contrast in text and controls, a four-color deck option, numeric Heat and reduced motion. Color never carries a game result by itself.

### Seated table preview

Stack two shallow brass-edged rectangles along the bottom of the first-person view. On the upper felt-green bar, place the Preview label and table name first, followed by the two public readouts. Use cream faces with distinct ranks and suit shapes for known cards. Show a patterned back for a hole card. At roulette or dice tables, use the same space for the selected bet and the last pocket or roll.

On the lower burgundy bar, group decisions on the left. A selected decision has a pale brass fill and dark lettering. Group the chip selector, Add chip, Clear and the preview wager on the right. Pair the chip icon with a numeric denomination and a dropdown arrow. Keep controls at least 44 pixels across and tall. Reserve the lower-right corner for Leave and keep the center of the felt visible on a landscape phone.
