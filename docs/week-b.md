# Week B handoff

**Week B opens with the full [shift arcade](tasks/M4-2.md), [cash-out](tasks/M1-25.md)
and [west concourse](tasks/M1-26.md).** Start the next engineering pass with
M2 Heat signals and the M3 debt ledger. The floor already offers 26 game
families. M5 and M6 can focus on verification, specific gaps and comps.
M0 is the only frozen milestone. M1–M3 still need acceptance.

[Shift playtest record](tasks/M4-2.md#playtest-record) · [Reserve evidence](tasks/Reserve-A.md#release-evidence) · [Branch and PR register](week-b-branches.md) · [Milestone criteria](../README.md#milestones-and-codex-budget)

## Week A reserve

[Release #70](https://github.com/creditunionfruitfly/capycasino/pull/70)
reached [main at 0239b4b](https://github.com/creditunionfruitfly/capycasino/commit/0239b4bb3dafd4cd6e7962d14c37e73bf6b56c47)
with [Pages and live smoke green](https://github.com/creditunionfruitfly/capycasino/actions/runs/52051267923).
It includes the [seat transition checks](https://github.com/creditunionfruitfly/capycasino/pull/71).

The Grand Promenade release adds a finer carpet on every tier, desktop
Deco detail, an opt-in hybrid path tracer, a searchable Directory with
walking routes and a paused Postcard camera. Start from the released
`main` tree. The role branches share changes with that tree through
squash merges. Keep the standard path playable with Ultra off.

## Week B kickoff

- **Cashier.** Reach either teller by walking or via the Directory. Pending
  wagers keep the run open and link to the station that owns each result.
  The confirmed score and best local score survive a reload. Version 5
  saves give each new run its own identity, including repeated daily seeds.
  The future M3 ledger must provide outstanding debt to the score calculation.
- **Concourse.** Usable floor grew from 23.1 to 34.3 m² at the public
  cashier and from 78.8 to 150.0 m² in VIP. The [floor comparisons](../art/review/concourse/README.md)
  include furniture, camera clearance and all ten VIP seat returns. The
  320 original stations and 364 seats keep their identities.
- **Labor.** The [eight jobs](../README.md#labor-spec) have distinct
  engines, controls, assist modes, sprite sheets, sound cues and captions.
  The [gallery](../art/review/labor/README.md) shows each stage. Shift
  options include larger text and left-handed play.
  The board opens from the floor or a seat. A full shift advances the run by
  3,600 ticks. One save posts the wage and the shared streak. The tenth
  shift pays at its normal rate, then a one-hour active-play break begins.
  [Browser coverage](../tests/e2e/labor-play.spec.ts) checks 24 marks in
  every gig, two idle shifts, the shared break and a reload.

## Milestone status

The pre-reserve snapshot on 26 December 2026 was [34eec58](https://github.com/creditunionfruitfly/capycasino/commit/34eec586b73568e6a5eac5bb53e93ee26b9c85ff).
Local main, origin and the [live build](https://creditunionfruitfly.github.io/capycasino/version.json)
agreed. Pages passed, as did the last three nightly jobs on that revision.
[M0](https://creditunionfruitfly.github.io/capycasino/m0/version.json) was
the only frozen release, at `e09295d`. There were no open issues. These
counts exclude this reserve pass and any later changes.

| Work | Available in this build | Remaining acceptance |
| --- | --- | --- |
| M0 · #5–10 | Engine, RNG, math, assets, audio, light test and [snapshot](https://github.com/creditunionfruitfly/capycasino/releases/tag/v0.0.0) | Keep the frozen channel isolated. |
| M1 · #11–28, #31–36 | Mapped resort, walking, seats, cast, springs, seeds, saves, HUD, blackjack, single-zero roulette, two cashier windows, Gazette and local high score | Finish the cosmetic chooser. Check live daily seed and save continuity on real devices before freezing M1. |
| M2 · #37–51, #60–61 | Atomic wagers, slots, video poker, progressive and persistence meters, NPC wagers, receipts, four-color cards, chip drafts, idle cabinet art, conversation and speech | Connect blackjack and slot signals to Heat, responses, surround, escort, time-out and release. Prove no drawn outcome changes. No M2 tag. |
| M3 · #31–36 and #60 | Booths, cast, conversations, strike counter, loss calculation and poker hand scoring | Build the spot and repayment ledger, active-play vig and juice timers, scheduled encounters, Nerve battles with tells, AI and items, and the three-loss ending. No M3 tag. |
| M4 · [Shift work](tasks/M4-2.md) | Eight full shifts, rank and wage, assists, captions, resumable pause, cooldown and saved return to play | Check touch reach and the final mix on physical devices. Freeze only after earlier milestones pass. |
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
- [PlayerRun](../src/core/player-run.ts) cools Heat. The
  [payroll path](../src/labor/payroll.ts) now calls `startLaborShift`.
  `applyHeatSignal` and `finishBattle` still need live callers. The next
  teams should exercise the whole run, from a hand through an encounter
  to the cage. A poker-room withdrawal closes just the table session.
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
tracks the later PRs and the local lighting work. The [kickoff register](week-b-branches.md#week-b-kickoff)
identifies each role branch for this release. Leave the branches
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
| Carryover checks | Master and Engine · M1 | Finish the cosmetic chooser, verify a saved run and daily seed on the deployed floor and check both cashier approaches. |
| Arcade follow-up | All roles · M4 15% | Verify all eight touch layouts on physical handsets. Recheck outstanding draws during Labor, the shared break and floor return whenever the ledger changes. |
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
node tools/engine/verify-labor.mjs
npm run math:nightly
node tools/math/verify-draw-poker.mjs
npm run sim:economy -- --runs 5000
```

For each overdue milestone, verify its own exit criteria on the live build,
record its deployed commit and check that the frozen channel serves that
commit with separate saves. Keep M0 intact. Track seasonal Yuzu Night
separately from the release candidate.
