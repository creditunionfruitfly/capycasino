# Week A reserve — Grand Promenade

Role: Master. Coordinate Artist and Engine deliveries, review the integrated
floor, and audit the transition to Week B. Use the existing Week A reserve
(20% pool, metered usage unavailable) and GPT-6. Keep the tier budgets.

## Plan

1. Compare the live revision, merged PRs, local and remote branches, release
   tags and open work with the README milestones. Check actual implementation
   and tests for ambiguous items. Record the handoff in `docs/week-b.md`.
2. Artist — keep the capy, lily and yuzu marks in a finer woven carpet repeat
   for all tiers. Add a separately batched, higher-poly desktop detail pack
   across the lobby, pit and slot aisles. Preserve geometry clearance, picks
   and navigation. Use `tools/art/`, `art/`, `public/assets/art/resort/`.
3. Engine — improve finding a game in the Directory, with a searchable list
   and an accurate resort map. Preserve ongoing tickets, approach and return
   paths, keyboard support and touch access. Use `index.html`, the directory,
   seating, navigation and station modules in `src/floor/` and related tests.
4. Engine — integrate desktop detailing and one saved, reversible Ultra
   checkbox for warm path-traced lighting. Preserve gameplay during refinement,
   graceful fallback, reduced motion and all save channels. Use `index.html`,
   `src/main.ts`, `src/{floor,core,render,save}/`, `tools/engine/`, `tests/` and
   `docs/decisions/`. Artist and Engine review shared shaders.
5. Master — review the role branches using the PR template and verify
   the integrated result on Desktop, Phone and Low. Record findings and
   budget use. Require independent review of Master work.

Read README's platforms, technical decisions, architecture, floor, camera,
rendering, UI, assets, budgets, playtest and milestone sections, and the
feature sections needed to check completion. Review the matching task
files, flags, manifests, tests, package and build configuration and CI.

## Review pass

In `src/floor/`, `index.html` and the matching Playwright tests, keep the
lobby signs legible on desktop. Add a paused, reversible postcard view with
a local PNG export. Preserve the same camera and clock on return. Avoid
additional render targets on Phone. Record the branch disposition for each
PR in `docs/week-b-branches.md` and link the handoff from the task index.

## Acceptance

Run `npm run assets`, `npm run check`, `npm run build`, `npm run test:e2e`
and `DEFAULT_ENTRY=1 node tools/engine/resort-performance.mjs` on preview.
Inspect matched before/after views including carpet, overhead detail, play
and menus. Check path integration, switching, reload, missing capabilities
and phone cost. Verify Pages and live smoke for a merged release.

## Release evidence

[Standard lobby](../../art/review/reserve/lobby-standard.jpg) ·
[Ultra lobby](../../art/review/reserve/lobby-ultra.jpg) ·
[Ultra pit](../../art/review/reserve/pit-ultra.jpg) ·
[Low pit](../../art/review/reserve/pit-low.jpg) ·
[Blackjack](../../art/review/reserve/blackjack-ultra.jpg) ·
[Directory](../../art/review/reserve/directory.jpg) ·
[Menu](../../art/review/reserve/settings.jpg)

The carpet repeat fell from 2.70 m to 1.35 m on each axis. The capy,
yuzu and lily motifs now repeat four times as often per square metre.
The desktop detail pack adds 150,056 triangles in 33 batches and weighs
1,779,676 bytes. The lobby view draws 343,276 floor triangles, up from
195,812. Phone retains 195,812 in that view. The additional architecture
leaves collision and seat locations unchanged. Rebuilding the art produced
no Git differences. The audio inventory also passed.

Use **Menu → Ultra · Path tracing** on a compatible desktop. It starts
off. The [rendering decision](../decisions/0003-resort-ultra.md) explains
how the camera, a static light grid, two diffuse bounces, glossy paths
and reflections of moving guests fit together. **P** opens Postcard
while roaming. Hide the guest, reframe and use **Save PNG** for a local
copy without the HUD. **Directory** previews a walk, prioritizing a
guest's saved wager or ticket.

### Preview measurements

