import cfg from '../../data/heat.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import {createRng} from '../core/rng.ts';
import type {StationRound} from '../games/station-types.ts';

export const retainedSignals=6;
const minute=PlayClock.hz*60;
export type Signal=keyof typeof cfg.signals;
export type Warning='notice'|'watch'|'backoff'|'host';
export type Sample=[stake:number,count:number];
export type Visit=[place:string,tick:number];
export type Pit={
  hands:Sample[];
  tables:Visit[];
  passes:Visit[];
  vacancies:Visit[];
  history:{signal:Signal; tick:number; points:number}[];
  tipsAt?:number;
  timeOuts:number;
  warning?:Warning;
  custody?:{guards:number; started?:number; released?:boolean};
  bet?:{station:string; profile:string; cents:number};
  flat?:{profile:string; cents:number};
  turned?:{station:string; profile:string; sequence:number; heat:number; raised:boolean; entering:boolean};
  drop?:{station:string; age:number};
  checksAt?:number;
};
export interface Guest {
  seed:string;
  ticks:number;
  heat:number;
  coolingTicks:number;
  balanceCents:number;
  pit?:Pit;
}
export function pit(g:Guest):Pit {
  return g.pit??={hands:[],tables:[],passes:[],vacancies:[],history:[],timeOuts:0};
}

// Spearman's rho on average ranks. Equal bets and counts are common in a shoe.
function ranks(values:number[]){
  const sorted=values.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v),r:number[]=[];
  for(let i=0;i<sorted.length;){
    let j=i+1;
    while(j<sorted.length&&sorted[j]!.v===sorted[i]!.v)j++;
    for(let k=i;k<j;k++)r[sorted[k]!.i]=(i+j-sorted.length)/2;
    i=j;
  }
  return r;
}
export function rankCorrelation(hands:Sample[]){
  const stake=ranks(hands.map(h=>h[0])),count=ranks(hands.map(h=>h[1]));
  let xy=0,xx=0,yy=0;
  for(let i=0;i<hands.length;i++){
    const x=stake[i]!,y=count[i]!;
    xy+=x*y;xx+=x*x;yy+=y*y;
  }
  return xx&&yy?xy/Math.sqrt(xx*yy):0;
}
export function followsCount(g:Guest,main:number,trueCount:number){
  const {window,minCorrelation,minSpread}=cfg.signals.betTracksCount;
  const history=pit(g).hands;
  history.push([main,trueCount]);
  if(history.length>window)history.shift();
  if(history.length<window)return false;
  const amounts=history.map(([v])=>v);
  return Math.max(...amounts)>=Math.min(...amounts)*minSpread && rankCorrelation(history)>=minCorrelation;
}

// Exactly one trial at the guest's committed settlement. No RNG from a game,
// progressive threshold, NPC, or ticket generator enters this stream.
export function luckyReceipt(seed:string,station:string,game:string,receipt:Pick<StationRound,'id'|'grossCents'|'stakeCents'>){
  const {minMultiple,chance}=cfg.signals.luck;
  if(game==='poker-room'||station.startsWith('npc-')||receipt.grossCents===undefined||receipt.stakeCents<=0||
    receipt.grossCents<receipt.stakeCents*minMultiple)return false;
  return createRng(seed).fork('luck').fork(station).fork('round:'+receipt.id).next()<chance;
}
export function visitTable(g:Guest,id:string){
  const p=pit(g),{minutes,tables}=cfg.signals.tableHopping;
  p.tables=p.tables.filter(([,tick])=>g.ticks-tick<=minutes*minute);
  const distinct=!p.tables.some(([s])=>s===id);
  p.tables=p.tables.filter(([s])=>s!==id);
  p.tables.push([id,g.ticks]);
  return distinct && p.tables.length>=tables;
}
export function passBank(g:Guest,id:string){
  const p=pit(g),{minutes,passes}=cfg.signals.slotScouting;
  p.passes=p.passes.filter(([,tick])=>g.ticks-tick<=minutes*minute);
  const count=p.passes.filter(([s])=>s===id).length;
  if(count>=passes-1)p.passes.splice(p.passes.findIndex(([s])=>s===id),1);
  p.passes.push([id,g.ticks]);
  return count+1>=passes;
}

