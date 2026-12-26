# Week B handoff

**Start with the missing run loop and playable Labor shifts.** The floor
already has all 26 game families. Use Week B's pit and specialty allocations
to verify those games, close gaps and deliver comps. Rebuilding the floor
would duplicate shipped work.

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
| M1 · #11–28, #31–36 | Mapped resort, walking, seats, cast, springs, score, name, saves and HUD. Later PRs added live blackjack and single-zero roulette. | Complete cage and end-of-run cash-out, summary and local high score. Verify the run seed controls. No M1 tag. |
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
- **The nightly economy check has no simulation.** Running
  `npm run sim:economy -- --runs 5000` prints a
  [data summary](../tools/engine/sim-economy.ts). Implement seeded runs, read
  the requested count and fail on defined economy regressions before treating
  green nightlies as balance evidence.

## Branch and pull request reconciliation

The [branch register](week-b-branches.md) covers **64 remote branches**
including main, **59 local branches** and **62 PRs**. GitHub recorded 49 merged, 9 closed without
merge and 4 open. No unique unshipped feature patch was found. Leave the
branches intact until their owners are done with the worktrees.

| References at the cutoff | Disposition |
| --- | --- |
| #5–38, #49–51, #60–61 | 39 merged directly to main. Verify the merge commit in the main history, since a squash can discard the original branch ancestry. |
| #39–48 | 10 merged to `master/m2-floor-release`. Its final tree at `932c500` exactly matches [#49](https://github.com/creditunionfruitfly/capycasino/pull/49) at `cb2f8b1`. Count the floor delivery once. |
| #52–59 | Eight closed PRs formed one stack. Their heads are ancestors of `00d8444` or equal to it. The tree of `master/m2-ux-sprint` matches [#60](https://github.com/creditunionfruitfly/capycasino/pull/60) at `c894421`. Do not reopen the stack. |
| `engine/m1-21-qa-base`, `engine/m1-22-qa-base` | Two staging refs without PRs. The first is an ancestor of the second. The second has the same tree as [#35](https://github.com/creditunionfruitfly/capycasino/pull/35) at `dd5e5f9`. |
| Local-only `artist/m2-ux-cabinets`, `composer/m2-ux-voices`, `engine/m2-ux-ledger` | All four commits have patch equivalents in #60, confirmed with `git cherry`. Local `artist/m0-5-style-rig-palette`, `engine/m0-4-roulette-math` and `engine/m2-ux-floor` trail origin by 4, 2 and 2 commits with none ahead. The other 53 local heads match. |
| #1, #2, #3, #4, #62 | #1 closed. The four open branches are Dependabot. #2, #4 and #62 last passed CI. [#3 failed installation](https://github.com/creditunionfruitfly/capycasino/actions/runs/48500476722/job/148993291793) on the TypeScript 7 and typescript-eslint peer dependency. Re-evaluate them on current main before merging. |

## Recommended order

1. Restore a complete run from entry to cash-out, then finish Heat and debt
   with saved active-play timers and independent replay tests. Check the
   overdue M1–M3 exit criteria before tagging a verified revision for each.
2. In parallel, deliver one full Labor gig through wage, save and return.
   Use its tested shift lifecycle for the other seven and the economy replay.
3. Use the [floor inventory tests](../tests/unit/floor-inventory.test.ts),
   ordinary seat tests and `npm run math:nightly` to close M5–M6 by profile.
   Test comps alongside Heat. Keep all money fictional.
4. Preserve the Week B allocation of 20% M4, 25% M5, 20% M6, 15% M7 and
   20% reserve. Agree on carryover before reallocating any share. Complete
   physical handset and release checks before calling a milestone frozen.
