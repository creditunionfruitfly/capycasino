import cfg from '../../data/heat.json' with {type:'json'};
import type {SaveData} from '../core/player-run.ts';
import type {ResolvedProfile} from '../games/floor-catalog.ts';
import {finishNpcShoe,type NpcResolver} from '../games/npc-rounds.ts';
import {wagerTransition,type WagerCommand} from '../games/station-ledger.ts';
import type {GameAdapter,TableProfile} from '../games/station-types.ts';
import {cabinetRest,readMeters,swoop} from './banks.ts';
import {cardSignals,shoeRead,turnedBack,type CardPolicy} from './cards.ts';
import {compsAllowed,tableComp,followsCount,luckyReceipt,observe,pit,tip,visitTable} from './watch.ts';

export interface Seat {
  station:string; profile:ResolvedProfile; table:boolean; dealer?:string; played:boolean;
}
export const reels=(p:TableProfile)=>cfg.reelGames.includes(p.gameId);
const house=(p:TableProfile)=>p.gameId!=='poker-room';
const levels=cfg.thresholds;
const wong=cfg.signals.wonging;

export function takeSeat(g:SaveData,s:Seat,seen:number){
  const {station,profile}=s;
  if(!house(profile) || g.pit?.custody)return false;
  const state=pit(g),slots=reels(profile);
  const shoe=shoeRead(g.wagers,station,profile,g.ticks);
  if(seen>=wong.watchRounds && shoe && shoe.trueCount>=wong.sitAtTrueCount)observe(g,'wonging');
  if(s.table && visitTable(g,station))observe(g,'tableHopping');
  if(slots && swoop(g,g.wagers,station,profile))observe(g,'swoop',true);
  const traffic=g.wagers['floor-traffic'];
  if(slots && traffic){
    // Even a visit shorter than the NPC turn cycle interrupts the old
    // session. Never count our own exit as a gambler walking away.
    const memory={...traffic.memory};
    cabinetRest(memory,station,g.ticks,true);
    g.wagers={...g.wagers,'floor-traffic':{...traffic,memory}};
  }
  if(!state.custody && g.heat>=levels.backedOff){
    if(slots)state.warning='host';
    else if(state.flat?.profile!==profile.id)state.warning='backoff';
  }
  return true;
}
export function standUp(g:SaveData,s:Seat){
  const state=g.pit;
  if(!state || state.custody)return false;
  if(state.drop?.station===s.station)observe(g,'wonging');
  state.drop=state.flat=state.turned=undefined;
  return true;
}

export function flatOffer(g:SaveData,seat:Seat){
  const {profile,station}=seat;
  if(!house(profile)||reels(profile))return;
  const bet=g.pit?.bet;
  const prior=bet?.station===station && bet.profile===profile.id?bet.cents:0;
  const fits=prior>=profile.minCents && prior<=profile.maxCents &&
    (prior-profile.minCents)%profile.stepCents===0 && prior<=g.balanceCents;
  const amount=fits?prior:profile.minCents;
  return amount<=g.balanceCents?amount:undefined;
}
export function warningReply(g:SaveData,seat:Seat|undefined,reply:'leave'|'flat'|'continue'){
  const p=g.pit;
  if(!p?.warning || p.custody)return false;
  // A delayed house ticket can settle during poker. The player can
  // acknowledge the floor warning without abandoning that pot.
  if(reply==='flat'){
    const cents=seat && flatOffer(g,seat);
    if(!seat || p.warning!=='backoff' || !cents)return false;
    p.flat={profile:seat.profile.id,cents};
  }else if(reply==='continue' && seat && house(seat.profile) && (p.warning==='backoff'||p.warning==='host'))return false;
  p.warning=undefined;
  return true;
}

export type Service='tip'|'turn'|'inspect';
export function service(g:SaveData,s:Seat,request:Service) {
  const {station,profile}=s;
  if(!house(profile) || g.pit?.custody || g.pit?.warning)return;
  if(request==='tip')return s.table && tip(g)?{tipped:true}:undefined;
  if(request==='inspect'){
    const meters=readMeters(g.wagers,station,profile);
    if(!meters.length)return;
    observe(g,'slotScouting',reels(profile));
    return {meters};
  }
  const heat=Math.min(levels.surround,g.heat+cfg.signals.edgeSortRequest.heat);
  const policy={heat,raised:heat>=levels.watched,entering:!s.played};
  const back=turnedBack(g.seed,g.wagers,station,profile,policy);
  if(!back)return;
  const sequence=g.wagers[station]?.sequence??0;
  pit(g).turned={station,profile:profile.id,sequence,...policy};
  observe(g,'edgeSortRequest');
  return {back};
}

