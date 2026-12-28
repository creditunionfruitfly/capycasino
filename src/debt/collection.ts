import cfg from '../../data/battle.json' with {type:'json'};
import {enforcers,playBattle,startBattle,validBattle,type Battle,type BattleAction,type Enforcer} from '../battle/engine.ts';
import {PlayerRun,pendingWagers,type SaveData} from '../core/player-run.ts';
import type {WagerCommand} from '../games/station-ledger.ts';
import {finished,type Ledger} from './ledger.ts';
import {quietArea} from './quiet-area.ts';

/** A challenge stays tied to its dated order until a single final write
 * transfers Nerve, inventory, streak and collection to the guest book. */
export interface Collection {visit:number; game?:Battle}
export const pokerFaceFor=(b:Ledger)=>Math.min(cfg.pokerFace.max,b.wins*cfg.pokerFace.step);
const seed=(g:SaveData)=>g.seed+':collection:'+g.ledger!.sequence;
function stock({items}:Ledger){
  return {spritzer:+items.includes('spritzer'),cigar:+items.includes('cigar'),yuzu:+items.includes('yuzu')};
}
export function dueActor(g:SaveData){
  const o=g.ledger?.order;
  return o && g.ticks>=o.due ? enforcers.find(k=>k===o.actor) : undefined;
}
export function underway(g:SaveData,station?:string){
  const hand=station&&g.wagers[station]?.round;
  return !!hand&&hand.grossCents===undefined&&!hand.actions.includes('Next hand');
}
// The clock enters the next tick just after station-play.step(). On that
// boundary, and immediately after reload, a receipt can already be due even
// though the station has not started its write. Drain every such receipt.
function maturing(g:SaveData){
  return pendingWagers(g.wagers).some(({dueTick,actions})=>dueTick!==undefined && dueTick<=g.ticks &&
    (actions.includes('Reveal')||actions.includes('Redeem')));
}
export function meeting(g:SaveData,x:number,z:number,station?:string){
  const foe=dueActor(g);
  if(!foe||g.pit?.warning||g.pit?.custody||g.cashOut||quietArea(x,z)||(!g.collection&&maturing(g)))return;
  return {foe,wait:underway(g,station)};
}
export function mayContinue(g:SaveData,cmd:WagerCommand){
  if(g.collection)return false;
  if(!dueActor(g))return true;
  // Protect an open contract and automatic redemptions. Do not add
  // optional new bets to a working craps layout to postpone a visit.
  return !!cmd.action && cmd.action!=='Next hand' && !cmd.action.endsWith(' and roll') && !cmd.spots?.length;
}
export function approach(g:SaveData,foe:Enforcer){
  if(!g.ledger||g.collection||maturing(g)||dueActor(g)!==foe||g.pit?.warning||g.pit?.custody||g.cashOut)return false;
  g.collection={visit:g.ledger.sequence};
  return true;
}
export function deal(g:SaveData,visit:number){
  const b=g.ledger,c=g.collection,foe=dueActor(g);
  if(!b||!foe||!c||c.visit!==visit||c.game)return false;
  const game=startBattle(seed(g),foe,b.nerve,pokerFaceFor(b),stock(b));
  g.collection={visit,game};
  return true;
}
export function act(g:SaveData,visit:number,step:number,move:BattleAction){
  const c=g.collection;
  if(!c?.game||c.visit!==visit||step!==c.game.history.length)return false;
  const game=playBattle(c.game,move);
  if(!game)return false;
  g.collection={visit,game};
  return true;
}
export function settle(g:SaveData,visit:number){
  const b=g.ledger,c=g.collection,game=c?.game;
  if(!b||!c||c.visit!==visit||!game?.outcome||!validCollection(g,c))return false;
  const result=new PlayerRun(g);
  result.finishBattle(game.outcome);
  g.balanceCents=result.data.balanceCents;
  g.consecutiveLosses=result.data.consecutiveLosses;
  b.items=b.items.filter(k=>game.items[k]>0);
  b.nerve=game.nerve;
  if(b.nerve===cfg.maxNerve)b.soak=0;
  b.hands+=game.hand-Number(game.last?.reason==='exhausted');
  finished(g,game.foe,game.outcome==='win');
  delete g.collection;
  return true;
}

export function validCollection(g:SaveData,raw:unknown):raw is Collection {
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!g.name||g.cashOut||g.pit?.warning||g.pit?.custody)return false;
  const b=g.ledger,c=raw as Collection,foe=dueActor(g);
  if(!foe||!b||c.visit!==b.sequence)return false;
  const f=c.game;
  if(f===undefined)return true;
  if(!validBattle(f)||f.seed!==seed(g)||f.foe!==foe)return false;
  const {nerve,pokerFace,items}=f.initial,left=stock(b);
  return nerve===b.nerve && Math.abs(pokerFace-pokerFaceFor(b))<1e-9 && items.spritzer===left.spritzer
    && items.cigar===left.cigar && items.yuzu===left.yuzu;
}
