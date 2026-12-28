import cfg from '../../data/battle.json' with {type:'json'};
import cast from '../../data/cast.json' with {type:'json'};
import debt from '../../data/debt.json' with {type:'json'};
import type {Rng} from '../core/rng.ts';
import {estimate,type Sight} from './equity.ts';
import type {Decision,Enforcer} from './types.ts';

export const actor=(foe:Enforcer)=>cast.cast.find(c=>c.id===foe)!;
const accurate=(rng:Rng)=>rng.fork('tell').next()<debt.battle.tellAccuracy;
const [small,large]=debt.battle.raises as [number,number];

/** Show the sleeve before touching the spare. Lefty can pass off a feint,
 * but a real swap uses up the only spare. Pick the discard without looking
 * at the replacement or any unrevealed cards. */
export function sleeve({hole,board}:Sight,rng:Rng){
  const value=(c:number)=>c%13+(board.some(b=>b%13===c%13)?13:0);
  const a=value(hole[0]!),b=value(hole[1]!);
  if(a===b || rng.fork('sleeve').next()>=cfg.palm.attempt)return {tell:false};
  return {tell:true,swap:accurate(rng)?(a<b?0:1):undefined};
}

export function plan(foe:Enforcer,known:Sight,room:number,rng:Rng,twitch=false):Decision {
  const style=actor(foe);
  const equity=estimate(known,rng.fork('lead'));
  const ahead=equity>.5,strong=equity>=cfg.ai.strong;
  const bluff=!ahead && room>=small && rng.fork('bluff').next()<style.bluffRate!;
  const raise=bluff || (room>=small && ahead && rng.fork('aggression').next()<style.aggression!);
  const big=room>=large && (foe==='knuckles'||strong||rng.fork('size').next()<style.aggression!);
  const move=!raise?'check':big?'raise20':'raise10';

  // One conditional reply, priced for either size on the same public
  // street. The Accountant demands more equity to match a larger stake.
  const reply=estimate(known,rng.fork('reply'));
  const threshold=style.callThreshold!,calls10=reply>=threshold;
  const calls20=reply>=threshold+(foe==='accountant'?cfg.ai.sizeRead:0);
  const truth=foe==='mudslide'?calls10:foe==='pinstripe'?bluff:foe==='knuckles'?strong:ahead;
  return {move,calls10,calls20,tell:foe==='lefty'?twitch:truth===accurate(rng)};
}
