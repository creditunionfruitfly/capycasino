import heat from '../../data/heat.json' with {type:'json'};
import type {Rng} from '../core/rng.ts';
import {cardGlyph} from '../games/poker-hands.ts';
import type {GameStep,StationRound,TableProfile} from '../games/station-types.ts';

const read='Read flash';
const holes:Record<string,number>={
  blackjack:1,'spanish-21':1,'free-bet-blackjack':1,
  'three-card-poker':0,'ultimate-texas-hold-em':0,'pai-gow-poker':0,
  'let-it-ride':0,'mississippi-stud':0,
};
export const canFlash=(p:TableProfile)=>Object.hasOwn(holes,p.gameId);

function hole(p:TableProfile,r:GameStep) {
  const board=p.gameId==='let-it-ride'||p.gameId==='mississippi-stud';
  const i=holes[p.gameId],cards=board?r.privateState?.board:r.privateState?.dealer;
  if(i===undefined || !Array.isArray(cards))return;
  const card=cards[i],label=(board?'Board ':'Dealer ')+(i+1);
  // In the stud games the dealer holds the first community card off
  // the table until a decision. Do not expose a later street or a burn.
  const piece=r.pieces.find(item=>item.kind==='card' && item.label===label)??
    (board && r.privateState?.reveal===0?{kind:'card' as const,label,value:'Back'}:undefined);
  if(typeof card==='number' && piece)return {piece,value:card===52?'Joker':cardGlyph(card)};
}

/** Reading is optional and costs no chips. Use the reserved dealer card
 * in place. The actual decision is still required and the deck is untouched. */
export function readFlash(p:TableProfile,r:StationRound,action:string):GameStep|undefined {
  if(action!==read)return;
  const h=hole(p,r);
  if(!h || h.piece.value!=='Back' || typeof r.privateState.offerCents==='number')throw Error('No flash to read.');
  h.piece.value=h.value;
  if(!r.pieces.includes(h.piece))r.pieces.push(h.piece);
  r.privateState.flash='read';
  r.pieces.push({kind:'message',label:'Dealer flash',value:h.value+' · your next play draws Heat'});
  return {pieces:r.pieces,actions:r.actions.filter(a=>a!==read),privateState:r.privateState};
}

export function playsFlash(r:StationRound,action:string) {
  return r.privateState.flash==='read' && action!==read && action!=='Set hands';
}

/** The offer is sampled exactly once on an independent fork. An ace
 * peek defers it, so it reveals nothing about a natural or the insurance. */
export function keepFlash(p:TableProfile,result:GameStep,rng:Rng,careless:boolean,prior?:StationRound,action?:string) {
  const d=result.privateState;
  if(!d || !result.actions?.length || action===read || !canFlash(p))return;
  const h=hole(p,result);
  if(!h)return;
  if(prior && action && (d.flash==='read' || d.flash==='used')){
    if(playsFlash(prior,action))d.flash='used';
    h.piece.value=h.value;
    return;
  }
  if(h.piece.value!=='Back')return;
  const offer=action?d.flash==='deferred' || (action==='Set hands' && prior?.actions.includes(read)):
    careless && rng.fork('dealer-flash').next()<heat.signals.holeCard.flashChance;
  if(!offer)return;
  if(typeof d.offerCents==='number')d.flash='deferred';
  else {
    delete d.flash;
    result.actions=[...result.actions,read];
  }
}
