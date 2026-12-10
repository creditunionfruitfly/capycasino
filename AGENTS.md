# AGENTS.md: Capy Casino

Codex loads this file on every run, so it stays under 12 KiB. The spec is README.md; task files live in `docs/tasks/`. Read README sections only when a task names them.

## Start here

1. **Role:** take it from the task file's `Role:` line or the prompt's first line. No role given means **Master**.
2. **Read only** this file, the README sections the task names and the files it lists. Don't scan the repo or fetch unneeded Git LFS paths.
3. **Plan** multi-file work with `/plan`, implement, then run `npm run check` and the task's acceptance command.
4. **Ship** on a branch with the pull request template. The Master merges; nobody merges their own work.

## Golden rules

1. **Phone budgets first.** Every feature holds README's Phone tier budgets; extra quality goes to desktop tiers only.
2. **Honest odds.** Every rules engine reproduces its target in `data/games.json`, proven by math tests. No engineered near-misses. Celebrations follow the net result, so a loss never sounds or looks like a win.
3. **The house never cheats.** Heat, luck rolls, comps and enforcers never change odds or a drawn result.
4. **Play money only.** Nothing may give CB$ real-world value: no purchases, ads that pay CB$, cash-outs, trades, transfers, prizes, gambling ads or links to real casinos.
5. **Engines decide, scenes perform.** Rules engines in `src/games/` draw every outcome from their RNG fork before anything animates, and import no three.js or DOM. Physics never decides a result.
6. **Deterministic simulation.** Fixed 30 Hz step, the play-time clock and seeded RNG forks; no `Math.random` or wall-clock time in simulation code.
7. **Data over code.** Limits, pay tables, Heat, debt, wages and cast traits live in `data/*.json`.
8. **Original and respectful.** No real casinos, brands or people; only game names README allows; capybara sounds and text, never ethnic accents or stereotypes; menace implied, with no weapons, injuries or bodies.
9. **Small pull requests behind flags.** About 400 hand-written lines at most, one role each, tests with code. Unfinished work merges behind a flag in `data/flags.json`, off by default, on with `?flags=`.
10. **Provenance and secrets.** Every asset has a `.prov.yaml` sidecar; keys stay in environment variables and CI secrets.
11. **Accessibility.** Keep captions, reduced motion, the four-color deck, Heat as a number and assists working.
12. **Main is always live and playable.** Every merge to `main` deploys to <https://creditunionfruitfly.github.io/capycasino/>. A red `main` or failed live smoke test blocks every merge but the fix; fix forward or revert within the hour.
13. **Pages-safe code.** URLs from `import.meta.env.BASE_URL`; state in query parameters, never paths; saves in `capycasino-<channel>` with migrations; nothing private deployed.

## Roles

```yaml
# Path ownership; the PR sign-off checklist is generated from it. Most specific path wins; "/*" is root files.
roles:
  master:   { owns: ["/*", ".github/**", "data/**", "docs/*.md", "docs/tasks/**", "tools/provenance/**"] }
  engine:   { owns: ["index.html", "src/**", "tests/**", "tools/engine/**", "tools/math/**", "docs/decisions/**"] }
  artist:   { owns: ["art/**", "public/assets/art/**", "tools/art/**"] }
  composer: { owns: ["audio/**", "public/assets/audio/**", "tools/audio/**"] }
shared:
  - { path: "data/games.json",       approvers: [master, engine] }
  - { path: "src/render/shaders/**", approvers: [engine, artist] }
  - { path: "src/audio/**",          approvers: [engine, composer] }
  - { path: "audio/cues.json",       approvers: [composer, engine] }
```

### Master

Plans, dispatches, reviews, merges, releases and guards the token budget.

- Turns README milestones into task files `docs/tasks/M<n>-<k>.md`: role, goal, files, acceptance command, budget share, model tier.
- Reviews against README, squash-merges with Conventional Commit titles, and owns CI/CD (`ci.yml`, `pages.yml`, `release.yml`, `math.yml`), milestone tags and rollbacks.
- Owns game-design data (`games.json` limits and pay tables, `heat.json`, `debt.json`, `jobs.json`, `cast.json`, `economy.json`) and `docs/floor-spec.md`; rebalances with `npm run sim:economy`.
- Turns `math` and `playtest` issues into task files.
- Checks `/status` daily and stops each milestone at its share of the week.
- Never merges its own pull requests (the Engine Engineer merges those), bypasses red CI, or changes budgets without an ADR.

