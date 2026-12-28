import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import economy from '../../data/economy.json' with { type: 'json' };
import debt from '../../data/debt.json' with { type: 'json' };
import games from '../../data/games.json' with { type: 'json' };
import jobs from '../../data/jobs.json' with { type: 'json' };
import battle from '../../data/battle.json' with { type: 'json' };
import catalog from '../../data/floor-programs.json' with { type: 'json' };
import heat from '../../data/heat.json' with { type: 'json' };
import { battleView, type BattleAction, type BattleView } from '../../src/battle/engine.ts';
import { freshRun, PlayerRun } from '../../src/core/player-run.ts';
import { act, approach, deal, dueActor, settle } from '../../src/debt/collection.ts';
import { price, receipt, serve, type Service, type Site } from '../../src/debt/counter.ts';
import { minute, spotCents, startBook, vigCents } from '../../src/debt/ledger.ts';
import { wheelAdapter } from '../../src/games/floor-wheels.ts';
import { initialHeat } from '../../src/heat/desk.ts';
import { watchedWager } from '../../src/heat/play.ts';
import { custodyAt, release } from '../../src/heat/watch.ts';
import { duration, maxMarks, payday } from '../../src/labor/shift.ts';
import { migrateSave } from '../../src/save/store.ts';

export function economySummary() {
  return {
    startingBalance: economy.startingBalance,
    spotAmount: debt.spot.amount,
    games: games.games.length,
    jobs: jobs.jobs.length,
    wages: jobs.wages,
  };
}

const strategies = {
  cash: 'No loan or time out.',
  wait: 'Start at surround Heat and wait out the first room.',
  skip: 'Start at surround Heat and pay for immediate release in the room.',
  repay: 'Borrow once and repay at the cage after play.',
  work: 'Borrow once, play, work each gig once at the B threshold, then repay.',
  carry: 'Keep one spot outstanding. No recovery between challenges.',
  recover: 'Keep one spot outstanding. Buy a spritzer on comps or with cash, then soak between challenges.',
};
type Strategy = keyof typeof strategies;
const policies = Object.keys(strategies) as Strategy[];
const profile = { ...catalog.profiles['euro-roulette'], id: 'euro-roulette', version: catalog.version };
const station = Object.entries(catalog.stations).find(([,ids]) => ids.includes(profile.id))![0];
const spins = 10;
const horizon = (debt.inTheRed.unpaidMinutes + debt.killScreen.straightLosses * debt.enforcers.everyMinutes[1]!) * minute;

function counters() {
  return {
    wageredCents: 0, returnedCents: 0, earnedCompsCents: 0, usedCompsCents: 0, ordersCents: 0,
    borrowedCents: 0, vigCents: 0, interestCents: 0, repaidCents: 0, wagesCents: 0, shifts: 0,
    timeOuts: 0, roomTicks: 0, skipCents: 0, battles: 0, battleHands: 0, wins: 0, losses: 0, collectionsCents: 0,
    knockouts: 0, playTicks: 0, finalNerve: 0, cashCents: 0, debtCents: 0, netCents: 0,
  };
}
type Counters = ReturnType<typeof counters>;

function service(run: PlayerRun, site: Site, request: Service) {
  const change = run.stageLedger(next => serve(next, site, request));
  assert(change?.apply(), 'Unavailable service at ' + site + ' for ' + run.data.seed);
}

// Explicit Heat fixture, never a roll to guess how often security intervenes.
function security(run: PlayerRun, skip: boolean, totals: Counters) {
  const guest = run.data;
  const {surroundTicks, escortTicks, releaseTicks} = heat.scene;
  assert(run.stageObservation(next => {
    next.pit!.custody!.started = next.ticks;
    return true;
  })?.apply());
  run.advanceTo(guest.ticks + surroundTicks + escortTicks, false);
  const state = custodyAt(guest);
  assert(state?.phase === 'room');
  totals.roomTicks = skip ? 0 : state.remaining;
  totals.skipCents = skip ? heat.timeOut.skipCost * 100 : 0;
  run.advanceTo(guest.ticks + totals.roomTicks, false);
  assert(run.stageObservation(next => release(next, skip))?.apply());
  run.advanceTo(guest.ticks + releaseTicks, false);
  assert(run.stageObservation(next => {
    delete next.pit!.custody;
    return true;
  })?.apply());
}

