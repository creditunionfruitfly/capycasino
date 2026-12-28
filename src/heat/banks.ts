import cfg from '../../data/heat.json' with {type:'json'};
import sessions from '../../data/floor-sessions.json' with {type:'json'};
import machines from '../../data/machine-rules.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import type {StationLedger} from '../games/station-ledger.ts';
import type {JsonObject,TableProfile} from '../games/station-types.ts';
import {pit,type Guest} from './watch.ts';

const {meters}=machines;
const traffic=cfg.traffic;
const watchedSeats=[...sessions.npcSeats,...traffic.watchSeats];
export const npcSeats=(enabled:boolean)=>enabled?watchedSeats:sessions.npcSeats;
const hasLocalTarget=(profile:string)=>profile==='lily-pad-link'||profile==='yuzu-collector';
const since=(id:string)=>'playing/'+id;
const vacancy=(id:string)=>'left/'+id;

/** Only a completed NPC session can open a window. A guest displacing a
 * gambler, seat selection, a stale receipt or a reload never opens one. */
export function cabinetRest(meta:JsonObject,id:string,tick:number,occupied:boolean){
  const start=meta[since(id)],left=meta[vacancy(id)];
  if(occupied){
    delete meta[since(id)];
    return true;
  }
  if(typeof left==='number')return tick-left<traffic.vacancySeconds*PlayClock.hz;
  if(typeof start==='number' && tick-start>=traffic.machineSessionSeconds*PlayClock.hz){
    meta[vacancy(id)]=tick;
    delete meta[since(id)];
    return true;
  }
  return false;
}
export function cabinetStake(profile:TableProfile,budget:number){
  const usual=profile.id==='yuzu-collector'?meters.collector.fruitCostCents:
    profile.id==='lily-pad-link'?profile.maxCents:profile.minCents;
  return budget>=usual?usual:profile.minCents;
}
export function satAtCabinet(meta:JsonObject,id:string,profile:string,tick:number){
  if(!hasLocalTarget(profile))return;
  delete meta[vacancy(id)];
  meta[since(id)]??=tick;
}
export function cabinetEmpty(ledger:StationLedger,id:string) {
  return typeof ledger['floor-traffic']?.memory[vacancy(id)]==='number';
}

// These are the public meter faces. Secret hit thresholds and future
// harvests are deliberately absent from both the view and the detector.
export function readMeters(wagers:StationLedger,id:string,p:TableProfile) {
  const shared=wagers['floor-meters']?.memory??{};
  const readings:{label:string; value:number; limit?:number; fruit?:boolean}[]=[];
  if(p.sideBets?.Progressive)readings.push({label:'Stud progressive',
    value:Number(shared.studProgressiveCents??sessions.studProgressive.resetCents)});
  if(!cfg.reelGames.includes(p.gameId))return readings;
  if(p.id==='lily-pad-link'){
    for(const key of ['minor','major'] as const){
      const {resetCents,maxIncrement}=meters[key];
      readings.push({label:'Lily '+key,value:resetCents+Number(shared[key]??0),limit:resetCents+maxIncrement});
    }
  }
  if(p.id==='yuzu-collector')readings.push({label:'Orchard',value:Number(wagers[id]?.memory.fruit??0),
    limit:meters.collector.trigger,fruit:true});
  readings.push({label:'Grand Capybara',value:Number(shared.grandCents??meters.grandResetCents)});
  return readings;
}
export function swoop(g:Guest,wagers:StationLedger,id:string,p:TableProfile){
  const {secondsAfterLeave,ceilingWithin,persistenceFull}=cfg.signals.swoop;
  const left=wagers['floor-traffic']?.memory[vacancy(id)];
  if(!hasLocalTarget(p.id??'') || typeof left!=='number' || left>g.ticks ||
    g.ticks-left>secondsAfterLeave*PlayClock.hz || wagers['npc-'+id]?.round?.profileId!==p.id)return false;
  const state=pit(g);
  if(state.vacancies.some(([station,tick])=>station===id&&tick===left))return false;
  state.vacancies=state.vacancies.filter(([station,tick])=>station!==id&&g.ticks-tick<=secondsAfterLeave*PlayClock.hz);
  state.vacancies.push([id,left]);
  return readMeters(wagers,id,p).some(r=>r.limit!==undefined && r.value>=r.limit*(r.fruit?persistenceFull:1-ceilingWithin));
}

interface Site {id:string; seats:{exit:[number,number]}[]}
interface Aisle {id:string; z:number; left:number; right:number}
/** Measure progress along one cabinet face. A single uninterrupted traverse
 * counts once, even on long banks. On a reversal start over from the apex. */
export function bankWalk(cabinets:Site[]){
  const {aisleM,passM}=cfg.signals.slotScouting;
  const rows=new Map<string,Aisle>();
  for(const s of cabinets)for(const {exit:[x,z]} of s.seats){
    const id=s.id.replace(/-\d+$/,''),key=id+'/'+z.toFixed(1);
    const row=rows.get(key)??{id,z,left:x,right:x};
    row.left=Math.min(row.left,x);row.right=Math.max(row.right,x);
    rows.set(key,row);
  }
  let current:Aisle|undefined,origin=0,last=0,direction=0,peak=0,reported=false;
  return (x?:number,z?:number)=>{
    if(x===undefined||z===undefined){current=undefined;return;}
    let selected:Aisle|undefined,near=aisleM;
    for(const row of rows.values()){
      const d=Math.abs(row.z-z);
      if(d<=near && x>=row.left-aisleM && x<=row.right+aisleM){
        selected=row;near=d;
      }
    }
    if(!selected){current=undefined;return;}
    if(current!==selected || Math.abs(last-x)>aisleM){
      current=selected;origin=peak=last=x;reported=false;direction=0;
      return;
    }
    last=x;
    if(!direction)direction=Math.sign(x-origin);
    if((x-peak)*direction>=0)peak=x;
    else if(Math.abs(x-peak)>=passM/4){origin=peak;peak=x;direction=-direction;reported=false;}
    if(!reported && Math.abs(x-origin)>=passM){
      reported=true;
      return current.id;
    }
  };
}