const levels=cfg.thresholds;
export function compsAllowed(g:Guest){
  return !g.pit?.custody && g.heat<levels.watched;
}
export const tableComp='Order citrus tea';
export function warningAt(heat:number,slot=false):Warning|undefined {
  return heat>=levels.backedOff?(slot?'host':'backoff'):heat>=levels.watched?'watch':heat>=levels.noticed?'notice':undefined;
}
export function startSurround(g:Guest){
  const p=pit(g);
  if(p.custody)return;
  const {minGuards,maxGuards}=cfg.scene;
  p.warning=undefined;p.timeOuts++;
  p.custody={guards:createRng(g.seed).fork('escort:'+p.timeOuts).int(minGuards,maxGuards)};
}
export function observe(g:Guest,signal:Signal,slot=false){
  const p=pit(g);
  if(p.custody)return;
  const before=g.heat,rule=cfg.signals[signal];
  g.heat=Math.min(levels.surround,before+('heat' in rule?rule.heat:rule.heatPerPass));
  g.coolingTicks=0;
  p.history.unshift({signal,tick:g.ticks,points:g.heat-before});
  p.history.length=Math.min(p.history.length,retainedSignals);
  if(g.heat===levels.surround)startSurround(g);
  else if(warningAt(before,slot)!==warningAt(g.heat,slot))p.warning=warningAt(g.heat,slot);
}
// A house ticket can settle during a shift. If play has cooled the
// guest past the threshold before they return, do not serve stale terms.
export function reconcileTerms(g:Guest){
  const p=g.pit;
  if(!p || p.custody)return;
  if(g.heat<levels.backedOff)p.flat=undefined;
  if(p.warning && p.warning!==warningAt(g.heat,p.warning==='host'))p.warning=undefined;
}
export function cool(g:Guest,points:number){
  if(g.pit?.custody)return;
  g.heat=Math.max(0,g.heat-points);
  if(!g.heat)g.coolingTicks=0;
  reconcileTerms(g);
}
export function tipWait(g:Guest){
  const last=g.pit?.tipsAt;
  return last===undefined?0:Math.max(0,last+cfg.cooling.tipEveryMinutes*minute-g.ticks);
}
export function tip(g:Guest){
  const cost=cfg.cooling.tipCost*100;
  if(!g.heat||tipWait(g)||g.balanceCents<cost||g.pit?.custody||g.pit?.warning)return false;
  g.balanceCents-=cost;pit(g).tipsAt=g.ticks;cool(g,cfg.cooling.tip);
  return true;
}

export function custodyAt(g:Guest){
  const p=g.pit,order=p?.custody;
  if(!p||!order)return;
  const {surroundTicks,escortTicks,releaseTicks}=cfg.scene;
  const {firstMinutes,stepMinutes}=cfg.timeOut;
  const duration=(firstMinutes+(p.timeOuts-1)*stepMinutes)*minute;
  const elapsed=order.started===undefined?0:Math.max(0,g.ticks-order.started);
  if(order.released)return {phase:'release',elapsed,duration:releaseTicks,remaining:0} as const;
  if(elapsed<surroundTicks)return {phase:'surround',elapsed,duration:surroundTicks,remaining:duration} as const;
  const escort=elapsed-surroundTicks;
  if(escort<escortTicks)return {phase:'escort',elapsed:escort,duration:escortTicks,remaining:duration} as const;
  const served=escort-escortTicks;
  return {phase:'room',elapsed:served,duration,remaining:Math.max(0,duration-served)} as const;
}
/** Only the room can charge a skip. Staging on a detached save keeps a failed
 * charge or release from freeing the guest or spending twice. */
export function release(g:Guest,skip:boolean){
  const state=custodyAt(g),p=g.pit;
  if(!p?.custody||state?.phase!=='room'||(state.remaining>0&&!skip))return false;
  const price=state.remaining?cfg.timeOut.skipCost*100:0;
  if(g.balanceCents<price)return false;
  g.balanceCents-=price;
  g.heat=cfg.timeOut.heatAfter;g.coolingTicks=0;
  p.flat=undefined;p.turned=undefined;p.drop=undefined;
  p.custody={guards:p.custody.guards,started:g.ticks,released:true};
  return true;
}
