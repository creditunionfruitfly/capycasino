import { describe, expect, it } from 'vitest';
import games from '../../data/games.json' with { type: 'json' };
import { straightUpNet } from '../../src/games/roulette.ts';
import { exactStraightUp, sampleRounds, sampleStraightUp } from '../../tools/math/roulette.ts';

describe('single-zero roulette', () => {
  it('enumerates every selection: expected net is (35 - 36) / 37', () => {
    for (let selection = 0; selection < 37; selection++) {
      const exact = exactStraightUp(selection);
      expect(exact.returns.filter(net => net === 35)).toHaveLength(1);
      expect(exact.returns.filter(net => net === -1)).toHaveLength(36);
      expect(exact.mean).toBe(-1 / 37);
    }
  });

  it('matches the data target rounded to two decimal percentage points', () => {
    const game = games.games.find(game => game.id === 'roulette-single-zero')!;
    const edge = -exactStraightUp(0).mean;
    expect(Math.round(edge * 10_000) / 10_000).toBe(game.targetEdge);
    expect(`${(edge * 100).toFixed(2)}%`).toBe(game.edgeBasis);
  });

  it('samples within six standard errors of exact net and pocket probabilities', () => {
    const rounds = sampleRounds();
    const exact = exactStraightUp(0);
    const sample = sampleStraightUp(rounds, 'M0-4-math-v1');
    const tolerance = 6 * Math.sqrt(exact.variance / rounds);
    expect(Math.abs(sample.mean - exact.mean)).toBeLessThanOrEqual(tolerance);
    expect(sample.counts.reduce((a, b) => a + b, 0)).toBe(rounds);
    const probability = 1 / 37;
    const countTolerance = 6 * Math.sqrt(rounds * probability * (1 - probability));
    for (const count of sample.counts) expect(Math.abs(count - rounds / 37)).toBeLessThanOrEqual(countTolerance);
    console.info(JSON.stringify({ rounds, expectedNet: exact.mean, sampledNet: sample.mean, tolerance }));
  }, 120_000);

  it('repeats seeded results and rejects invalid inputs', () => {
    expect(sampleStraightUp(100, 'repeat')).toEqual(sampleStraightUp(100, 'repeat'));
    for (const invalid of [-1, 37, 1.5, NaN]) {
      expect(() => straightUpNet(invalid, 0)).toThrow(RangeError);
      expect(() => straightUpNet(0, invalid)).toThrow(RangeError);
    }
    for (const invalid of ['', '0', '-1', '1.5', 'NaN', '9007199254740992']) {
      expect(() => sampleRounds(invalid)).toThrow(RangeError);
    }
    expect(sampleRounds('20000000')).toBe(20_000_000);
    expect(() => sampleStraightUp(0, 'bad')).toThrow(RangeError);
  });
});
