# Week B handoff

**Start with [cage cash-out](tasks/M1-25.md) and [a paid Griddle Stack shift](tasks/M4-1.md).**
The floor already offers all 26 game families. M5 and M6 can focus on
verifying them, closing specific gaps and delivering comps. M0 is the
only frozen milestone. The unfinished M1–M3 work still needs acceptance.

[Release evidence](tasks/Reserve-A.md#release-evidence) · [Branch and PR register](week-b-branches.md) · [Milestone criteria](../README.md#milestones-and-codex-budget)

## Week A reserve

The Grand Promenade release adds a finer carpet on every tier, desktop
Deco detail, an opt-in hybrid path tracer, a searchable Directory with
walking routes and a paused Postcard camera. Start from the released
`main` tree. The role branches share changes with that tree through
squash merges. Keep the standard path playable with Ultra off.

## What shipped

The pre-reserve snapshot on 26 December 2026 was [34eec58](https://github.com/creditunionfruitfly/capycasino/commit/34eec586b73568e6a5eac5bb53e93ee26b9c85ff).
Local main, origin and the [live build](https://creditunionfruitfly.github.io/capycasino/version.json)
agreed. Pages passed, as did the last three nightly jobs on that revision.
[M0](https://creditunionfruitfly.github.io/capycasino/m0/version.json) was
the only frozen release, at `e09295d`. There were no open issues. These
counts exclude this reserve pass and any later changes.

| Work | Delivered on main | Remaining acceptance |
| --- | --- | --- |
| M0 · #5–10 | Engine, RNG, math, assets, audio, light test and [snapshot](https://github.com/creditunionfruitfly/capycasino/releases/tag/v0.0.0) | Keep the frozen channel isolated. |
| M1 · #11–28, #31–36 | Mapped resort, walking, seats, cast, springs, score, name, run seeds, saves and HUD. Later PRs added live blackjack and single-zero roulette. | Complete cage cash-out, run summary and local high score. Check daily seeds across fresh and saved runs. The cosmetic chooser is also outstanding. No M1 tag. |
| M2 · #37–51, #60–61 | Atomic wagers, slots, video poker, progressive and persistence meters, NPC wagers, receipts, four-color cards, chip drafts, idle cabinet art, conversation and speech | Connect blackjack and slot signals to Heat, responses, surround, escort, time-out and release. Prove no drawn outcome changes. No M2 tag. |
| M3 · #31–36 and #60 | Booths, cast, conversations, strike counter, loss calculation and poker hand scoring | Build the spot and repayment ledger, active-play vig and juice timers, scheduled encounters, Nerve battles with tells, AI and items, and the three-loss ending. No M3 tag. |
| M4 · #29–30 | [Eight illustrated previews](../src/floor/labor-board.ts), briefs, attempt counter and cooldown | Make all eight playable. Each needs a 120-second, 12-round shift, score, assists, one wage and a safe return to the prior floor or seat. Abandoning earns nothing. Verify the 10-shift limit and 60-minute break across saves. |
| M5 · #37–49, #60–61 | Roulette variants, both craps games, baccarat, blackjack variants, carnival games, shared draws, physical pieces, chips, rules cards and math tests | Reconcile each profile, optional bet, decision and pay table with data and independent math. Check understandable loss rates, risk basis and machine hit frequency in the cards. |
| M6 · #39–49, #51, #60 | Money Wheel, Sic Bo, timed keno, race and sports tickets, cash poker, mixed games and tournaments | Verify linked receipts, rake, promotions and tournament timing across reloads. Add the comp ledger, drinks, buffet and spa benefits, and Heat cutoff. |
| M7 | Tier routing, reduced motion, four-color deck, captions, volumes, smoke and performance tools | Test physical phones, accessibility and orientation, session reminders, final mix, ratings and release candidate. Schedule seasonal Yuzu Night separately. |

## Evidence behind the gaps

- The [floor programs](../data/floor-programs.json) resolve 60 profiles across
  320 layout stations plus [two standing rails](../src/floor/standing-stations.ts).
  All 26 game IDs are enabled. The [NPC schedule](../data/floor-sessions.json)
  assigns 11 seats. A model, cue or config entry alone does not establish a
  playable system. The [build stamp](../tools/engine/vite-build-info.ts) lists
  every flag ID, including disabled ones. Check [activation](../data/flags.json)
  and [adapter selection](../src/games/floor-catalog.ts) together.
- [PlayerRun](../src/core/player-run.ts) cools Heat and implements
  `applyHeatSignal`, `finishBattle` and `startLaborShift`. The running game
  has no callers for those three methods. Dialogue with an enforcer and
  poker-room cash-out are each separate from the missing run systems.
- All 60 IDs have a [return record](../data/floor-returns.json). Fifty have
  numeric returns and ten use player-versus-player accounting. For example,
  the published estimate for pitch blackjack is 100.0343% of the original
  bet. Its 95% interval spans 99.9841% to 100.0844%. Reproduce the policy,
  side bet and uncertainty before drawing conclusions about an advantage.
  Keep the return on the original wager separate from the return on all chips
  committed during the hand.
- The [Rules & Odds cards](../src/floor/station-play.ts) present the program
  rules and calculated returns. None of the 11 reel titles or three draw-poker
  programs displayed hit frequency during the reserve walkthrough. Give M5
  one focused task for this and the [plain-language loss illustration](../README.md#floor-and-games-spec).
  Define a hit per paid play, state the hold policy for draw poker, and
  distinguish any payout from a net gain. A return percentage alone cannot
  establish hit frequency. The [current reel tests](../tests/math/machines.test.ts)
  price each line and meter. Add a whole-spin check across overlapping lines.
- **The nightly economy check has no simulation.** Running
  `npm run sim:economy -- --runs 5000` prints a
  [data summary](../tools/engine/sim-economy.ts). Implement seeded runs, read
  the requested count and fail on defined economy regressions before treating
  green nightlies as balance evidence.

## Branch and pull request reconciliation

At the pre-reserve cutoff the [branch register](week-b-branches.md) covered
**64 remote branches** including main, **59 local branches** and **62 PRs**.
GitHub recorded 49 merged, 9 closed without merge and 4 open. No unique
unshipped feature patch was found. The [reserve addendum](week-b-branches.md#grand-promenade)
tracks the later PRs and the local lighting work. Leave the branches
intact until their owners are done with the worktrees.

| References at the cutoff | Disposition |
| --- | --- |
| #5–38, #49–51, #60–61 | 39 merged directly to main. Verify the merge commit in the main history, since a squash can discard the original branch ancestry. |
| #39–48 | 10 merged to `master/m2-floor-release`. Its final tree at `932c500` exactly matches [#49](https://github.com/creditunionfruitfly/capycasino/pull/49) at `cb2f8b1`. Count the floor delivery once. |
| #52–59 | Eight closed PRs formed one stack. Their heads are ancestors of `00d8444` or equal to it. The tree of `master/m2-ux-sprint` matches [#60](https://github.com/creditunionfruitfly/capycasino/pull/60) at `c894421`. Do not reopen the stack. |
| `engine/m1-21-qa-base`, `engine/m1-22-qa-base` | Two staging refs without PRs. The first is an ancestor of the second. The second has the same tree as [#35](https://github.com/creditunionfruitfly/capycasino/pull/35) at `dd5e5f9`. |
| Local-only `artist/m2-ux-cabinets`, `composer/m2-ux-voices`, `engine/m2-ux-ledger` | All four commits have patch equivalents in #60, confirmed with `git cherry`. Local `artist/m0-5-style-rig-palette`, `engine/m0-4-roulette-math` and `engine/m2-ux-floor` trail origin by 4, 2 and 2 commits with none ahead. The other 53 local heads match. |
| #1, #2, #3, #4, #62 | #1 closed. The four open branches are Dependabot. #2, #4 and #62 last passed CI. [#3 failed installation](https://github.com/creditunionfruitfly/capycasino/actions/runs/48500476722/job/148993291793) on the TypeScript 7 and typescript-eslint peer dependency. Re-evaluate them on current main before merging. |

## Dispatch order

The following is the proposed sequence. Keep the [approved budget](../README.md#milestones-and-codex-budget)
intact. Carryover is listed separately and has no new allocation.

| Order | Owner and share | Work and exit check |
| --- | --- | --- |
| First | Master and Engine · M1 carryover | Agree how a pending hand, working bet or scheduled ticket survives a request to end a run. Land [M1-25](tasks/M1-25.md). Prove one summary, one local score and a clean next run through the cage. |
| Alongside M1 | Engine, then Artist and Composer · M4 15% | Start [M4-1](tasks/M4-1.md) with the shift clock and scoring. Reuse it across the other seven [gig briefs](../README.md#labor-spec). Merge changes to the shared save schema in sequence. Activate each finished gig separately with Master. |
| After the run lifecycle | Engine and Master · M2 carryover | Feed observed blackjack and slot events into [Heat](../data/heat.json) once per signal. Compare same-seed replays with and without detection. Exercise 25, 50, 75 and 100, onsen cooling, escort, escalating time-out, paid skip and release at 25. |
| After the cage ledger | Engine and Master · M3 carryover | Implement [debt](../data/debt.json) in cents. A 10,000 CB$ spot creates 11,000 owed and reaches 11,550 after one unpaid hour. Test partial payments, the three-hour trigger, safe encounter timing, tells, Nerve, win resets and the third consecutive loss through reload. |
| As systems become playable | Engine and Master · cross-milestone verification | Replace the economy summary with seeded runs. Test count parsing, repeatability, pause and reload, balance conservation, shift use, time-outs and debt progression. Have Master set regression limits from the baseline. Prove the workflow fails on a deliberately invalid fixture. |
| Pit acceptance | Engine and Master · M5 25% | Reconcile [inventory](../tests/unit/floor-inventory.test.ts), decision windows, limits, optional bets, rounding, edge basis and displayed return at ordinary seats. Include VIP deck requests, linked draws and machine hit rates. Run the nightly math and draw-poker enumeration below. |
| Specialty acceptance | Engine and Master · M6 20% | Reopen shared draws, keno, race and sports tickets across reload. Verify cash rake, split pots, tournament clocks and prizes. Use theoretical loss for comps, test the 20% credit and stop at Heat 50. Verify drinks, buffet and spa effects. |
| Release | All roles · M7 20% | Measure real handsets and desktop, including rotation, long sessions, memory and fallback. Verify keyboard and touch, assists, captions, reduced motion, the hourly reminder, final mix, ratings and the release candidate. |
| Hold | Master · reserve 20% | Keep for fixes and spill-over. Record any agreed change to the carryover plan in the budget log. |

### Verification and release

Run these from the candidate branch. The last command becomes balance
evidence once it reports simulated runs and enforces the agreed limits.

```sh
npm run check
npm run build
npm run test:e2e -- --workers=2
npm run math:nightly
node tools/math/verify-draw-poker.mjs
npm run sim:economy -- --runs 5000
```

For each overdue milestone, verify its own exit criteria on the live build,
record its deployed commit and check that the frozen channel serves that
commit with separate saves. Keep M0 intact. Track seasonal Yuzu Night
separately from the release candidate.
