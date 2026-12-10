import { createRng } from '../../src/core/rng.ts';
import { drawSingleZero, SINGLE_ZERO_POCKETS, straightUpNet } from '../../src/games/roulette.ts';

export function exactStraightUp(selection: number) {
  const returns = Array.from({ length: SINGLE_ZERO_POCKETS }, (_, pocket) => straightUpNet(pocket, selection));
  const mean = returns.reduce((sum, net) => sum + net, 0) / returns.length;
  const variance = returns.reduce((sum, net) => sum + (net - mean) ** 2, 0) / returns.length;
  return { returns, mean, variance };
}

export function sampleStraightUp(rounds: number, seed: string, selection = 0) {
  if (!Number.isSafeInteger(rounds) || rounds <= 0) throw new RangeError('Rounds must be a positive safe integer');
  const rng = createRng(seed).fork('roulette-single-zero');
  const counts = Array<number>(SINGLE_ZERO_POCKETS).fill(0);
  let totalNet = 0;
  for (let round = 0; round < rounds; round++) {
    const pocket = drawSingleZero(rng);
    counts[pocket] = counts[pocket]! + 1;
    totalNet += straightUpNet(pocket, selection);
  }
  return { mean: totalNet / rounds, totalNet, counts };
}

export function sampleRounds(value = process.env.MATH_ROUNDS): number {
  if (value === undefined) return 1_000_000;
  if (!/^[1-9][0-9]*$/.test(value)) throw new RangeError('MATH_ROUNDS must be a positive integer');
  const rounds = Number(value);
  if (!Number.isSafeInteger(rounds)) throw new RangeError('MATH_ROUNDS exceeds safe integer range');
  return rounds;
}
