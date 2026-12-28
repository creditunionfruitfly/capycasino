import cfg from '../../data/battle.json' with {type:'json'};
import type {Rng} from '../core/rng.ts';

const high=(mask:number)=>32-Math.clz32(mask);
const drop=(mask:number)=>mask^(1<<(high(mask)-1));
function straight(mask:number){
  const highRun=mask & mask<<1 & mask<<2 & mask<<3 & mask<<4;
  return highRun?high(highRun):(mask&0x100f)===0x100f?4:0;
}
// Pack like poker-hands.highFive (ranks 1..13). The AI compares 400
// seven-card hands per estimate. Avoid building 8,400 five-card arrays.
function pack(category:number,kickers:number,first=0,second=0){
  // The repeated copies of each pair/trip occupy cards in the best five
  // without adding rank digits to its tiebreak. Pad the unused places.
  const places=category===1?4:category===2||category===3?3:5;
  let value=category;
  for(let i=0;i<places;i++){
    const fixed=i===0?first:i===1?second:0;
    value=value*15+(fixed||high(kickers));
    if(!fixed && kickers)kickers=drop(kickers);
  }
  return value*15**(5-places);
}
export function rankSeven(cards:number[]){
  const suits=[0,0,0,0];
  let all=0,pairs=0,trips=0,quads=0,flush=0;
  for(const c of cards){
    const bit=1<<(c%13),suit=Math.floor(c/13);
    suits[suit]=suits[suit]!|bit;
    quads|=trips&bit;
    trips|=pairs&bit;
    pairs|=all&bit;
    all|=bit;
  }
  for(const suit of suits){
    let n=0;
    for(let mask=suit;mask;mask&=mask-1)n++;
    if(n>=5){flush=suit;break;}
  }
  const suited=straight(flush);
  if(suited)return pack(8,0,suited);
  if(quads)return pack(7,0,high(quads),high(all^quads));
  if(trips){
    const top=1<<(high(trips)-1);
    if(pairs^top)return pack(6,0,high(trips),high(pairs^top));
  }
  if(flush)return pack(5,flush);
  const run=straight(all);
  if(run)return pack(4,0,run);
  if(trips)return pack(3,all^trips,high(trips));
  if(pairs){
    const other=drop(pairs);
    if(other){
      const kickers=all^(1<<(high(pairs)-1))^(1<<(high(other)-1));
      return pack(2,kickers,high(pairs),high(other));
    }
    return pack(1,all^pairs,high(pairs));
  }
  return pack(0,all);
}

export interface Sight { hole:number[]; board:number[]; discarded?:number }
/** This interface deliberately has no real deck or opposing hand. A known
 * discard stays dead only for its owner. Sample without replacement within
 * each trial, leaving the pool in a valid permutation for the next. */
export function estimate({hole,board,discarded}:Sight,rng:Rng){
  const pool:number[]=[];
  for(let c=0;c<52;c++)if(!hole.includes(c)&&!board.includes(c)&&discarded!==c)pool.push(c);
  const mine=[...hole,...board],theirs=[0,0,...board];
  let points=0;
  for(let trial=0;trial<cfg.ai.samples;trial++){
    for(let i=0;i<7-board.length;i++){
      const j=rng.int(i,pool.length-1),card=pool[j]!;
      pool[j]=pool[i]!;pool[i]=card;
      if(i<2)theirs[i]=card;
      else mine[board.length+i]=theirs[board.length+i]=card;
    }
    points+=1+Math.sign(rankSeven(mine)-rankSeven(theirs));
  }
  return points/(2*cfg.ai.samples);
}