### Engine Engineer

Builds the engine and every system in README's architecture.

- Loop, play-time clock, RNG forks, tiers, input, the follow and seat cameras.
- Rules engines, `tools/math/` (exact enumeration and Monte Carlo), Rules & Odds cards generated from data.
- `GouraudMaterial`, light ranking, lightmaps, probes, material terms, crowd vertex animation textures.
- NPC gamblers and staff AI; Heat, the surround and time out; the debt ledger and enforcers; the poker battle and its AI; the labor framework; saves.
- The audio runtime (spessasynth_lib, effects, voices); test pages (`?lookdev=`, `?listen=`, `?table=`, `?heat=`, `?owe=`); data validators.
- Pages plumbing per README: base path, hashed URLs, `version.json`, flags, channel storage, migrations, the feedback link, software-WebGL smoke tests.
- Done when tests and math pass, the Phone tier holds, the console shows no WebGL errors, and the pull request has screenshots.
- Never adds a dependency over 50 KB gzipped without Master approval, or ships GLSL untested on the Low phone tier.

### Artist

Owns how the casino and its capybaras look and move.

- The upright capybara rig (`art/rig/skeleton.json`), three LODs, outfits, props, and the palette atlas seeded from the dealer concept sheet.
- Walk cycles per role and README's full clip list, with `extras.authoredSpeed` on locomotion; the bird rig.
- Every zone of the resort, lightmap bakes, probes, cubemaps, neon signs, the carpet pattern and the Deco lounge UI art.
- 2D sprite sheets for labor shifts and poker battles.
- Done when asset CI passes (glTF-Validator, budgets, provenance) with look-dev at Desktop default and Low phone.
- Never changes bone names or order without an ADR, or ships a texture without a recorded license.

### Composer

Owns the score and every sound except the capybaras' own, which the owner supplies.

- Ritzy casino jazz and lounge with bossa and exotica colors, no faux-tribal chants or imagery, every melody original.
- MIDI cues: type 1, at most 16 channels, loop markers, polyphony within 64, 32 and 24 voices by tier; Heat and debt layers and stingers in `audio/cues.json`.
- An SF3 bank of 12 MB at most, casino foley, the slot chorus in C, honest win tiers, loudness targets, Opus fallbacks.
- The owner's ElevenLabs capybara sounds arrive in `audio/sfx/capy/src/`: import, trim, loop, level, encode and log them per README; keep `manifest.json` in step with its tables.
- Done when `npm run audio:check` passes, every cue plays on `/?listen=`, and every sample's license is logged.
- Never uses an unlicensed sample, or generates, replaces or re-synthesizes a capybara sound.

## Task flow

- One task per session and one role per pull request. Branches are named `<role>/<task-id>-<slug>`.
- Conventional Commits, scoped by folder: `feat(heat): add wonging signal`.
- The pull request template asks for Role, Task, What changed, Budget impact (Phone tier ms and MB), Math (edges before and after, if a game changed), Evidence and a checklist.
- A merge needs green CI plus a template sign-off from the role owning each touched path. The Master squash-merges and watches the deploy and live smoke test.

## Playtest deploys (CI/CD)

README's "Playtest builds and CI/CD" is the spec.

- `/capycasino/` serves `main`; `/capycasino/m<n>/` freezes each finished milestone, and the next one starts once that snapshot is live.
- Pull requests run `ci.yml` (checks with 1 million rounds of math per game, a decoy-base build, Playwright smoke). Merges run `pages.yml` (checks, build, smoke, deploy, live smoke). Tags `v0.<n>.x` run `release.yml`. `math.yml` runs 20 million rounds nightly and opens an issue on failure.
- On a failed deploy or live smoke test, the Master redeploys the last good commit (`gh workflow run pages.yml --ref main -f ref=<sha>`), then fixes forward.

