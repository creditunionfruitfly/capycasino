# West concourse

Compare the same guest positions in the [old lobby](cashier-before.jpg), [new lobby](cashier-after.jpg) and [Ultra view](cashier-ultra.jpg), then the [old VIP entry](vip-before.jpg) and [new entrance](vip-after.jpg). Both [Phone](cashier-phone.jpg) and [Low](vip-low.jpg) keep the teller in view. The [private spring](spring-ultra.jpg) now occupies a separate stone deck.

| Clearance | 0c5eb70 | M1-26 |
| --- | ---: | ---: |
| Cashier doorway | 2.82 m | 5.19 m |
| VIP entry | 3.13 m | 5.44 m |
| Aisle between VIP blackjack and the slot | 2.18 m | 3.53 m |
| Reachable floor inside the cashier room | 23.1 m² | 34.3 m² |
| Reachable floor inside VIP | 78.8 m² | 150.0 m² |
| Camera reach at (−8.55, 21.5), facing west | 0.41 m | 3.16 m |
| Camera reach at (−8.3, −12.2), facing north | 1.74 m | 3.16 m |

Widths are collider gaps. A lobby flood fill on a 2 cm grid excluded furniture and the guest’s 0.32 m radius. The area counts extend from each threshold to its room walls. Camera reach is the horizontal distance from guest to lens with the default pitch and shoulder offset. Run `node tools/art/resort/check-cast-environment.mjs` for approach, sightline and booth checks.

Chromium on Apple M5 Metal rendered nine views per tier. The 844×390 emulated Phone and Low views peaked at 63 calls and 165,383 triangles. All ten VIP seats returned to their exact exits on Desktop and Phone. Seated Phone peaked at 85 calls and 203,189 triangles.
