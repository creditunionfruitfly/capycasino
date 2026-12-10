# 0002. Reserve draw calls and triangles for the modeled resort

The M1 floor models its rooms, machines, wheel, gaming furniture and fixtures in world-space meters. Group static geometry by finish and instance repeated banks. A close-up capybara uses the existing low-poly rig budget of approximately 2,500 triangles. Give each part of the frame an explicit allowance so additional scenery leaves room for the cast.

| Per visible frame | Desktop draws | Phone / Low draws | Desktop submitted triangles | Phone / Low submitted triangles |
| --- | ---: | ---: | ---: | ---: |
| Static environment and fixtures | 160 | 80 | 440,000 | 200,000 |
| Characters, contact shadows and effects | 90 | 40 | 160,000 | 50,000 |
| Overall ceiling | 250 | 120 | 600,000 | 250,000 |

Count each submitted pass, including back/front glass and each visible instance. The integrated M1 entrance peaks at 65 scenery draws and 199,210 scenery triangles. The guest takes one skinned draw and 2,344 triangles. Its contact decal takes one draw and two triangles. On Phone the environment has 15 draws and 790 submitted triangles available. Cull or simplify distant furnishings before adding detail to crowded sightlines.

## Measurement

Walk from the entrance through the main pit into the video slot hall using the ordinary movement inputs, then turn through 360° at each stop. Run `node tools/engine/resort-performance.mjs` against a production preview at port 4188, or supply `LIVE_URL`. Set `DEFAULT_ENTRY=1` to measure the normal entry after activation. The harness writes screenshots, the walked route and per-station measurements in `EVIDENCE_DIR`.

| Tier | Peak draws / triangles | Mean frame interval | p95 frame interval | Largest renderer RSS | First load* |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | 67 / 201,556 | 16.67 ms | 16.8 ms | 253.5 MB | 10.03 MB |
| Phone | 67 / 201,556 | 16.67 ms | 16.8 ms | 272.5 MB | 9.56 MB |
| Low | 67 / 201,556 | 16.67 ms | 16.8 ms | 270.5 MB | 9.56 MB |

Measured with Chromium on Apple M5 hardware through ANGLE Metal. Desktop used 1280 × 720 at DPR 1. Phone and Low used 844 × 390 touch emulation at DPR 2. RSS measures the largest renderer process, including shared mappings. Device testing remains necessary to characterize mobile GPUs. *First load sums browser network resource transfers from a fresh context on local preview.