function wheel(run: PlayerRun, totals: Counters) {
  for (let sequence = 0; sequence < spins; sequence++) {
    run.advanceTo(run.data.ticks + minute, false);
    const change = run.stageObservation(next => {
      const cmd = { station, sequence, step: 0, profileId: profile.id, bet: 'Red', stakeCents: profile.maxCents };
      const round = watchedWager(next, cmd, profile, wheelAdapter, () => undefined);
      assert(round.grossCents !== undefined);
      receipt(next, profile.gameId, undefined, undefined, round);
      totals.wageredCents += round.stakeCents;
      totals.returnedCents += round.grossCents;
      return true;
    });
    assert(change?.apply());
  }
  assert.equal(run.data.ledger!.hands, spins);
  totals.earnedCompsCents = run.data.ledger!.compCents;
}

// Feed a stated score into payroll. Do not infer a player's skill distribution.
function work(run: PlayerRun, totals: Counters) {
  const marks = Math.ceil(maxMarks * jobs.rankThresholds.B / 100);
  for (const job of jobs.jobs) {
    const attempt = run.startLaborShift(job.id);
    assert(attempt, 'Unavailable shift ' + job.id);
    run.advanceTo(run.data.ticks + duration, false);
    const shift = attempt.stage(), {wage} = payday(marks);
    assert(shift && shift.candidate.changeBalance(wage) && shift.apply());
    totals.wagesCents += wage * 100;
    totals.shifts++;
  }
}

// The policy has exactly the public choices and cues that the guest sees.
function choose(view: BattleView): BattleAction {
  const can = (action: BattleAction) => view.actions.includes(action);
  if (can('next')) return 'next';
  if (can('spritzer') && view.nerve <= battle.maxNerve - battle.items.spritzer) return 'spritzer';
  if (view.tell && can('callIt')) return 'callIt';
  if (view.tell && view.foe === 'pinstripe' && can('bluff')) return 'bluff';
  if (!view.tell && can('raise20')) return 'raise20';
  return can('check') ? 'check' : 'call';
}

function challenge(run: PlayerRun, totals: Counters) {
  // Replay the frozen encounter on one staged book. The production commands
  // own the deal, inventory, escalation, result and post-fight cooldown.
  const change = run.stageLedger(next => {
    const actor = dueActor(next), visit = next.ledger!.sequence;
    assert(actor && approach(next, actor) && deal(next, visit));
    let view = battleView(next.collection!.game!), step = 0;
    while (!view.outcome) {
      assert(step < 2000, 'Unfinished challenge ' + next.seed);
      assert(act(next, visit, step++, choose(view)), 'Illegal public move in ' + next.seed);
      view = battleView(next.collection!.game!);
    }
    if (view.outcome === 'loss') {
      const cost = Math.max(100 * debt.battleLoss.minimum, Math.round(next.balanceCents * debt.battleLoss.share));
      totals.collectionsCents += Math.min(cost, next.balanceCents);
      totals.losses++;
    }
    return settle(next, visit);
  });
  assert(change?.apply(), 'Could not settle challenge ' + run.data.seed);
  totals.battles++;
  totals.battleHands = run.data.ledger!.hands - spins;
  totals.wins = run.data.ledger!.wins;
}

