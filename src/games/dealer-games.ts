import { blackjack } from './dealer-blackjack.ts';
import { baccarat, war } from './dealer-baccarat.ts';
import { threePoker, ultimatePoker, studPoker } from './dealer-carnival.ts';
import { paiGow } from './dealer-pai-gow.ts';
import type { GameAdapter } from './station-types.ts';

export const dealerGames: Record<string, GameAdapter> = {
  blackjack, 'spanish-21':blackjack, 'free-bet-blackjack':blackjack,
  'three-card-poker':threePoker, 'ultimate-texas-hold-em':ultimatePoker, 'let-it-ride':studPoker, 'mississippi-stud':studPoker,
  'pai-gow-poker':paiGow, 'face-up-pai-gow-poker':paiGow,
  baccarat, 'ez-baccarat':baccarat, 'casino-war':war,
};
