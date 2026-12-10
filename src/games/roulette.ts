import type { Rng } from '../core/rng.ts';

export const SINGLE_ZERO_POCKETS = 37;

/** A straight-up unit wager returns 35 profit on a hit, loses its stake otherwise. */
export function straightUpNet(pocket: number, selection: number): number {
  for (const value of [pocket, selection]) {
    if (!Number.isInteger(value) || value < 0 || value >= SINGLE_ZERO_POCKETS) {
      throw new RangeError('Single-zero pocket must be an integer from 0 through 36');
    }
  }
  return pocket === selection ? 35 : -1;
}

/** Resolve the draw before any scene performs it. Supply a dedicated RNG fork. */
export function drawSingleZero(rng: Rng): number {
  return rng.int(0, SINGLE_ZERO_POCKETS - 1);
}
