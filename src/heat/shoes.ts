import heat from '../../data/heat.json' with {type:'json'};
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {cutPosition, type DealerProfile} from '../games/dealer-shoe.ts';
import type {StationLedger} from '../games/station-ledger.ts';
import type {JsonObject, Piece} from '../games/station-types.ts';

/** Supplied by the pit on an opening wager. Old games, NPCs and decisions
 * already on the felt need no policy to finish their original deals. */
export interface CardPolicy { heat:number; raised?:boolean; entering?:boolean; careless?:boolean }

const shoes=new Set(['blackjack','free-bet-blackjack','spanish-21','baccarat','ez-baccarat','casino-war']);
export const usesShoe=(p:DealerProfile)=>shoes.has(p.gameId);
const perDeck=(p:DealerProfile)=>p.gameId==='spanish-21'?48:52;
const capacity=(p:DealerProfile)=>perDeck(p)*(p.decks??1);
const watched=(policy:CardPolicy)=>policy.heat>=heat.thresholds.watched && (policy.raised || policy.entering);

// Count the whole public layout, not the order of private draws. Splitting
// can move or rename a card. Burns, backs and unrevealed receipts score zero.
export function exposed(pieces:Piece[]) {
  let n=0;
  for(const p of pieces)if(p.kind==='card' && p.value!=='Back'){
    const rank=p.value.slice(0,-1);
    if(['2','3','4','5','6'].includes(rank))n++;
    if(['10','J','Q','K','A'].includes(rank))n--;
  }
  return n;
}

/** The tally travels in the same physical memory that NPCs reserve and
 * release. Older saves start with the visible layout, never a look at the deck. */
export function recordCards(p:DealerProfile, memory:JsonObject, pieces:Piece[], prior?:Piece[]) {
  if(!shoes.has(p.gameId) || memory.shoeKey!==(p.id??p.title))return;
  const before=typeof memory.hiLo==='number'?memory.hiLo-(prior?exposed(prior):0):0;
  memory.hiLo=before+exposed(pieces);
}

/** Pure pre-bet decision. The safety reserve for a full split hand can
 * require an earlier cut, especially on the one- and two-deck tables. */
export function newShoe(p:DealerProfile, memory:JsonObject, policy:CardPolicy) {
  if(!shoes.has(p.gameId) || !Array.isArray(memory.shoe))return false;
  const penetration=policy.heat>=heat.thresholds.noticed?
    heat.countermeasures.noticedPenetration:heat.countermeasures.basePenetration;
  const cut=Math.max(cutPosition(p),Math.ceil(capacity(p)*(1-penetration)));
  return Boolean(watched(policy)) || memory.shoe.length<cut;
}

export function tally(p:DealerProfile, memory:JsonObject, visible?:Piece[]) {
  const size=capacity(p);
  const same=memory.shoeKey===(p.id??p.title);
  const remaining=same && Array.isArray(memory.shoe)?memory.shoe.length:size;
  const running=!same?0:typeof memory.hiLo==='number'?memory.hiLo:visible?exposed(visible):0;
  return {running,trueCount:running*perDeck(p)/Math.max(remaining,1),remaining,size,inPlay:remaining<size};
}

/** With no policy, read what is exposed now. With a policy, quote the
 * count at which the next wager can actually be placed. No deck scans. */
export function shoeRead(wagers:StationLedger, station:string, p:DealerProfile, tick:number, policy?:CardPolicy) {
  if(!usesShoe(p))return;
  const source=p.sourceStation??station;
  const shared=wagers['floor-meters']?.memory['live-table/'+source] as JsonObject|undefined;
  const live=!!shared && tick<Number(shared.dueTick);
  const current=wagers[station]?.round;
  const playing=current && current.grossCents===undefined;
  const neighbor=wagers['npc-'+source]?.round;
  const reserved=neighbor?.grossCents===undefined && neighbor?.actions.includes('Stand');
  const locked=Boolean(!playing && policy && watched(policy) && (live || reserved));
  // The stadium and its dealer share one draw. Until it is public, even
  // the count and number of cards consumed in that draw stay private.
  const memory=(shared?.[live?'sourceMemory':'nextMemory'] as JsonObject|undefined)??wagers[source]?.memory??{};
  // An NPC ticket (or an older save) can hold the spent deck as the input
  // to a normal cut. Quote that cut, never this guest's proposed policy.
  const due=live?newShoe(p,memory,{heat:0}):policy && !playing && !reserved && newShoe(p,memory,policy);
  const programs=p.sourceStation?catalog.stations[source as keyof typeof catalog.stations]:undefined;
  const key=live?String(shared.profileId):programs?
    programs[Math.floor(tick/catalog.rotationTicks)%programs.length]:p.id;
  const visible=playing?current.pieces:reserved?neighbor?.pieces:undefined;
  return {...tally(key===p.id?p:{...p,id:key},due?{}:memory,visible),locked};
}
