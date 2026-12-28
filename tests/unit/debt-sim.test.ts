import { expect, it } from 'vitest';
import { economyOptions, economySummary, simulateEconomy } from '../../tools/engine/economy-sim.ts';

it('replays a matched block including the real time out, shift and collection paths', () => {
  const input = economyOptions(['--runs', '7', '--seed=ginger']);
  const result = simulateEconomy(input);
  expect(result).toEqual(simulateEconomy(economyOptions(['--seed', 'ginger', '--count=7'])));
  expect(result.data).toEqual(economySummary());
  const totals = (id: string) => result.cohorts.find(row => row.strategy === id)!.totals;
  const cash = totals('cash'), skip = totals('skip'), wait = totals('wait');
  for (const {count, totals: row} of result.cohorts) {
    expect(count).toBe(1);
    expect(row.returnedCents).toBe(cash.returnedCents);
    expect(row.netCents).toBe(row.cashCents - row.debtCents);
    expect(row.wageredCents).toBe(5000000);
    expect(row.earnedCompsCents).toBe(27000);
  }
  expect(wait.netCents).toBe(cash.netCents);
  expect(skip.netCents).toBe(wait.netCents - 100000);
  expect(wait.playTicks - skip.playTicks).toBe(5 * result.model.ticksPerMinute);
  expect(wait.roomTicks).toBe(5 * result.model.ticksPerMinute);
  expect([skip.roomTicks, skip.timeOuts, wait.timeOuts]).toEqual([0, 1, 1]);
  const repay = totals('repay'), work = totals('work');
  expect(repay).toMatchObject({borrowedCents: 1000000, repaidCents: 1100000, interestCents: 0, debtCents: 0});
  expect(repay.netCents).toBe(cash.netCents - 100000);
  expect(work.shifts).toBe(result.data.jobs);
  expect(work.netCents - repay.netCents).toBe(work.shifts * result.data.wages.B * 100);
  for (const row of [totals('carry'), totals('recover')]) {
    expect(row.debtCents).toBe(1273388);
    expect(row.interestCents).toBe(173388);
    expect(row.battles).toBeGreaterThanOrEqual(3);
    expect(row.battleHands).toBeGreaterThan(0);
    expect(row.wins + row.losses).toBe(row.battles);
    expect(row.cashCents).toBe(cash.cashCents + row.borrowedCents - row.collectionsCents);
  }
  expect(totals('recover').usedCompsCents).toBe(20000);
});

it('counts a partial block once and rejects malformed or unbounded requests', () => {
  const small = simulateEconomy({runs: 2, seed: '0'});
  expect(small.cohorts.map(c => c.count)).toEqual([1, 1]);
  for (const args of [['--runs'], ['--runs', '1.2'], ['--runs=1e3'], ['--count=3', '--runs=2'], ['--other']])
    expect(() => economyOptions(args)).toThrow();
  for (const runs of [0, -1, .5, 50001, Infinity, NaN, Number.MAX_SAFE_INTEGER])
    expect(() => simulateEconomy({runs})).toThrow();
  for (const seed of ['', '   ', 'z'.repeat(129)]) expect(() => simulateEconomy({seed, runs: 1})).toThrow();
});
