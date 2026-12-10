import { expect, it } from 'vitest';
import { economySummary } from '../../tools/engine/economy-sim.ts';

it('loads the casino seeds for the economy harness', () => {
  expect(economySummary()).toMatchObject({ startingBalance: 100000, spotAmount: 10000, games: 26, jobs: 8 });
});
