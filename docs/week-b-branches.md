# Week B branch register

[Handoff and priorities](week-b.md) · [Grand Promenade evidence](tasks/Reserve-A.md#release-evidence)

## Grand Promenade

The reserve pass added eight remote branches and nine local branches.
That brought the totals to **72 remote** and **68 local** at assembly.
The seven role branches below feed one release branch,
`master/reserve-a-grand-promenade`. Count their changes once when
reconciling the release with main.

| PR | Source branch | Delivery | Release branch commit and check |
| --- | --- | --- | --- |
| [#63](https://github.com/creditunionfruitfly/capycasino/pull/63) | `engine/reserve-a-transport` | Static room grid and two-bounce paths | [`d83cd8e`](https://github.com/creditunionfruitfly/capycasino/commit/d83cd8e782223bbbc89fc2580690b5dd44579619) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52000502555/job/160779414945) |
| [#64](https://github.com/creditunionfruitfly/capycasino/pull/64) | `engine/reserve-a-directory` | Directory search, map and guided walks | [`180e3b0`](https://github.com/creditunionfruitfly/capycasino/commit/180e3b02e1a2b7524d1f59894998a5e5f0110e18) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52000995209/job/160780951031) |
| [#65](https://github.com/creditunionfruitfly/capycasino/pull/65) | `artist/reserve-a-marquetry` | Finer capy carpet and desktop Deco detail | [`4cda314`](https://github.com/creditunionfruitfly/capycasino/commit/4cda3147596f6ca3789151793688d0ba8c0da738) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52001517126/job/160782632632) |
| [#66](https://github.com/creditunionfruitfly/capycasino/pull/66) | `engine/reserve-a-hdr` | HDR integration, filtering and adaptive quality | [`142885c`](https://github.com/creditunionfruitfly/capycasino/commit/142885cc4f11c53f956482559e88e78230f624d9) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52004799356/job/160793158844) |
| [#67](https://github.com/creditunionfruitfly/capycasino/pull/67) | `artist/reserve-a-review` | Seven original review views with provenance | [`ee5a628`](https://github.com/creditunionfruitfly/capycasino/commit/ee5a6285552fa14b01b7a4a43744390ca3ef40ab) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52005268694/job/160794656744) |
| [#68](https://github.com/creditunionfruitfly/capycasino/pull/68) | `engine/reserve-a-activation` | Opt-in Ultra controls and desktop activation | [`9fb3499`](https://github.com/creditunionfruitfly/capycasino/commit/9fb3499c5de0cea8bdd0c191220ad0b0eca965f6) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52026362428/job/160862174277) |
| [#69](https://github.com/creditunionfruitfly/capycasino/pull/69) | `engine/reserve-a-postcards` | Postcard, HUD, chip inlays and card clarity | [`4cd247e`](https://github.com/creditunionfruitfly/capycasino/commit/4cd247eee5730b3442244062992854c73679f8cf) · [CI](https://github.com/creditunionfruitfly/capycasino/actions/runs/52034064887/job/160887159677) |

The additional local-only branch, `engine/reserve-a-lighting`, is the
original working copy. It includes #63's head and six subsequent changes
with matching stable patch IDs in #66, #68 and #69. The shader files also
match byte for byte. No separate lighting merge is needed.

## Audit before the reserve pass

The cutoff on 26 December 2026 was main [`34eec58`](https://github.com/creditunionfruitfly/capycasino/commit/34eec586b73568e6a5eac5bb53e93ee26b9c85ff).

Follow a PR number to review the original change or a commit to see what
landed on main. The local column compares each local branch with origin.
A dash means the branch was absent locally. The 64 remote branches included
61 PR heads, two QA branches and main. PR #1 no longer had a remote branch.

## Dependency work

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#1](https://github.com/creditunionfruitfly/capycasino/pull/1) | `dependabot/github_actions/actions-321546ba53` | — | Bump actions/setup-node from 7.1.0 to 7.2.0 in the actions group across 1 directory | Closed |
| [#2](https://github.com/creditunionfruitfly/capycasino/pull/2) | `dependabot/npm_and_yarn/dev-tools-5c4ee14cae` | — | Bump the dev-tools group across 1 directory with 6 updates | Open · CI passed |
| [#3](https://github.com/creditunionfruitfly/capycasino/pull/3) | `dependabot/npm_and_yarn/typescript-7.0.2` | — | Bump typescript from 6.0.3 to 7.0.2 | Open · install failed |
| [#4](https://github.com/creditunionfruitfly/capycasino/pull/4) | `dependabot/npm_and_yarn/types/node-26.6.11` | — | Bump @types/node from 24.19.2 to 26.6.11 | Open · CI passed |

## Bootstrap

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#5](https://github.com/creditunionfruitfly/capycasino/pull/5) | `engine/m0-4-roulette-math` | Behind by 2 | Prove single-zero roulette net returns | [`25fc65c`](https://github.com/creditunionfruitfly/capycasino/commit/25fc65c3ca8edd8c606f54a4772b7cba09d90068) |
| [#6](https://github.com/creditunionfruitfly/capycasino/pull/6) | `engine/m0-2-engine-core` | Matches | Add deterministic play clock and channel saves | [`4842a2b`](https://github.com/creditunionfruitfly/capycasino/commit/4842a2bffa9eb5420cea1af7a12b6de35a2b5755) |
| [#7](https://github.com/creditunionfruitfly/capycasino/pull/7) | `artist/m0-5-style-rig-palette` | Behind by 4 | Add M0 capy style rig and palette blockout | [`9c3c9de`](https://github.com/creditunionfruitfly/capycasino/commit/9c3c9de73b7524e5c2d834d57c1f65f39077cc4d) |
| [#8](https://github.com/creditunionfruitfly/capycasino/pull/8) | `composer/m0-6-audio-bootstrap` | Matches | Add M0 lounge cue, bank and owner inventory | [`321ab94`](https://github.com/creditunionfruitfly/capycasino/commit/321ab94a801e27987175880d1769903479f4ec99) |
| [#9](https://github.com/creditunionfruitfly/capycasino/pull/9) | `engine/m0-3-light-test` | Matches | Add Gouraud light-test room and tier evidence | [`7e1c034`](https://github.com/creditunionfruitfly/capycasino/commit/7e1c0346c15dd496b9f643a9d10fe5769c4a2bb2) |
| [#10](https://github.com/creditunionfruitfly/capycasino/pull/10) | `master/m0-7-milestone-exit` | Matches | Accept the M0 exit evidence (M0-7) | [`e09295d`](https://github.com/creditunionfruitfly/capycasino/commit/e09295db37b1bc809314ef90580b932576abf563) |

## Resort, guest and soundtrack

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#11](https://github.com/creditunionfruitfly/capycasino/pull/11) | `master/m1-0-floor-pass` | Matches | Enable resort exploration and allocate the scene budget | [`129ffc1`](https://github.com/creditunionfruitfly/capycasino/commit/129ffc1e4480967e761ab23f0e3d15d6bc7fa1f9) |
| [#12](https://github.com/creditunionfruitfly/capycasino/pull/12) | `artist/m1-2-materials-player` | Matches | Texture resort finishes and rig the opening-night guest | [`96472fc`](https://github.com/creditunionfruitfly/capycasino/commit/96472fc031c91356d0e37e61df48c6a22be5faa8) |
| [#13](https://github.com/creditunionfruitfly/capycasino/pull/13) | `artist/m1-1-resort-floor` | Matches | Model the full opening-night resort floor | [`452a86b`](https://github.com/creditunionfruitfly/capycasino/commit/452a86b6ab767d5865c8b53a40d69c92bd314b21) |
| [#14](https://github.com/creditunionfruitfly/capycasino/pull/14) | `engine/m1-3-opening-walk` | Matches | Open the resort with a playable capybara and follow camera | [`61bee39`](https://github.com/creditunionfruitfly/capycasino/commit/61bee39746dabb8b37b9c3dbbbdb67916f62150e) |
| [#15](https://github.com/creditunionfruitfly/capycasino/pull/15) | `engine/m1-3-floor-smoke-ticks` | Matches | Verify floor collision on simulation ticks | [`247d0d9`](https://github.com/creditunionfruitfly/capycasino/commit/247d0d995e7c07238bb0db2bd179fb705973863d) |
| [#16](https://github.com/creditunionfruitfly/capycasino/pull/16) | `engine/m1-4-splash-routing` | Matches | Enter the resort directly from the splash | [`11faf7f`](https://github.com/creditunionfruitfly/capycasino/commit/11faf7f1b9ba62129ad96acf664ece6bae776c72) |
| [#17](https://github.com/creditunionfruitfly/capycasino/pull/17) | `engine/m1-6-midi-runtime` | Matches | Play resort MIDI with quantized zone crossfades | [`e2d94cc`](https://github.com/creditunionfruitfly/capycasino/commit/e2d94cccb212c40e2d1daa715a267c0e226c8c12) |
| [#18](https://github.com/creditunionfruitfly/capycasino/pull/18) | `composer/m1-5-full-score` | Matches | Score the resort with an original house band | [`edd449f`](https://github.com/creditunionfruitfly/capycasino/commit/edd449f72229fc395f677d5ff76ed0c0f2ad6afa) |
| [#19](https://github.com/creditunionfruitfly/capycasino/pull/19) | `master/m1-8-score-ci` | Matches | Verify full score renders and enable resort music | [`cbd2a1b`](https://github.com/creditunionfruitfly/capycasino/commit/cbd2a1b6c1b968c999583fb3f285d0e4dd977e23) |
| [#20](https://github.com/creditunionfruitfly/capycasino/pull/20) | `engine/m1-7-audio-settings` | Matches | Connect resort music and persistent volume settings | [`0e3839b`](https://github.com/creditunionfruitfly/capycasino/commit/0e3839b2259303418318cf7cfc51497fd0014b21) |
| [#21](https://github.com/creditunionfruitfly/capycasino/pull/21) | `engine/m1-9-player-state` | Matches | Persist authoritative player run state | [`69dda33`](https://github.com/creditunionfruitfly/capycasino/commit/69dda336de7ba7827b635a946d1ef62432277d51) |
| [#22](https://github.com/creditunionfruitfly/capycasino/pull/22) | `engine/m1-10-welcome-hud` | Matches | Welcome guests and display live player status | [`07f269d`](https://github.com/creditunionfruitfly/capycasino/commit/07f269db3af172fa129280a8576085fb29cf68fc) |
| [#23](https://github.com/creditunionfruitfly/capycasino/pull/23) | `artist/m1-11-fix-flickering-surfaces` | Matches | Remove overlapping doorway and fixture faces | [`add8900`](https://github.com/creditunionfruitfly/capycasino/commit/add89001565803ef09836745b5d91dda6c801055) |

## Seats, Labor and cast

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#24](https://github.com/creditunionfruitfly/capycasino/pull/24) | `master/m1-14-seat-design` | Matches | Specify seating and first-person game presentation | [`fb044c0`](https://github.com/creditunionfruitfly/capycasino/commit/fb044c06d93c817e5a27bf588625f687c94aba02) |
| [#25](https://github.com/creditunionfruitfly/capycasino/pull/25) | `artist/m1-12-seat-assets` | Matches | Author resort seats and player sit animation | [`9473aa3`](https://github.com/creditunionfruitfly/capycasino/commit/9473aa3f0b4ed25df3606336aec73305ea520f49) |
| [#26](https://github.com/creditunionfruitfly/capycasino/pull/26) | `engine/m1-13-resort-seating` | Matches | Sit at resort stations and return to the aisle | [`e1eaec3`](https://github.com/creditunionfruitfly/capycasino/commit/e1eaec39c74aa63dc9de8b6e20628d446fa873f8) |
| [#27](https://github.com/creditunionfruitfly/capycasino/pull/27) | `engine/m1-15-table-bars` | Matches | Preview hands and wagers at table seats | [`c02c8f3`](https://github.com/creditunionfruitfly/capycasino/commit/c02c8f3cef7112539c6a6aa811018f555f0a2aa7) |
| [#28](https://github.com/creditunionfruitfly/capycasino/pull/28) | `engine/m1-16-pages-walkthrough` | Matches | Keep Pages walkthrough captures within the smoke deadline | [`22c8cf8`](https://github.com/creditunionfruitfly/capycasino/commit/22c8cf830b4e9ffeda3bcc2424703e6da9cb9e2d) |
| [#29](https://github.com/creditunionfruitfly/capycasino/pull/29) | `engine/m1-17-labor-board` | Matches | Open the Labor arcade board from the HUD | [`e14582a`](https://github.com/creditunionfruitfly/capycasino/commit/e14582a3b3873e6d10b07b61a72b98170483921b) |
| [#30](https://github.com/creditunionfruitfly/capycasino/pull/30) | `engine/m1-18-labor-cooldown` | Matches | Cap consecutive shifts at ten with an hour of rest | [`31f531e`](https://github.com/creditunionfruitfly/capycasino/commit/31f531ebb99e67709ec25d6ed3d2411a117a9b1c) |
| [#31](https://github.com/creditunionfruitfly/capycasino/pull/31) | `master/m1-19-cast-contract` | Matches | Define resort staffing and rehearsal repertoire | [`2268bf9`](https://github.com/creditunionfruitfly/capycasino/commit/2268bf9a3bc26493b3cb20ed4b81a8c240387d22) |
| [#32](https://github.com/creditunionfruitfly/capycasino/pull/32) | `engine/m1-22-resort-springs` | Matches | Add spring soaking and localized vapor | [`90319ca`](https://github.com/creditunionfruitfly/capycasino/commit/90319cab759d3f921daa0edc36765f0ca05811fe) |
| [#33](https://github.com/creditunionfruitfly/capycasino/pull/33) | `artist/m1-23-vip-environment` | Matches | Furnish the VIP salon and open three spring baths | [`5124606`](https://github.com/creditunionfruitfly/capycasino/commit/5124606f362799cf8ae6004cfadb16370b3ee29d) |
| [#34](https://github.com/creditunionfruitfly/capycasino/pull/34) | `artist/m1-20-cast-rigs` | Matches | Rig the resort cast and author the shared action library | [`204305f`](https://github.com/creditunionfruitfly/capycasino/commit/204305f1d2e851d43623e5b2185850ef38b7f7d5) |
| [#35](https://github.com/creditunionfruitfly/capycasino/pull/35) | `engine/m1-21-resort-staff` | Matches | Schedule and rehearse the resort cast | [`dd5e5f9`](https://github.com/creditunionfruitfly/capycasino/commit/dd5e5f961bc3722adc580fb42bdb8051c7e4bcae) |
| [#36](https://github.com/creditunionfruitfly/capycasino/pull/36) | `master/m1-24-activate-resort-cast` | Matches | Enable the staffed resort and hot springs | [`b180c7c`](https://github.com/creditunionfruitfly/capycasino/commit/b180c7c961dff1bf2fb9a378c792bc90269ce0fa) |

## Playable floor

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#37](https://github.com/creditunionfruitfly/capycasino/pull/37) | `engine/m2-station-wagers` | Matches | Commit station wagers and cent balances atomically | [`b4fdeac`](https://github.com/creditunionfruitfly/capycasino/commit/b4fdeacb1b67b4d0cbe4e19e13cd12505db6b569) |
| [#38](https://github.com/creditunionfruitfly/capycasino/pull/38) | `master/m2-1-station-programs` | Matches | Map the resort floor to versioned game programs | [`5a88c94`](https://github.com/creditunionfruitfly/capycasino/commit/5a88c94bb657c15dd6a392e38a5783eeea8c290d) |
| [#39](https://github.com/creditunionfruitfly/capycasino/pull/39) | `engine/m2-2-machine-games` | Matches | Resolve reel jackpots and draw poker | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#40](https://github.com/creditunionfruitfly/capycasino/pull/40) | `engine/m2-3-scheduled-tickets` | Matches | Commit scheduled keno and sportsbook tickets | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#41](https://github.com/creditunionfruitfly/capycasino/pull/41) | `artist/m2-playable-cabinet-art` | Matches | Illustrate cabinet titles and court faces | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#42](https://github.com/creditunionfruitfly/capycasino/pull/42) | `engine/m2-4-poker-room` | Matches | Deal poker cash sessions and tournament freezeouts | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#43](https://github.com/creditunionfruitfly/capycasino/pull/43) | `composer/m2-floor-foley` | Matches | Score game-piece contacts and net settlements | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#44](https://github.com/creditunionfruitfly/capycasino/pull/44) | `master/m2-6-floor-activation` | Matches | Publish calculated floor returns and program schedules | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#45](https://github.com/creditunionfruitfly/capycasino/pull/45) | `engine/m2-dealer-rules` | Matches | Deal and settle live dealer card games | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#46](https://github.com/creditunionfruitfly/capycasino/pull/46) | `engine/m2-piece-render` | Matches | Animate physical table pieces and cabinet reels | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#47](https://github.com/creditunionfruitfly/capycasino/pull/47) | `engine/m2-5-shared-floor` | Matches | Share live draws and play saved NPC wagers | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#48](https://github.com/creditunionfruitfly/capycasino/pull/48) | `engine/m2-floor-stations` | Matches | Connect ordinary resort seats to saved games | Via #49 · [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |
| [#49](https://github.com/creditunionfruitfly/capycasino/pull/49) | `master/m2-floor-release` | Matches | Open the resort for saved play across all 26 game families | [`cb2f8b1`](https://github.com/creditunionfruitfly/capycasino/commit/cb2f8b1ca6be9aeaba5a0575fb87d03ba8daeda3) |

## Floor controls, cabinets and voices

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#50](https://github.com/creditunionfruitfly/capycasino/pull/50) | `engine/m2-hud-actions` | Matches | Place Labor and Directory side by side | [`62f5d5a`](https://github.com/creditunionfruitfly/capycasino/commit/62f5d5a428f18942b10c09a558098b09de218e30) |
| [#51](https://github.com/creditunionfruitfly/capycasino/pull/51) | `engine/m2-resume-directory-wagers` | Matches | Return guests to the station holding their wager | [`4ed991a`](https://github.com/creditunionfruitfly/capycasino/commit/4ed991a8da0a1e3420619a4e737044a9ef54a9df) |
| [#52](https://github.com/creditunionfruitfly/capycasino/pull/52) | `engine/m2-ux-wagers` | — | Settle physical table positions against one draw | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#53](https://github.com/creditunionfruitfly/capycasino/pull/53) | `artist/m2-ux-panels` | — | Pack fourteen branded cabinet idle screens | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#54](https://github.com/creditunionfruitfly/capycasino/pull/54) | `engine/m2-ux-cabinet-view` | — | Batch and hand off idle cabinet displays | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#55](https://github.com/creditunionfruitfly/capycasino/pull/55) | `composer/m2-ux-speech` | — | Synthesize eight voices and interaction foley | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#56](https://github.com/creditunionfruitfly/capycasino/pull/56) | `artist/m2-ux-cloud` | Matches | Provide an original illustrated dialogue cloud | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#57](https://github.com/creditunionfruitfly/capycasino/pull/57) | `master/m2-ux-contract` | Matches | Align table, cabinet and dialogue specifications | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#58](https://github.com/creditunionfruitfly/capycasino/pull/58) | `engine/m2-ux-chip-tools` | Matches | Model chip drafts and miniature hands | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#59](https://github.com/creditunionfruitfly/capycasino/pull/59) | `engine/m2-ux-floor` | Behind by 2 | Wire table controls, cabinet views and conversations | Closed · in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#60](https://github.com/creditunionfruitfly/capycasino/pull/60) | `master/m2-ux-sprint` | Matches | Simplify table play, brand idle cabinets and voice the cast | [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| [#61](https://github.com/creditunionfruitfly/capycasino/pull/61) | `engine/m2-stake-backspace` | Matches | Keep Backspace in the focused stake field | [`34eec58`](https://github.com/creditunionfruitfly/capycasino/commit/34eec586b73568e6a5eac5bb53e93ee26b9c85ff) |

## Remaining dependency work

| PR | Source branch | Local | Work | On main |
| --- | --- | --- | --- | --- |
| [#62](https://github.com/creditunionfruitfly/capycasino/pull/62) | `dependabot/github_actions/actions-bebd1e6136` | — | Bump the actions group across 1 directory with 2 updates | Open · CI passed |

## Branches without a source PR

| Branch | Local | Evidence |
| --- | --- | --- |
| `artist/m2-ux-cabinets` | Local only | All patches in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| `composer/m2-ux-voices` | Local only | All patches in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| `engine/m1-21-qa-base` | Matches | QA for #35 · [`dd5e5f9`](https://github.com/creditunionfruitfly/capycasino/commit/dd5e5f961bc3722adc580fb42bdb8051c7e4bcae) |
| `engine/m1-22-qa-base` | Matches | QA for #35 · [`dd5e5f9`](https://github.com/creditunionfruitfly/capycasino/commit/dd5e5f961bc3722adc580fb42bdb8051c7e4bcae) |
| `engine/m2-ux-ledger` | Local only | All patches in #60 · [`c894421`](https://github.com/creditunionfruitfly/capycasino/commit/c8944213658aa22c77973c5cff24a793beb86be9) |
| `main` | Matches | Live at the cutoff · [`34eec58`](https://github.com/creditunionfruitfly/capycasino/commit/34eec586b73568e6a5eac5bb53e93ee26b9c85ff) |
