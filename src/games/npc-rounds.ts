import cfg from '../../data/floor-sessions.json' with {type:'json'};
import {wagerTransition,type StationLedger} from './station-ledger.ts';
import type {GameAdapter,JsonObject,StationRound,StationState,TableProfile} from './station-types.ts';

export type NpcResolver=(station:string,tick:number,pinned?:string)=>{profile:TableProfile,adapter:GameAdapter}|undefined;
const scheduleKey='floor-traffic';
export function npcTurnDue(wagers:StationLedger,ticks:number){
  const scheduled=wagers[scheduleKey]?.memory.nextTick;
  return typeof scheduled==='number'?scheduled<=ticks:ticks>=cfg.npcTurnTicks;
}
export function npcRound(seed:string,wagers:StationLedger,ticks:number,playerStation:string|undefined,resolve:NpcResolver):{wagers:StationLedger;event?:{station:string;seat:number;round:StationRound;tick:number}}|undefined {
  if(!npcTurnDue(wagers,ticks))return;
  const meta={...wagers[scheduleKey]?.memory};
  // An older save starts traffic at its current play tick. Only actual queued turns are replayed.
  const tick=Number(meta.nextTick??(ticks-ticks%cfg.npcTurnTicks));
  const turn=Number(meta.turn??0),seat=cfg.npcSeats[turn%cfg.npcSeats.length]!;
  const id='npc-'+seat.station,old=wagers[id],guest=wagers[seat.station];
  const pending=old?.round?.grossCents===undefined?old?.round:undefined;
  meta.nextTick=tick+cfg.npcTurnTicks;meta.turn=turn+1;
  const pass={...wagers,[scheduleKey]:{sequence:0,memory:meta}};
  const actor=resolve(seat.station,tick,pending?.profileId);
  if(!actor || playerStation===seat.station || (guest?.round && guest.round.grossCents===undefined))return {wagers:pass};
  const {profile,adapter}=actor;
  const budget=Number(meta[id]??cfg.npcBankrollCents);
  if(!pending && budget<profile.minCents)return {wagers:pass};
  const action=pending && ['Reveal','Stand','Draw','Roll','Check','Call','Play','House way','Let ride','Surrender','Fold'].find(a=>pending.actions.includes(a));
  if(pending && (!action || Number(pending.privateState.dueTick??0)>tick))return {wagers:pass};
  const round=old?.round;
  // Preserve the cabinet's own fruit state across players. Its player-facing receipt and the
  // NPC's separate bankroll/command ID are independent. Use the same floor meters in either case.
  const working={...wagers,[id]:{...old,sequence:old?.sequence??0,memory:{...guest?.memory}}};
  const cmd={station:id,profileId:profile.id!,sequence:old?.sequence??0,step:round?.step??0,
    bet:pending?.bet??profile.bets[0]!,stakeCents:pending?.stakeCents??profile.minCents,action:action||undefined};
  const withClock=(s:StationState)=>Object.assign(s,{tick,runSeed:seed,selection:[]});
  const timed:GameAdapter={
    start:(p,b,c,r,s)=>adapter.start(p,b,c,r,withClock(s)),
    act:adapter.act?(p,h,a,r,s)=>adapter.act!(p,h,a,r,withClock(s)):undefined,
  };
  const next=wagerTransition(seed,budget,working,cmd,profile,timed);
  meta[id]=next.balanceCents;
  const cabinet={...guest,sequence:guest?.sequence??0,memory:next.wagers[id]!.memory};
  return {wagers:{...next.wagers,[seat.station]:cabinet,[scheduleKey]:{sequence:0,memory:meta}},
    event:{station:seat.station,seat:seat.seat,round:next.round,tick}};
}

export function npcWallet(wagers:StationLedger,station:string) {
  const meta:JsonObject=wagers[scheduleKey]?.memory??{};
  return Number(meta['npc-'+station]??cfg.npcBankrollCents);
}
