import cfg from '../../data/debt.json' with {type:'json'};
import economy from '../../data/economy.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import {createRng} from '../core/rng.ts';

export const minute=60*PlayClock.hz;
const {spot,juice,inTheRed,enforcers}=cfg;
export const spotCents=spot.amount*100, vigCents=Math.round(spotCents*spot.vig);
const tiers=Object.entries(enforcers.tiers).sort(([a],[b])=>Number(a)-Number(b));
export const agents=tiers.flatMap(([,ids])=>ids);
const cap=Number.MAX_SAFE_INTEGER;
export const interestPeriod=juice.everyMinutes*minute;
export interface Line {
  tick:number;
  kind:'spot'|'juice'|'repay'|'opening';
  cents:number;
  balance:number;
}
export interface Order {actor:string; from:number; due:number; tier:number}
export interface Ledger {
  owed:number;
  since?:number;
  interestAt?:number;
  spotAt:number;
  entries:Line[];
  order?:Order;
  sequence:number;
  rest:Record<string,number>;
  nerve:number;
  soak:number;
  wins:number;
  drinksAt:number;
  items:('spritzer'|'cigar'|'yuzu')[];
  compCents:number;
  hands:number;
  biggest:number;
  invited:boolean;
  unread:boolean;
  lastOpponent?:string;
}
export interface Guest {
  ledger?:Ledger;
  seed:string;
  ticks:number;
  balanceCents:number;
}
export function openBook():Ledger{
  return {owed:0,spotAt:0,entries:[],sequence:0,rest:{},nerve:100,soak:0,wins:0,
    drinksAt:0,items:[],compCents:0,hands:0,biggest:0,invited:false,unread:false};
}
const add=(a:number,b:number)=>Math.min(cap,a+b);
export const overdueAt=(b:Ledger)=>b.since===undefined?Infinity:add(b.since,inTheRed.unpaidMinutes*minute);
export function tier(b:Ledger,t:number){
  if(!b.owed || (b.owed<inTheRed.owedAtLeast*100 && t<overdueAt(b)))return 0;
  return Math.max(1,tiers.filter(([amount])=>b.owed>=Number(amount)*100).length);
}
export function riskWindow(level:number){
  const [lo,hi]=enforcers.everyMinutes as [number,number];
  return [lo,lo+Math.ceil((hi-lo)/Math.max(1,level))] as const;
}

/** A dated order survives reload, work and a locked salon. Increasing
 * pressure can shorten the existing wait. Never give time back for
 * crossing a boundary repeatedly. A win rests just that opponent. */
function schedule(seed:string,b:Ledger,t:number){
  const level=tier(b,t);
  if(!level){delete b.order;return;}
  if(b.order?.tier===level)return;
  const rng=createRng(seed).fork('collections').fork('visit:'+ ++b.sequence);
  const [lo,hi]=riskWindow(level);
  const due=Math.min(add(t,rng.int(lo,hi)*minute),b.order?.due??cap);
  const pool=tiers.slice(0,level).flatMap(([,ids])=>ids);
  const active=pool.filter(id=>(b.rest[id]??0)<=due);
  const specialists=tiers[level-1]![1].filter(id=>active.includes(id));
  const actor=active.length ? rng.pick([...active,...specialists,...specialists])
    : pool.sort((a,c)=>b.rest[a]!-b.rest[c]!)[0]!;
  b.order={actor,from:b.order?.from??t,due:Math.max(due,b.rest[actor]??0),tier:level};
}
function post(b:Ledger,tick:number,kind:Line['kind'],cents:number){
  if(!b.owed){
    b.since=tick;
    b.interestAt=add(tick,interestPeriod);
  }
  b.owed+=cents;
  // Do not append to an earlier receipt snapshot that may still be saving.
  b.entries=[...b.entries,{tick,kind,cents,balance:b.owed}];
  if(!b.owed){delete b.since;delete b.interestAt;}
}
/** Only used for a new, explicitly flagged playtest. This outstanding
 * amount does not credit the guest's purse or change the shoe stream. */
export function startBook(g:Guest,opening:string|null=null){
  if(g.ledger)return;
  const b=g.ledger=openBook();
  if(opening && /^\d{1,9}$/.test(opening) && Number(opening)>0){
    post(b,g.ticks,'opening',Number(opening)*100);
    schedule(g.seed,b,g.ticks);
  }
}
export function borrow(g:Guest){
  const b=g.ledger;
  if(!b || g.ticks<b.spotAt || g.balanceCents>cap-spotCents || b.owed>cap-spotCents-vigCents)return false;
  post(b,g.ticks,'spot',spotCents+vigCents);
  b.spotAt=add(g.ticks,spot.everyMinutes*minute);
  g.balanceCents+=spotCents;
  schedule(g.seed,b,g.ticks);
  return true;
}
export function repay(g:Guest,cents:number){
  const b=g.ledger;
  if(!b || !Number.isSafeInteger(cents) || cents<=0 || cents>b.owed || cents>g.balanceCents)return false;
  post(b,g.ticks,'repay',-cents);
  g.balanceCents-=cents;
  schedule(g.seed,b,g.ticks);
  return true;
}
export function finished(g:Guest,actor:string,won:boolean){
  const b=g.ledger!;
  b.lastOpponent=actor;
  if(won){b.wins++;b.rest[actor]=add(g.ticks,enforcers.cooldownAfterWinMinutes*minute);}
  delete b.order;
  schedule(g.seed,b,g.ticks);
}
/** Jumping the play clock is equivalent to stepping. Visit interest
 * boundaries and the age trigger in order, even for a tiny residual. */
export function advanceBook(g:Guest,to:number,onsen:boolean){
  const b=g.ledger;
  if(!b||to<=g.ticks)return;
  if(onsen && b.nerve<100){
    const units=b.soak+(to-g.ticks)*economy.onsenNervePerMinute;
    b.nerve=Math.min(100,b.nerve+Math.floor(units/minute));
    b.soak=b.nerve===100?0:units%minute;
  }
  if(!b.owed)return;
  const age=overdueAt(b);
  while(b.interestAt!==undefined && b.interestAt<=to){
    const at=b.interestAt;
    if(!b.order && age<at)schedule(g.seed,b,age);
    const cost=Math.min(cap-b.owed,Math.round(b.owed*juice.rate));
    if(!cost){
      const jumps=1+Math.floor((to-at)/interestPeriod);
      b.interestAt=add(at,jumps*interestPeriod);
      break;
    }
    post(b,at,'juice',cost);
    b.interestAt=add(at,interestPeriod);
    schedule(g.seed,b,at);
    if(at===cap)break;
  }
  if(!b.order && age<=to)schedule(g.seed,b,age);
}

/** Call once on an accepted guest settlement. A returned stake, the
 * purchase of chips, wages or a loan can never earn a host invitation. */
export function recordPlay(b:Ledger|undefined,stake:number,gross?:number){
  if(!b || gross===undefined)return;
  b.hands++;
  b.biggest=Math.max(b.biggest,gross-stake);
  if(!b.invited && b.biggest>=economy.inviteWin*100)b.invited=b.unread=true;
}
