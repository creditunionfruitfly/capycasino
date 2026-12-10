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