function amount(cmd:WagerCommand){
  return cmd.stakeCents+Object.values(cmd.sideBets??{}).reduce((sum,x)=>sum+x,0);
}

function opening(g:SaveData,cmd:WagerCommand,p:TableProfile,s?:Seat):CardPolicy {
  const state=pit(g),cents=amount(cmd),last=state.bet;
  if(state.custody||state.warning)throw Error('Please speak with the pit first.');
  if(g.heat>=levels.backedOff){
    if(reels(p))throw Error('Primrose has closed this bank to you for now.');
    if(state.flat?.profile!==cmd.profileId || state.flat.cents!==cents)
      throw Error('Only the agreed flat stake is available. Check Heat for the amount.');
  }
  const same=last?.station===cmd.station && last.profile===cmd.profileId;
  const turn=state.turned;
  const quote=turn?.station===cmd.station && turn.sequence===cmd.sequence && turn.profile===cmd.profileId;
  const policy:CardPolicy=quote?{heat:turn.heat,entering:turn.entering,raised:turn.raised}:
    {heat:g.heat,entering:!s?.played,raised:same && cents>last.cents};
  policy.careless=!!s?.dealer && cfg.carelessDealers.includes(s.dealer);
  if(shoeRead(g.wagers,cmd.station,p,g.ticks,policy)?.locked)throw Error('The dealer is finishing a hand. Wait for the shuffle.');
  if(same && s?.table && g.heat>=levels.noticed && cents>=last.cents*cfg.countermeasures.checksRaise)state.checksAt=g.ticks;
  state.bet={station:cmd.station,profile:cmd.profileId,cents};
  state.turned=undefined;
  return policy;
}

/** Apply only to a detached candidate. Quote the exposed information at
 * commitment, then let the regular ledger draw exactly once. Decisions
 * and redemptions always finish with their original cards and terms. */
export function watchedWager(g:SaveData,cmd:WagerCommand,p:TableProfile,adapter:GameAdapter,resolve:NpcResolver,seat?:Seat){
  const {station,action}=cmd;
  // An order may already be visible on a saved hand. Enforce the same
  // cutoff at acceptance without removing any legitimate play or receipt.
  if(action===tableComp && !compsAllowed(g))throw Error('Complimentary service is on hold while you are watched.');
  const current=seat?.station===station && seat.profile.id===cmd.profileId?seat:undefined;
  const neighbor=g.wagers['npc-'+station]?.round;
  if(!action && p.gameId==='casino-war' && neighbor && neighbor.grossCents===undefined)
    throw Error('The dealer is finishing the tie. Wait for the next hand.');
  const policy=!action && house(p)?opening(g,cmd,p,current):undefined;
  if(cmd.spots && action && g.heat>=levels.backedOff && cmd.stakeCents!==g.pit?.flat?.cents)
    throw Error('Keep new chips at the flat stake or roll the existing bets.');
  const prior=action?g.wagers:finishNpcShoe(g.seed,g.wagers,station,g.ticks,resolve);
  const before=shoeRead(prior,station,p,g.ticks,policy);
  const decisions=cardSignals(p,prior[station],action);
  const result=wagerTransition(g.seed,g.balanceCents,prior,cmd,p,adapter,g.ticks,policy);
  g.wagers=result.wagers;g.balanceCents=result.balanceCents;
  if(!house(p))return result.round;
  if(before && !action && followsCount(g,cmd.stakeCents,before.trueCount))observe(g,'betTracksCount');
  if(decisions.indexPlay)observe(g,'indexPlay');
  if(decisions.holeCard)observe(g,'holeCard');
  if(before && current){
    const now=shoeRead(g.wagers,station,p,g.ticks);
    const state=pit(g);
    if(now && before.trueCount>wong.leaveAtTrueCount && now.trueCount<=wong.leaveAtTrueCount)
      state.drop={station,age:0};
    else if(state.drop?.station===station && result.round.grossCents!==undefined && ++state.drop.age>wong.leaveRounds)
      state.drop=undefined;
  }
  if(luckyReceipt(g.seed,station,p.gameId,result.round))observe(g,'luck',reels(seat?.profile??p));
  return result.round;
}