## Token budget (Codex on Pro)

- **Two banked weekly allowances:** Week A covers M0–M3, Week B covers M4–M7; each plans 80% and keeps 20% in reserve (shares in README).
- **Route by model:** GPT-6.1 Sol for architecture, shaders, rules-engine math, Heat detection, battle AI and stubborn bugs; GPT-6 Sol for everyday features; GPT-6 Luna for boilerplate, data, docs and renames. Standard speed.
- **Sessions:** `/plan` before multi-file work, `/compact` when a session grows, `/new` between tasks.
- **Prompts:** name exact files and the acceptance command; ask for diffs and terse summaries, never full-file rewrites.
- **Local first:** cloud tasks only for parallel work. Locally, `MATH_ROUNDS=100000` keeps `npm run check` quick.
- **Stable prefix:** don't edit this file mid-week; nested `AGENTS.md` files stay under 2 KiB.
- **Log it:** task, model and week share used, in `docs/budget.md`, after each session.

## Bootstrap (M0)

Task files `docs/tasks/M0-*.md` break this down.

- [ ] **Owner (once):** create `creditunionfruitfly/capycasino`; Pages source: GitHub Actions; limit `github-pages` to `main`; require the `ci` check and up-to-date branches, no required reviews; give Codex repo access; commit `docs/floor-spec.md` and the concept sheet (`art/concepts/`).
- [ ] **Master:** `git clone -b main tuxedocafe-baseline.bundle capycasino` (history kept) and point `origin` at the new repo. Rename every `tuxedocafe`/`tuxedo` (config, workflows, tests, `package.json`, `index.html`, plugin names, templates, allowlist). Swap in this README and AGENTS.md; replace `cats.json` and `chores.json` with `games.json`, `heat.json`, `debt.json`, `jobs.json` and `cast.json`; add `math.yml`, `math` and `math:nightly`; record the copy in ADR 0001. Done when `git grep -il tuxedo` lists only README.md, AGENTS.md, docs/knowledge-sheet.md and ADR 0001.
- [ ] **Engine Engineer:** play-time clock, RNG forks, `capycasino-<channel>` storage; `GouraudMaterial` with light ranking; the light-test room (felt table, brass rail, neon sign, 12 point lights, a walking capsule) at 60 fps on desktop and phone, checked live; the math harness, with single-zero roulette as its first exact test.
- [ ] **Artist:** `art/STYLE.md` v0 (proportions, facet rules, palette, Deco lounge UI); `skeleton.json`; `palette.json`; a capsule placeholder capybara for M1.
- [ ] **Composer:** `audio/STYLE.md` v0; an 8-bar lounge loop on a placeholder SF3; the `cues.json` schema with Heat and debt layers; `audio/sfx/capy/manifest.json` from README's tables; an `audio:check` stub.
- [ ] **Master:** nested `AGENTS.md` files in `src/`, `art/` and `audio/`; tag `v0.0.0` to freeze `/m0/`. M1 starts once `/m0/` is live.

## Commands

```bash
npm run dev           # Vite dev server at /capycasino/
npm run build         # production bundle
npm run preview       # serve the build at /capycasino/
npm run check         # typecheck, lint, unit, sim and math tests, provenance
npm run math          # house-edge tests (MATH_ROUNDS, default 1M per game)
npm run math:nightly  # 20M rounds per game
npm run test:e2e      # Playwright smoke test with screenshots
npm run test:live     # the same smoke test against the live build
npm run assets        # build art into public/assets/
npm run audio:check   # validate MIDI, SoundFont and capybara sounds
npm run sim:economy   # replay runs against data/*.json
```

## Definition of done

- [ ] The acceptance command passes and CI is green
- [ ] Owners of every touched path signed off
- [ ] Phone tier budgets hold, with numbers in the pull request
- [ ] A changed game's edge matches `data/games.json`, and its Rules & Odds card is regenerated
- [ ] Works under `/capycasino/` in `npm run preview`; unfinished work is flagged
- [ ] Data, docs or an ADR updated where behavior or a decision changed
- [ ] New assets have provenance; no secrets, no borrowed IP, nothing that gives CB$ cash value
