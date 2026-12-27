import { expect, test } from 'vitest';
import jobs from '../../data/jobs.json' with {type:'json'};
import { duration, maxMarks, payday, rounds, shift, type JobId, type Order } from '../../src/labor/shift.ts';
import { roundTicks, type Cue } from '../../src/labor/round.ts';

const play=(id:JobId,assist=false,toggle=false,log:Cue[]=[])=>shift(id,'saffron',8217,{assist,toggle},e=>log.push(e));

function solve(r:Order){
  const i=r.item;
  switch(r.id){
    case 'griddle-stack':r.input({pick:r.lanes[i]});break;
    case 'bento-by-bike':
      if(r.lane===r.cart)r.input(r.lane===0?'down':'up');
      if(r.beside===r.target)r.input('act');break;
    case 'stem-trim':if(!r.distance)r.input('act');break;
    case 'mop-sweep':
      if(r.tick!==1)break;
      r.input({gesture:'grab',x:r.x,y:r.y});
      for(const t of r.sections.flat())r.input({gesture:'drag',...t});
      break;
    case 'parcel-post':r.input((['left','down','right'] as const)[r.chutes.indexOf(r.labels[i]!)]!);break;
    case 'sock-hop': {
      const answer=r.baskets[i]!.indexOf(r.samples[i]!);
      r.input(answer===r.focus?'act':answer>r.focus?'right':'left');break;
    }
    case 'shelf-shuffle':{
      const row=r.row;
      const gap=row.spines.findIndex(n=>n>row.book)-1;
      r.input(gap===r.focus?'act':gap>r.focus?'right':'left');break;
    }
    case 'seedling-squad':
      if(!r.pouring)r.input('act');
      else if(r.distance>=0)r.input(r.controls.toggle?'act':'release');
  }
}

test.each(jobs.jobs)('$displayName can earn every mark with or without assist, with one result after 3,600 ticks',({id})=>{
  for(const assist of [true,false]){
    const sounds:Cue[]=[];
    const s=play(id as JobId,assist,assist,sounds),replay=play(id as JobId,assist,assist);
    const tickets=new Set();
    for(let t=0;t<duration;t++){
      if(t%roundTicks===0){
        expect(s.number).toBe(1+t/roundTicks);
        expect(JSON.stringify(s.order)).toBe(JSON.stringify(replay.order));
        tickets.add(JSON.stringify(s.order));
      }
      solve(s.order);s.step();replay.step();
      if(t===duration-2)expect(s.result).toBeUndefined();
    }
    expect(s.number).toBe(12);
    expect(tickets.size).toBeGreaterThan(2);
    expect(sounds.length).toBeGreaterThanOrEqual(24);
    expect(s.result).toEqual({rank:'S',wage:1000,score:100,marks:24});
    s.step();expect(s.elapsed).toBe(3600);expect(s.marks).toBe(24);
    expect(replay.result!.marks).toBeLessThan(24);
  }
});

test('one chance for each parcel, book and sock regardless of a prior mistake',()=>{
  for(const id of ['parcel-post','shelf-shuffle','sock-hop'] as const){
    const s=play(id);
    const r=s.order;
    const answer=r.id==='parcel-post'?r.chutes.indexOf(r.labels[0]!):r.id==='shelf-shuffle'?
      r.row.spines.findIndex(k=>k>r.row.book)-1:r.id==='sock-hop'?r.baskets[0]!.indexOf(r.samples[0]!):-1;
    r.input({pick:answer===0?1:0});
    r.input({pick:answer});expect(r.marks).toEqual([false]);
    while(s.elapsed<roundTicks){solve(r);s.step();}
    expect(s.marks).toBe(1);
    expect(r.marks).toEqual([false,true]);
  }
});

test('a seedling stops on release, cancels safely and recovers on the second pot after overflow',()=>{
  const sounds:Cue[]=[];
  const s=play('seedling-squad',false,false,sounds),r=s.order;
  if(r.id!=='seedling-squad')throw Error();
  r.input('act');s.step();r.input('cancel');const volume=r.level;s.step();
  expect(r.level).toBe(volume);expect(r.score).toBe(0);
  r.input('act');for(let i=0;i<67;i++)s.step();
  expect(r.marks).toEqual([false]);expect(r.pouring).toBe(false);
  while(s.elapsed<roundTicks){solve(r);s.step();}
  expect(r.marks).toEqual([false,true]);
  expect(sounds).toContain('seedling-overflow');
  expect(sounds.at(-1)).toBe('seedling-stop');
});

test('wages use the whole percentage, with ranks and CB$ read from data',()=>{
  expect(rounds).toBe(12);expect(maxMarks).toBe(24);
  for(const [marks,rank,wage] of [[0,'D',150],[11,'D',150],[12,'C',300],[16,'C',300],[17,'B',500],
    [20,'B',500],[21,'A',750],[22,'A',750],[23,'S',1000],[24,'S',1000]] as const){
    expect(payday(marks)).toEqual({marks,rank,wage,score:Math.floor(marks*100/24)});
  }
  for(const m of [-1,.5,Infinity,25])expect(()=>payday(m)).toThrow();
});
