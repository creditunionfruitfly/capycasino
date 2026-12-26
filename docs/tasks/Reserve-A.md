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
