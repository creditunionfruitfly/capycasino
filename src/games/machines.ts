import { drawPokerAdapter } from './draw-poker.ts';
import { reelAdapter } from './reels.ts';
import type {GameAdapter} from './station-types.ts';

export const machineAdapter:GameAdapter={
  start(profile,bet,stake,rng,state) {
    const adapter=profile.gameId==='video-poker'?drawPokerAdapter:reelAdapter;
    return adapter.start(profile,bet,stake,rng,state);
  },
  act:drawPokerAdapter.act,
};
