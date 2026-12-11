import { backs, cards, count, draw, shoe, type DealerProfile } from './dealer-shoe.ts';
import type { GameAdapter, Piece } from './station-types.ts';

export function bankerDraws(b: number, p3?: number) {
  if (p3 === undefined) return b <= 5;
  return b <= 2 || (b === 3 && p3 !== 8) || (b === 4 && p3 >= 2 && p3 <= 7)
    || (b === 5 && p3 >= 4 && p3 <= 7) || (b === 6 && (p3 === 6 || p3 === 7));
}
const baccaratPoints = (hand: number[]) => hand.reduce((sum, card) => sum + count(card), 0) % 10;
export function baccaratDeal(deck: number[]) {
  const [p1,b1,p2,b2] = draw(deck, 4);
  const player = [p1!, p2!], banker = [b1!, b2!];
  const p = baccaratPoints(player), b = baccaratPoints(banker);
  if (p < 8 && b < 8) {
    if (p <= 5) player.push(...draw(deck, 1));
    const third = player[2];
    if (bankerDraws(b, third === undefined ? undefined : count(third) % 10)) banker.push(...draw(deck, 1));
  }
  return { player, banker, playerTotal: baccaratPoints(player), bankerTotal: baccaratPoints(banker) };
}
export const baccarat: GameAdapter = {
  start(profile: DealerProfile, bet, stake, rng, state) {
    const { player, banker, playerTotal, bankerTotal } = baccaratDeal(shoe(profile, state, rng));
    const winner = playerTotal === bankerTotal ? 'Tie' : playerTotal > bankerTotal ? 'Player' : 'Banker';
    const pieces: Piece[] = [...cards('Player',player), ...cards('Banker',banker),
      {kind:'message',label:'Table result',value:winner + ' · ' + playerTotal + ' / ' + bankerTotal}];
    let gross = 0;
    if (winner === 'Tie') gross = bet === 'Tie' ? stake * 9 : stake;
    else if (bet === winner) {
      if (bet === 'Player') gross = stake * 2;
      else if (profile.gameId === 'ez-baccarat' && banker.length === 3 && bankerTotal === 7) gross = stake;
      else gross = stake + Math.floor(stake * (10000 - (profile.commissionBps ?? 500)) / 10000);
    }
    return { pieces, grossCents: gross };
  },
};
export const war: GameAdapter = {
  start(profile, _bet, stake, rng, state) {
    const [player, dealer] = draw(shoe(profile, state, rng), 2);
    const pieces = [...cards('Player',[player!]), ...cards('Dealer',[dealer!])];
    const gap = player! % 13 - dealer! % 13;
    return gap === 0 ? { pieces, actions: ['War','Surrender'] } : { pieces, grossCents: gap > 0 ? stake * 2 : 0 };
  },
  act(_profile, round, action, _rng, state) {
    if (action === 'Surrender') return { pieces: round.pieces, grossCents: Math.floor(round.stakeCents / 2) };
    const deck = state.memory.shoe as number[];
    draw(deck, 3);
    const [p, d] = draw(deck, 2);
    return { pieces: [...round.pieces, ...backs('Burn',3), ...cards('War player',[p!]), ...cards('War dealer',[d!])],
      extraStakeCents: round.stakeCents, grossCents: p! % 13 >= d! % 13 ? 3 * round.stakeCents : 0 };
  },
};
