import cfg from '../../data/floor-sessions.json' with {type:'json'};
import {cabinetRest,cabinetStake,npcSeats,satAtCabinet} from '../heat/banks.ts';
import {wagerTransition,type StationLedger} from './station-ledger.ts';
import type {GameAdapter,JsonObject,StationRound,StationState,TableProfile} from './station-types.ts';

export type NpcResolver=(station:string,tick:number,pinned?:string)=>{profile:TableProfile,adapter:GameAdapter}|undefined;
const scheduleKey='floor-traffic';
export function npcTurnDue(wagers:StationLedger,ticks:number){
  const scheduled=wagers[scheduleKey]?.memory.nextTick;
  return typeof scheduled==='number'?scheduled<=ticks:ticks>=cfg.npcTurnTicks;
}
// Finish a neighboring reservation before another guest deals from this physical shoe.
export function finishNpcShoe(seed:string,wagers:StationLedger,station:string,ticks:number,resolve:NpcResolver):StationLedger {
  const id='npc-'+station,npc=wagers[id],hand=npc?.round;
  if(!hand || hand.grossCents!==undefined || !hand.actions.includes('Stand') || npc?.memory.shoeKey!==hand.profileId)return wagers;
  const actor=resolve(station,ticks,hand.profileId);
  if(!actor || actor.profile.id!==hand.profileId)throw Error('The dealer is finishing the previous hand.');
  const physical=wagers[station],meta={...wagers[scheduleKey]?.memory};
  const result=wagerTransition(seed,npcWallet(wagers,station),wagers,{station:id,profileId:hand.profileId,
    sequence:hand.id,step:hand.step,stakeCents:hand.stakeCents,bet:hand.bet,action:'Stand'},actor.profile,actor.adapter);
  // A pre-upgrade save can already have a different guest shoe. Finish the NPC from its
  // reserved deck while preserving any subsequent guest draws or complete reshuffles.
  const same=physical?.memory.shoeKey===npc.memory.shoeKey && JSON.stringify(physical.memory.shoe)===JSON.stringify(npc.memory.shoe);
  const next:StationLedger={...result.wagers,[scheduleKey]:{sequence:0,memory:{...meta,[id]:result.balanceCents}}};
  if(!physical || same)next[station]={...physical,sequence:physical?.sequence??0,memory:result.wagers[id]!.memory};
  return next;
}
export function npcRound(seed:string,wagers:StationLedger,ticks:number,playerStation:string|undefined,resolve:NpcResolver,watching=false):{wagers:StationLedger;event?:{station:string;seat:number;round:StationRound;tick:number}}|undefined {
  if(!npcTurnDue(wagers,ticks))return;
  const meta={...wagers[scheduleKey]?.memory};
  // An older save starts traffic at its current play tick. Only actual queued turns are replayed.
  const tick=Number(meta.nextTick??(ticks-ticks%cfg.npcTurnTicks));
  const seats=npcSeats(watching),turn=Number(meta.turn??0),seat=seats[turn%seats.length]!;
  const id='npc-'+seat.station,old=wagers[id],guest=wagers[seat.station];
  const pending=old?.round?.grossCents===undefined?old?.round:undefined;
  meta.nextTick=tick+cfg.npcTurnTicks;meta.turn=turn+1;
  const pass={...wagers,[scheduleKey]:{sequence:0,memory:meta}};
  const actor=resolve(seat.station,tick,pending?.profileId);
  const occupied=playerStation===seat.station;
  if(!actor || (guest?.round && guest.round.grossCents===undefined))return {wagers:pass};
  if(watching && !pending && seat.station.startsWith('bank-') && cabinetRest(meta,seat.station,tick,occupied))return {wagers:pass};
  // A seated guest may have to wait for the old hand to clear before the
  // pit admits a fresh shoe. Never open a new NPC hand across their seat.
  if(occupied && !(watching && pending))return {wagers:pass};
  const {profile,adapter}=actor;
  if(pending && old?.memory.shoeKey===pending.profileId && pending.actions.includes('Stand')){
    const next=finishNpcShoe(seed,pass,seat.station,tick,resolve);
    return {wagers:next,event:{station:seat.station,seat:seat.seat,round:next[id]!.round!,tick}};
  }
  const budget=Number(meta[id]??cfg.npcBankrollCents);
  if(!pending && budget<profile.minCents)return {wagers:pass};
  const action=pending && ['Reveal','Stand','Draw','Roll','Check','Call','Play','House way','Let ride','Surrender','Fold'].find(a=>pending.actions.includes(a));
  if(pending && (!action || Number(pending.privateState.dueTick??0)>tick))return {wagers:pass};
  const round=old?.round;
  // Preserve the cabinet's own fruit state across players. Its player-facing receipt and the
  // NPC's separate bankroll/command ID are independent. Use the same floor meters in either case.
  const working={...wagers,[id]:{...old,sequence:old?.sequence??0,memory:{...guest?.memory}}};
  const cmd={station:id,profileId:profile.id!,sequence:old?.sequence??0,step:round?.step??0,
    bet:pending?.bet??profile.bets[0]!,stakeCents:pending?.stakeCents??(watching?cabinetStake(profile,budget):profile.minCents),action:action||undefined};
  const withClock=(s:StationState)=>Object.assign(s,{tick,runSeed:seed,selection:[]});
  const timed:GameAdapter={
    start:(p,b,c,r,s)=>adapter.start(p,b,c,r,withClock(s)),
    act:adapter.act?(p,h,a,r,s)=>adapter.act!(p,h,a,r,withClock(s)):undefined,
  };
  const next=wagerTransition(seed,budget,working,cmd,profile,timed);
  meta[id]=next.balanceCents;
  if(watching)satAtCabinet(meta,seat.station,next.round.profileId,tick);
  const cabinet={...guest,sequence:guest?.sequence??0,memory:next.wagers[id]!.memory};
  return {wagers:{...next.wagers,[seat.station]:cabinet,[scheduleKey]:{sequence:0,memory:meta}},
    event:{station:seat.station,seat:seat.seat,round:next.round,tick}};
}

export function npcWallet(wagers:StationLedger,station:string) {
  const meta:JsonObject=wagers[scheduleKey]?.memory??{};
  return Number(meta['npc-'+station]??cfg.npcBankrollCents);
}
