# 0003. Keep the first camera hit and trace indirect light on desktop

## Decision

Leave Standard on by default. On a desktop with WebGL 2, float color
attachments, a large enough 3D texture and workers, a single setting turns
on Ultra. Save the preference separately from the run, per channel. The
desktop decoration pack also works in Standard. Phone and Low use the
smaller surface atlas and omit the pack, worker, tracing shaders and HDR
targets. The [existing ceilings](0002-full-poly-floor.md) still apply.

## What Ultra computes

The camera rasterizes the original triangles, live characters and game
pieces. A worker samples the static resort into a 20 cm world grid including
off-camera slot islands. The M1-26 north gallery increases the grid from 510 × 50 × 270 to
510 × 50 × 310 RGBA8 cells. It occupies 31.62 MB on a supported desktop,
an increase of 4.08 MB. Phone and Low still allocate no volume.
Secondary paths use this grid for occlusion, emissive hits and two diffuse
bounces. At each surface a weighted choice among up to four local fixtures
and a random point on the chosen lamp give a soft shadow sample. Marble
gets glossy paths and a screen-space reflection of moving guests.

This hybrid keeps sharp cards and lettering. Indirect lighting is approximate.
Moving guests are visible to the camera and screen-space reflections but
absent from the static grid. Thin details can disappear from a secondary
path, and a reflection of a moving guest fades at the viewport edge.
The 30 Hz clock and outcomes have no dependency on rendering samples.

## Cost and verification

Limit the HDR frame to 2.304 megapixels. Reproject history with a depth
test, filter noise at tracing resolution and upsample at the original depth
edges. Under sustained load, lower the path budget from about 100,000 to
48,000 and then 16,000, reducing image resolution at the last step. A resize
or a new activation retries full quality. On failure use Standard. Switching
off cancels work and disposes the targets, materials and volume.

Run `npm run test:e2e -- tests/e2e/light-paths.spec.ts tests/e2e/ultra.spec.ts`
to check a hidden emitter, a blocker, temporal history, the saved switch,
resource release and fallback. Use `TIERS=desktop ULTRA=1 DEFAULT_ENTRY=1
node tools/engine/resort-performance.mjs` to repeat the three-room walk.
