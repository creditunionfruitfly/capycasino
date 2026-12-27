import indices from '../../data/heat-indices.json' with {type:'json'};
import { backs, cards, count, draw, shoe, total, type DealerProfile } from './dealer-shoe.ts';
import type { GameAdapter, GameStep, JsonObject, Piece, StationState } from './station-types.ts';

interface Hand extends JsonObject { cards: number[]; cash: number; free: number; doubled: boolean }
export interface Deal extends JsonObject {
  dealer: number[]; hands: Hand[]; seat: number; base: number; sideGross: number; rescue: boolean;
}
function hand(values: number[], cash: number, free = 0): Hand { return {cards: values, cash, free, doubled:false}; }
const money=(cents:number)=>'CB$ '+(cents/100).toFixed(2);
function shown(d: Deal, reveal: boolean): Piece[] {
  const pieces=[...d.hands.flatMap((h,i) => cards('Player hand '+(i+1), h.cards)),
    ...cards('Dealer', reveal ? d.dealer : d.dealer.slice(0,1)), ...(reveal?[]:backs('Dealer',1,2))];
  if(typeof d.insuranceCents==='number'){
    const returned=Number(d.insuranceReturn);
    pieces.push({kind:'message',label:'Insurance',value:money(d.insuranceCents)+' · returned '+money(returned)});
  }
  return pieces;
}
export function spanishBonus(h: number[], pays:Record<string,number>) {
  if (h.length >= 7) return pays['7+ cards']!;
  if (h.length === 6) return pays['6 cards']!;
  if (h.length === 5) return pays['5 cards']!;
  const ranks = h.map(c => c % 13).sort((a,b)=>a-b).join(',');
  if (ranks !== '4,5,6' && ranks !== '5,5,5') return 1;
  if (!h.every(c => Math.floor(c/13) === Math.floor(h[0]!/13))) return pays['678 or 777 mixed']!;
  return pays[Math.floor(h[0]!/13) === 3 ? '678 or 777 spades' : '678 or 777 suited']!;
}
function active(profile: DealerProfile, d: Deal): GameStep {
  const h = d.hands[d.seat]!, two = h.cards.length === 2;
  const actions = d.rescue ? ['Stand','Rescue'] : ['Hit','Stand'];
  if (!d.rescue) {
    if (two || profile.gameId === 'spanish-21') actions.push('Double');
    if (two && d.hands.length < 4 && count(h.cards[0]!) === count(h.cards[1]!)) actions.push('Split');
    if (two && d.hands.length === 1 && profile.decisions.includes('Surrender')) actions.push('Surrender');
  }
  return { pieces: [...shown(d,false),{kind:'message',label:'Acting hand',value:'Hand '+(d.seat+1)+' · '+total(h.cards).value}],
    privateState:d, actions };
}
function settle(profile: DealerProfile, d: Deal, deck: number[]): GameStep {
  const freeBet = profile.gameId === 'free-bet-blackjack', spanish = profile.gameId === 'spanish-21';
  let dealer = total(d.dealer);
  if (d.hands.some(h => total(h.cards).value <= 21)) {
    while (dealer.value < 17 || (dealer.value === 17 && dealer.soft && freeBet)) {
      d.dealer.push(...draw(deck,1));
      dealer = total(d.dealer);
    }
  }
  let gross = d.sideGross;
  for (const h of d.hands) {
    const p = total(h.cards).value;
    if (p > 21) continue;
    if (spanish && p === 21) {
      const odds = d.hands.length === 1 && !h.doubled ? spanishBonus(h.cards,profile.bonus21!) : 1;
      gross += h.cash + Math.floor((h.cash+h.free) * odds);
    } else if ((dealer.value === 22 && freeBet) || p === dealer.value) gross += h.cash;
    else if (dealer.value > 21 || p > dealer.value) gross += h.cash*2 + h.free;
  }
  return { pieces:shown(d,true), grossCents:gross };
}
function next(profile: DealerProfile, d: Deal, deck: number[]): GameStep {
  d.rescue = false;
  while (++d.seat < d.hands.length) {
    const h = d.hands[d.seat]!;
    const ace = h.cards.length === 1 && count(h.cards[0]!) === 1;
    if (h.cards.length === 1) h.cards.push(...draw(deck,1));
    if (!ace && total(h.cards).value < 21) return active(profile,d);
  }
  return settle(profile,d,deck);
}
export function sideStakes(state: StationState) {
  return (state as StationState & {sideBets?:Record<string,number>}).sideBets ?? {};
}
function peek(profile: DealerProfile, d: Deal): GameStep {
  const playerBJ=total(d.hands[0]!.cards).value===21, dealerBJ=total(d.dealer).value===21;
  if(typeof d.insuranceCents==='number'){
    const returned=dealerBJ?d.insuranceCents*indices.insurance.gross:0;
    d.insuranceReturn=returned;
    d.sideGross+=returned;
  }
  if(!dealerBJ && !playerBJ)return active(profile,d);
  const gross=playerBJ?(dealerBJ && profile.gameId!=='spanish-21'?d.base:Math.floor(d.base*2.5)):0;
  return {pieces:shown(d,true),grossCents:gross+d.sideGross};
}
export const blackjack: GameAdapter = {
  start(profile:DealerProfile, bet, stake, rng, state) {
    const deck = shoe(profile,state,rng), [p1,d1,p2,d2] = draw(deck,4);
    const player = [p1!,p2!], dealer = [d1!,d2!];
    const pair = p1! % 13 === p2! % 13 ? profile.pairGrossPay ?? 0 : 0;
    if (bet === 'Yuzu Pair') return { pieces:cards('Player',player), grossCents:stake*pair };
    const side = sideStakes(state)['Yuzu Pair'] ?? 0;
    const d:Deal = {dealer,hands:[hand(player,stake)],seat:0,base:stake,sideGross:side*pair,rescue:false};
    // All ace upcards get the same offer before either natural is settled.
    // The original four cards remain reserved through leave and reload.
    if(state.cardPolicy && count(d1!)===1){
      const cover=Math.floor(stake/indices.insurance.stakeDivisor);
      d.offerCents=cover;
      const pieces=shown(d,false);
      pieces.push({kind:'message',label:'Insurance',value:money(cover)+' · pays '+(indices.insurance.gross-1)+' to 1 · before the peek'});
      return {pieces,privateState:d,actions:['No insurance','Insurance','Stand'],extraStakeCents:side};
    }
    return {...peek(profile,d),extraStakeCents:side};
  },
  act(profile:DealerProfile, round, action, _rng, state) {
    const d = round.privateState as Deal, h = d.hands[d.seat]!, deck = state.memory.shoe as number[];
    if(typeof d.offerCents==='number'){
      const cover=action==='Insurance'?d.offerCents:0;
      delete d.offerCents;
      if(cover)d.insuranceCents=cover;
      const result=peek(profile,d);
      if(action==='Stand' && result.grossCents===undefined)return next(profile,d,deck);
      return {...result,extraStakeCents:cover};
    }
    if (action === 'Surrender') return {pieces:shown(d,true), grossCents:Math.floor(d.base/2)+d.sideGross};
    if (action === 'Rescue') {
      // Rescuing forfeits one original wager and returns the other. Other split hands still play out.
      d.sideGross += h.cash - d.base; h.cash = h.free = 0;
      return next(profile,d,deck);
    }
    if (action === 'Stand') return next(profile,d,deck);
    const freeBet = profile.gameId === 'free-bet-blackjack';
    if (action === 'Split') {
      const free = freeBet && count(h.cards[0]!) !== 10;
      const other = hand([h.cards.pop()!],free ? 0 : d.base,free ? d.base : 0);
      d.hands.splice(d.seat+1,0,other);
      const ace = count(h.cards[0]!) === 1;
      h.cards.push(...draw(deck,1));
      return {...(ace || total(h.cards).value === 21 ? next(profile,d,deck) : active(profile,d)),extraStakeCents:free ? 0 : d.base};
    }
    const before = total(h.cards);
    h.cards.push(...draw(deck,1));
    const after = total(h.cards).value;
    if (action === 'Double') {
      const free = freeBet && !before.soft && before.value >= 9 && before.value <= 11;
      if (free) h.free += d.base; else h.cash += d.base;
      h.doubled = true;
      d.rescue = profile.gameId === 'spanish-21' && after < 21;
      return {...(d.rescue ? active(profile,d) : next(profile,d,deck)), extraStakeCents:free ? 0 : d.base};
    }
    return after >= 21 ? next(profile,d,deck) : active(profile,d);
  },
};
