<!-- Generated from AGENTS.md by .github/scripts/gen-pr-template.mjs. Edit AGENTS.md, then rerun the script. -->

## Role

<!-- One of: master, engine, artist, composer -->

## Task

<!-- docs/tasks/M<n>-<k>.md -->

## What changed

## Budget impact

<!-- Phone tier: frame time (ms) and download or memory (MB). "None" if nothing at runtime changed. -->

## Math

<!-- Give the house edge before and after a rules change. -->

## Flags

<!-- Flags added to or removed from data/flags.json, or "none". -->

## Evidence

<!-- Screenshots and test output. CI keeps the smoke-test screenshots as a run artifact. -->

## Sign-off

The role that owns each touched path ticks its box. Agents share one GitHub account, so GitHub reviews can't do this.

- [ ] **master**: `/*`, `.github/**`, `data/**`, `docs/*.md`, `docs/tasks/**`, `tools/provenance/**`
- [ ] **engine**: `index.html`, `src/**`, `tests/**`, `tools/engine/**`, `tools/math/**`, `docs/decisions/**`
- [ ] **artist**: `art/**`, `public/assets/art/**`, `tools/art/**`
- [ ] **composer**: `audio/**`, `public/assets/audio/**`, `tools/audio/**`
- [ ] **master + engine** (shared): `data/games.json`
- [ ] **engine + artist** (shared): `src/render/shaders/**`
- [ ] **engine + composer** (shared): `src/audio/**`
- [ ] **composer + engine** (shared): `audio/cues.json`

## Definition of done

- [ ] The acceptance command passes and CI is green
- [ ] Owners of every touched path signed off
- [ ] Phone tier budgets hold, with numbers in the pull request
- [ ] A changed game's edge matches `data/games.json`, and its Rules & Odds card is regenerated
- [ ] Works under `/capycasino/` in `npm run preview`; unfinished work is flagged
- [ ] Data, docs or an ADR updated where behavior or a decision changed
- [ ] New assets have provenance; no secrets, no borrowed IP, nothing that gives CB$ cash value