Chromium on Apple M5 with ANGLE Metal, seed `reserve`. Walk from the
entrance to the pit and slots. Turn 360° at each stop. The table reports
the highest mean and 95th percentile frame interval across those turns,
peak calls and triangles, transfer at the entrance and largest renderer
process RSS at the three sample points. RSS includes shared mappings and
does not measure the entire tab or all GPU memory.

| Mode | Mean / p95 ms | Draws | Triangles | Entrance MB | RSS MB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop before reserve | 16.67 / 16.7 | 81 | 226,835 | 14.19 | 431.88 |
| Desktop Standard | 16.67 / 16.8 | 114 | 377,639 | 16.04 | 414.47 |
| Desktop Ultra | 16.67 / 16.8 | 118 | 377,643 | 16.04 | 486.21 |
| Phone | 16.67 / 16.8 | 83 | 227,253 | 13.43 | 439.14 |
| Low | 16.67 / 16.8 | 79 | 221,545 | 13.28 | 423.76 |

Desktop used 1280 × 720 at DPR 1. Ultra traced 100,436 paths per frame
with 63 fixtures at each stop. Phone and Low used 844 × 390 landscape
touch emulation at DPR 2. Neither fetched the desktop detail pack or
tracing pipeline. Physical phone
performance, temperature and memory remain M7 checks.

Serve the build with `npm run preview -- --host 127.0.0.1 --port 4188 --strictPort`.
Run the following in a second terminal to reproduce the two passes.

```sh
LIVE_URL='http://127.0.0.1:4188/capycasino/?seed=reserve' DEFAULT_ENTRY=1 EVIDENCE_DIR=/tmp/capy-standard node tools/engine/resort-performance.mjs
LIVE_URL='http://127.0.0.1:4188/capycasino/?seed=reserve' DEFAULT_ENTRY=1 TIERS=desktop ULTRA=1 EVIDENCE_DIR=/tmp/capy-ultra node tools/engine/resort-performance.mjs
```

### Additional checks

- The combined preview passed 172 unit and math checks, 479 provenance
  checks and 71 browser checks with 19 platform exclusions. The software
  renderer tests covered resize, disposal, rapid toggles and the named
  guest after reload. A 9.4-second resize delay confirmed that the test
  waits for the new buffer and three traced frames while play stays paused.
- A separate walkthrough selected each of the 60 programs in catalog order
  via Directory, waited for the matching seat title and opened Rules & Odds.
  With seed `promenade`, all 180 visits passed across Desktop Ultra, Phone
  and Low. The cards agreed across tiers on profile, limits, rule version,
  return basis and posted returns, including the live source tables. The
  walkthrough checked access and presentation. The [inventory test](../../tests/unit/floor-inventory.test.ts)
  separately covers the wager, save and receipt for every program.
- At 667 × 375, a touch swipe exposed Place 12 at Crapless Craps. A guest
  could add and remove a chip. Rotating during Postcard restored the guest
  and paused play until the phone returned to landscape.
- A separate 3840 × 2160 canvas exported a PNG at that size with the HUD
  and player hidden. The frame stayed paused through the download. Ultra
  limits the internal HDR image to about 2.3 megapixels at large sizes.
- Blocking local storage left the setting readable through IndexedDB after
  reload, including after switching it off. A simulated 256-cell texture
  limit disabled the checkbox and avoided all tracing requests.
- Switching back to Standard released nine renderer textures. The automated
  browser checks also exercise a blocked worker and loss of the WebGL context.
- All 43 math checks passed with `MATH_ROUNDS=20000000`. Independent
  draw-poker enumeration matched the three declared optimal
  returns for Jacks or Better, Deuces Wild and Bonus Poker.

### Deployment

The [previous live check](https://github.com/creditunionfruitfly/capycasino/actions/runs/48927441337/attempts/1)
hit the 25-minute limit. The live job now has the same 45-minute limit
as the preview job. Both browser projects, the deployed revision check
and the screenshot and trace uploads remain in place.

See the [branch register](../week-b-branches.md) for the role PRs and the
[Week B handoff](../week-b.md) for remaining work.
