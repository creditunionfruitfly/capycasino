import indices from '../../data/heat-indices.json' with {type:'json'};
import type {Deal} from '../games/dealer-blackjack.ts';
import {count,shoe,total,type DealerProfile} from '../games/dealer-shoe.ts';
import {stationRng,type StationLedger} from '../games/station-ledger.ts';
import type {StationRound,StationState} from '../games/station-types.ts';
import {playsFlash} from './flash.ts';
import {newShoe,tally,type CardPolicy} from './shoes.ts';

export {shoeRead, type CardPolicy} from './shoes.ts';

interface Departure {
  hard:number; dealer:number; action:string; minimum?:number; above?:number; below?:number;
  minDecks?:number; lateSurrender?:boolean;
}
const departures:Record<string,Departure[]>=indices.departures;

function indexPlay(p:DealerProfile,s:StationState,round:StationRound,action:string) {
  const lines=departures[p.gameId];
  if(!lines)return false;
  const d=round.privateState as Deal;
  if(!d.hands?.[d.seat] || d.rescue || !d.dealer?.length)return false;
  const {running,remaining,trueCount}=tally(p,s.memory,round.pieces);
  // A Spanish shoe starts four ten-valued cards short per deck. Treat
  // those known removals as exposed tens for the index comparison only.
  const decks=p.decks??1;
  const tc=p.gameId==='spanish-21'?(running-decks*indices.spanishMissingTensPerDeck)*52/Math.max(1,remaining):trueCount;
  const dealer=count(d.dealer[0]!);
  if(typeof d.offerCents==='number')return action==='Insurance' && dealer===1 && tc>=indices.insurance.minimum;
  const hand=d.hands[d.seat]!.cards,{value,soft}=total(hand);
  const surrender=round.actions.includes('Surrender');
  if(soft || (surrender && action==='Stand' && value>=15))return false;
  if(round.actions.includes('Split') && (value===12 || value===16))return false;
  return lines.some(line=>line.action===action && line.hard===value && line.dealer===dealer &&
    (!line.lateSurrender || surrender) && decks>=(line.minDecks??1) &&
    (line.minimum===undefined || tc>=line.minimum) && (line.above===undefined || tc>line.above) &&
    (line.below===undefined || tc<line.below));
}

/** Evaluate the prior accepted layout at decision time. No subsequent
 * dealer card, fresh draw, gross return or win can influence a signal. */
export function cardSignals(profile:DealerProfile, prior:StationState|undefined, action?:string) {
  const r=prior?.round;
  if(!prior || !r || r.grossCents!==undefined || !action || !r.actions.includes(action) || (profile.id && profile.id!==r.profileId))
    return {indexPlay:false,holeCard:false};
  return {indexPlay:indexPlay(profile,prior,r,action),holeCard:playsFlash(r,action)};
}

/** A turned VIP back distinguishes high baccarat points on the next
 * Player card. Use the exact opening policy and shuffle fork as the bet.
 * Never draw, store a new shoe or inspect any other face. */
export function turnedBack(seed:string,wagers:StationLedger,station:string,p:DealerProfile,policy?:CardPolicy) {
  const {profiles,highFrom}=indices.turnedBack;
  if(!policy || p.gameId!=='baccarat' || !p.id || !profiles.includes(p.id))return;
  const prior=wagers[station],neighbor=wagers['npc-'+station]?.round;
  if((prior?.round && prior.round.grossCents===undefined) || (neighbor && neighbor.grossCents===undefined))return;
  const sequence=prior?.sequence??0;
  const memory={...prior?.memory};
  if(newShoe(p,memory,policy))delete memory.shoe;
  const deck=shoe(p,{sequence,memory},stationRng(seed,station,sequence+1,0));
  const high=count(deck.at(-1)!)%10>=highFrom;
  return high?'▲ Leaf at top · first Player card '+highFrom+'–9':'▼ Leaf at foot · first Player card 0–'+(highFrom-1);
}
