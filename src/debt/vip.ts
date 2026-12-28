import economy from '../../data/economy.json' with {type:'json'};
import features from '../../data/flags.json' with {type:'json'};
import catalog from '../../data/floor-programs.json' with {type:'json'};
import staff from '../../data/resort-staff.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import type {StationLedger,WagerCommand} from '../games/station-ledger.ts';

type Guest={balanceCents:number;ledger?:{invited?:boolean}};
export type VipGuest=Guest & {wagers:StationLedger};
export const vipEnabled=(flags:readonly string[])=>flags.includes('vip')||features.flags.some(f=>f.id==='vip'&&f.enabled);
export const vipAllowed=(g:Guest)=>g.balanceCents>=economy.vipThreshold*100 || g.ledger?.invited===true;
export const vipNotice='VIP · Bring CB$ '+economy.vipThreshold.toLocaleString('en-US')+
  ' or net CB$ '+economy.inviteWin.toLocaleString('en-US')+' on one wager for Primrose’s invite.';

const vipProfile=(id:string)=>/^(salon-|vip-)/.test(id);
const tables=new Map(Object.entries(catalog.stations).filter(([,profiles])=>profiles.some(vipProfile)));
export const vipStation=(id:string)=>tables.has(id)||id==='vip-spring'||id==='cashier-vip'||id==='booth-vip';

/** A wager reserves only its own station and posted program. It never
 * opens the other rooms, services, or a fresh bet at this same table. */
export function vipVisitAllowed(g:VipGuest,station:string,profile?:string) {
  if(vipAllowed(g) || (!vipStation(station) && !(profile&&vipProfile(profile))))return true;
  const prior=g.wagers[station]?.round;
  return !!prior && prior.grossCents===undefined && (!profile || profile===prior.profileId)
    && !!tables.get(station)?.includes(prior.profileId);
}
export function vipWagerAllowed(g:VipGuest,cmd:WagerCommand) {
  if(vipAllowed(g) || (!vipStation(cmd.station) && !vipProfile(cmd.profileId)))return true;
  const r=g.wagers[cmd.station]?.round;
  return !!r && !!cmd.action && !cmd.spots && !cmd.sideBets && vipVisitAllowed(g,cmd.station,cmd.profileId)
    && r.id===cmd.sequence && r.step===cmd.step && r.actions.includes(cmd.action);
}

export type Booth='citrus'|'vip';
export function boothApproach(booth:Booth):[number,number] {
  return booth==='vip'?[-13.35,-11.25]:[-2.28,-14.75];
}

/** One route clock drives the visible actor and the ledger. The first
 * visit starts seated. Thereafter both end poses take two seconds. */
export function boothCycle({cheeseRoute:route,boothSeconds}:{
  cheeseRoute:{position:number[]}[];boothSeconds:number;
}) {
  const segments=route.slice(1).map(({position:[x,z]},i)=>{
    const [a,b]=route[i]!.position;
    return Math.hypot(x!-a!,z!-b!)/.8;
  });
  const leg=boothSeconds+segments.reduce((a,b)=>a+b,0);
  const transition=2;
  function phase(seconds:number) {
    const turn=Math.floor(seconds/leg),time=seconds%leg;
    const movement=time>=boothSeconds?'swagger':time>boothSeconds-transition?'stand-from-stool':
      turn>0 && time<transition?'sit-on-stool':undefined;
    return {turn,time,movement,reverse:turn%2===1};
  }
  return {segments,leg,transition,phase};
}
const schedule=boothCycle(staff);
export function cheeseBooth(ticks:number):Booth|undefined {
  const {movement,reverse}=schedule.phase(ticks/PlayClock.hz);
  return movement?undefined:reverse?'vip':'citrus';
}
export function ticksToCitrus(ticks:number) {
  const {turn,movement,reverse}=schedule.phase(ticks/PlayClock.hz);
  if(!reverse && !movement)return 0;
  const next=reverse?turn+1:movement==='sit-on-stool'?turn:turn+2;
  return Math.ceil((schedule.leg*next+schedule.transition)*PlayClock.hz)-ticks;
}