function replay(seed: string, policy: Strategy) {
  const totals = counters(), data = freshRun(seed);
  data.name = 'Replay';
  startBook(data);
  if (policy === 'wait' || policy === 'skip') initialHeat(data, String(heat.thresholds.surround));
  const run = new PlayerRun(data), guest = run.data;
  if (guest.pit?.custody) security(run, policy === 'skip', totals);
  if (policy === 'repay' || policy === 'work' || policy === 'carry' || policy === 'recover') {
    service(run, 'booth-citrus', {kind: 'spot'});
    totals.borrowedCents = spotCents;
    totals.vigCents = vigCents;
  }
  wheel(run, totals);
  if (policy === 'work') work(run, totals);
  if (policy === 'repay' || policy === 'work') {
    totals.repaidCents = guest.ledger!.owed;
    service(run, 'cashier-main', {kind: 'pay', cents: totals.repaidCents});
  }
  if (policy === 'recover') {
    const cost = price('spritzer'), comp = guest.ledger!.compCents >= cost;
    service(run, 'citrus-bar', {kind: 'order', item: 'spritzer', comp});
    if (comp) totals.usedCompsCents = cost;
    else totals.ordersCents = cost;
  }
  if (guest.ledger!.owed) {
    if (!guest.ledger!.order) run.advanceTo(debt.inTheRed.unpaidMinutes * minute, false);
    while (!run.ended) {
      // Each successful staged visit replaces the live book, including its next order.
      const order = guest.ledger!.order;
      assert(order, 'No collection scheduled for overdue debt');
      if (order.due > horizon) break;
      assert(order.due > guest.ticks, 'Collection date did not advance');
      run.advanceTo(order.due, policy === 'recover');
      challenge(run, totals);
    }
    if (!run.ended) run.advanceTo(horizon, policy === 'recover');
  }
  const book = guest.ledger!;
  for (const line of book.entries) if (line.kind === 'juice') totals.interestCents += line.cents;
  totals.cashCents = guest.balanceCents;
  totals.debtCents = book.owed;
  totals.netCents = totals.cashCents - totals.debtCents;
  totals.finalNerve = book.nerve;
  totals.knockouts = Number(run.ended);
  totals.timeOuts = guest.pit?.timeOuts ?? 0;
  totals.playTicks = guest.ticks;
  const key = seed + ' ' + policy;
  assert.equal(totals.cashCents, economy.startingBalance * 100 + totals.borrowedCents + totals.wagesCents +
    totals.returnedCents - totals.wageredCents - totals.skipCents - totals.ordersCents -
    totals.repaidCents - totals.collectionsCents, key);
  assert.equal(totals.debtCents, totals.borrowedCents + totals.vigCents + totals.interestCents - totals.repaidCents, key);
  assert.equal(book.compCents, totals.earnedCompsCents - totals.usedCompsCents, key);
  assert.equal(totals.battles, totals.wins + totals.losses, key);
  const end = run.ended ? guest : run.cashOut()?.data;
  assert(end && migrateSave(end), 'Invalid final ledger ' + key);
  if (!run.ended) assert.equal(end.cashOut?.scoreCents, totals.netCents, key);
  return totals;
}

export function economyOptions(args: string[]) {
  const value = {type: 'string', multiple: true} as const;
  const {values} = parseArgs({args, options: {seed: value, runs: value, count: value}});
  const counts = [...(values.runs ?? []), ...(values.count ?? [])];
  if (counts.length > 1 || (values.seed?.length ?? 0) > 1) throw Error('Specify each option only once.');
  if (counts.length && !/^\d+$/.test(counts[0]!)) throw RangeError('Expected an integer run count.');
  return {seed: values.seed?.[0], runs: counts.length ? Number(counts[0]) : undefined};
}

export function simulateEconomy({seed = 'black-ledger', runs = 2100} = {}) {
  if (typeof seed !== 'string' || !seed.trim() || seed.length > 128) throw RangeError('Supply 1 to 128 characters for the seed.');
  if (!Number.isSafeInteger(runs) || runs < 1 || runs > 50000) throw RangeError('Supply 1 to 50000 runs.');
  const cohorts = policies.slice(0, runs).map((strategy, index) => {
    const totals = counters(), scores: number[] = [];
    // Match each block by run seed. A partial block covers the first policies.
    for (let i = index; i < runs; i += policies.length) {
      const row = replay(seed + ':' + scores.length, strategy);
      for (const key of Object.keys(totals) as (keyof Counters)[]) {
        totals[key] += row[key];
        assert(Number.isSafeInteger(totals[key]), 'Unsafe aggregate ' + key);
      }
      scores.push(row.netCents);
    }
    scores.sort((a,b) => a-b);
    const middle = Math.floor(scores.length / 2);
    return {strategy, description: strategies[strategy], count: scores.length,
      meanNetCents: Math.round(totals.netCents / scores.length),
      medianNetCents: scores.length % 2 ? scores[middle]! : (scores[middle - 1]! + scores[middle]!) / 2, totals};
  });
  return {
    seed, runs, data: economySummary(),
    model: {
      samples: 'Matched run seeds in policy order. Counts include partial blocks. Scripted scenarios, no estimated odds.',
      play: {profile: profile.id, bet: 'Red', stakeCents: profile.maxCents, spins, ticksPerSpin: minute},
      overtime: 'Carry and recover jump to the age trigger, then each dated order. Challenge decisions take no clock time.',
      horizonTicks: horizon, ticksPerMinute: minute,
      moves: 'Use spritzer at full effect, challenge a twitch, bluff Pinstripe on a tell, raise 20 without a tell, otherwise check or call.',
      units: 'Cohort totals in cents and play ticks. Net includes ending cash minus outstanding debt even on a knockout.',
    },
    cohorts,
  };
}
