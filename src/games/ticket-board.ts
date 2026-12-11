import {createRng} from '../core/rng.ts';
import type {Rng} from '../core/rng.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};

export type BookProgram='swim-race'|'grass-bowl'|'water-polo';
export function marketFor(profileId:string):BookProgram {
  const profile=programs.profiles[profileId as keyof typeof programs.profiles];
  if(!profile || profile.gameId!=='sportsbook-and-racebook')throw Error('Unknown board program');
  return ('market' in profile?profile.market:profileId) as BookProgram;
}
const entrants={
  'swim-race':['Pebblewake','Reed Runner','Mossbank','Silt Skipper'],
  'water-polo':['Lilies','Bulrushes'],
  'grass-bowl':['Meadow Club','Orchard Club'],
};

export function drawKeno(seed:string,event:number) {
  const rng=createRng(seed).fork('keno-board:'+event);
  const balls=Array.from({length:80},(_,i)=>i+1);
  for(let i=0;i<20;i++){
    const j=rng.int(i,79);
    [balls[i],balls[j]]=[balls[j]!,balls[i]!];
  }
  return balls.slice(0,20);
}
export function kenoBoard(seed:string,ticks:number) {
  const interval=programs.profiles.keno.drawTicks;
  const event=Math.floor(ticks/interval);
  return {event,draw:event===0?[]:drawKeno(seed,event),dueTick:(event+1)*interval};
}

function sample(weights:number[],rng:Rng) {
  let mark=rng.int(1,weights.reduce((sum,w)=>sum+w,0));
  for(const [i,weight] of weights.entries()){mark-=weight;if(mark<=0)return i;}
  throw Error('Invalid market weights.');
}
function leaders(tally:number[]) {
  const lead=Math.max(...tally);
  return tally.flatMap((count,i)=>count===lead?[i]:[]);
}

// Each leg awards a point at its entrant's posted strength, with equal chances in a tied finish.
// Enumerating at most four cubed continuations also prices live tickets from visible legs alone.
function finishWeights(weights:number[],visible:number[]) {
  const tally=weights.map(()=>0),shares=weights.map(()=>0);
  for(const winner of visible)tally[winner]!++;
  function continueRace(legs:number,chance:number) {
    if(legs===3){
      const winners=leaders(tally);
      for(const i of winners)shares[i]!+=chance*(12/winners.length);
      return;
    }
    for(const [i,weight] of weights.entries()){
      tally[i]!++;continueRace(legs+1,chance*weight);tally[i]!--;
    }
  }
  continueRace(visible.length,1);
  return shares;
}

export function marketShares(weights:number[],visible:number[]) {
  const outcomes=finishWeights(weights,visible);
  const total=outcomes.reduce((a,b)=>a+b,0);
  return outcomes.map(n=>n/total);
}

function simulateBook(seed:string,id:BookProgram,event:number) {
  const rng=createRng(seed).fork('book:'+id+':'+event);
  // League matches are handicap markets. The posted start gives each side equal chances.
  const names=entrants[id];
  const weights=names.map(()=>id==='swim-race' ? rng.int(2,5) : 1);
  const legs=Array.from({length:3},()=>sample(weights,rng));
  const tally=names.map((_,i)=>legs.filter(x=>x===i).length);
  return {names,weights,legs,winner:rng.pick(leaders(tally))};
}
export function bookFinish(seed:string,id:BookProgram,event:number) {
  return simulateBook(seed,id,event).winner;
}
export function bookBoard(seed:string,id:BookProgram,ticks:number) {
  const interval=programs.profiles[id].eventTicks;
  const event=Math.floor(ticks/interval)+1;
  const dueTick=event*interval,remaining=dueTick-ticks;
  const {names,weights,legs}=simulateBook(seed,id,event);
  const live=remaining<=1800;
  const visible=legs.slice(0,live?(remaining<=900?2:1):0);
  const shares=finishWeights(weights,visible);
  const total=shares.reduce((a,b)=>a+b,0);
  const markets=names.map((name,i)=>{
    const probability=shares[i]!;
    const numerator=21*total,denominator=22*probability;
    return {name,numerator,denominator,quote:[event,visible.length,numerator,denominator].join('.'),
      open:remaining>300 && denominator>0 && numerator>denominator};
  });
  return {event,dueTick,live,visible:visible.map(i=>names[i]!),markets,
    lastWinner:event>1?names[bookFinish(seed,id,event-1)]:undefined};
}
