import catalog from '../../data/jobs.json' with {type:'json'};
import { PlayClock } from '../core/clock.ts';
import { createRng } from '../core/rng.ts';
import { Griddle } from './griddle-stack.ts';
import { Bike } from './bento-by-bike.ts';
import { Mop } from './mop-sweep.ts';
import { Stem } from './stem-trim.ts';
import { Parcel } from './parcel-post.ts';
import { Socks } from './sock-hop.ts';
import { Shelf } from './shelf-shuffle.ts';
import { Seedling } from './seedling-squad.ts';
import { roundTicks, type Controls, type Direction, type Notify } from './round.ts';

const games={'griddle-stack':Griddle,'bento-by-bike':Bike,'mop-sweep':Mop,'stem-trim':Stem,
  'parcel-post':Parcel,'sock-hop':Socks,'shelf-shuffle':Shelf,'seedling-squad':Seedling};
export type JobId=keyof typeof games;
export type Order=InstanceType<typeof games[JobId]>;
export const duration=catalog.shiftSeconds*PlayClock.hz;
export const rounds=duration/roundTicks;
export const maxMarks=rounds*2;

type Grade=keyof typeof catalog.wages;
export function payday(marks:number){
  if(!Number.isInteger(marks)||marks<0||marks>maxMarks)throw RangeError('Invalid shift marks');
  const score=Math.floor(marks*100/maxMarks);
  const grades=Object.keys(catalog.wages) as Grade[];
  const threshold=(rank:Grade)=>catalog.rankThresholds[rank];
  const rank=grades.sort((a,b)=>threshold(b)-threshold(a)).find(k=>threshold(k)<=score)!;
  return {score,marks,rank,wage:catalog.wages[rank]};
}

export function shift(id:JobId,seed:string,startTick:number,controls:Controls,notify:Notify) {
  const stream=createRng(seed).fork('labor:'+id+':'+startTick);
  let completedMarks=0,elapsed=0,index=0;
  const next=()=>new games[id](stream.fork('order:'+index),index,controls,notify);
  let order=next();
  return {
    get order(){return order;},
    get elapsed(){return elapsed;},
    get number(){return index+1;},
    get marks(){return completedMarks+order.score;},
    get result(){return elapsed===duration?payday(completedMarks+order.score):undefined;},
    step(direction:Direction={x:0,y:0}){
      if(elapsed>=duration)return;
      elapsed++;
      order.advance(direction);
      if(order.id==='griddle-stack' && order.score===2 && order.tick===order.arrivals[1]+12)notify('griddle-wrap');
      if(order.tick===roundTicks && elapsed<duration){
        completedMarks+=order.score;
        index++;order=next();
      }
    }
  };
}
export type Shift=ReturnType<typeof shift>;
