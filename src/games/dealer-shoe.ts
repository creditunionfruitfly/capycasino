import { cardGlyph } from './poker-hands.ts';
import type { Rng } from '../core/rng.ts';
import type { Piece, StationState, TableProfile } from './station-types.ts';

export interface DealerProfile extends TableProfile {
  decks?: number;
  pairGrossPay?: number;
  bonus21?: Record<string,number>;
  commissionBps?: number;
  grossByRank?: Record<string, number>;
  sixCardBonusGross?: Record<string, number>;
  blindGross?: Record<string, number>;
  tripsGross?: Record<string, number>;
}

export function shoe(profile: DealerProfile, state: StationState, rng: Rng, fresh = false) {
  const decks = profile.decks ?? 1;
  const key = profile.id ?? profile.title;
  const previous = state.memory.shoe as number[] | undefined;
  if (!fresh && state.memory.shoeKey === key && previous && previous.length >= Math.min(decks * 52, 52)) return previous;
  const cards = Array.from({length: decks * 52}, (_, i) => i % 52)
    .filter(c => profile.gameId !== 'spanish-21' || c % 13 !== 8);
  if (profile.gameId.includes('pai-gow')) cards.push(52);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  state.memory.shoeKey = key;
  state.memory.shoe = cards;
  return cards;
}

export function draw(deck: number[], count: number) {
  if (deck.length < count) throw Error('Shoe is exhausted.');
  return deck.splice(deck.length - count, count).reverse();
}
export function cards(label: string, values: number[]): Piece[] {
  return values.map((c,i) => ({kind:'card', label: label + ' ' + (i+1), value: c === 52 ? 'Joker' : cardGlyph(c)}));
}
export function backs(label:string,n:number,first=1):Piece[] {
  return Array.from({length:n},(_,i)=>({kind:'card',label:label+' '+(i+first),value:'Back'}));
}
export function count(card: number) {
  const rank = card % 13;
  return rank === 12 ? 1 : Math.min(rank + 2, 10);
}
export function total(hand: number[]) {
  const low = hand.reduce((n,c) => n + count(c), 0);
  const soft = low <= 11 && hand.some(c => c % 13 === 12);
  return { value: low + (soft ? 10 : 0), soft };
}
