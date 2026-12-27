import { expect, test } from 'vitest';
import { createRng } from '../../src/core/rng.ts';
import { Griddle } from '../../src/labor/griddle-stack.ts';
import { Bike } from '../../src/labor/bento-by-bike.ts';
import { Mop } from '../../src/labor/mop-sweep.ts';
import { Stem } from '../../src/labor/stem-trim.ts';
import type { Round, Cue } from '../../src/labor/round.ts';

const rules={assist:false,toggle:false};
const silent=()=>{};
const seed=(i=0)=>createRng('work '+i);
const to=(r:Round,t:number)=>{while(r.tick<t)r.advance({x:0,y:0});};

test('an early miss leaves the second ingredient available and wider catches keep full credit',()=>{
  for(const assist of [true,false]){
    const r=new Griddle(seed(),11,{...rules,assist},silent);
    expect(Math.abs(r.lanes[0]-r.lanes[1])).toBe(4);
    r.input({pick:Math.abs(r.lanes[0]-1)});
    to(r,r.arrivals[0]);
    r.input({pick:r.lanes[1]});
    to(r,300);
    expect(r.marks).toEqual([assist,true]);
    expect(r.score).toBe(assist?2:1);
  }
});

test('the bike can deliver after a bump and a wrong door stays closed',()=>{
  for(let i=0;i<48;i++){
    const r=new Bike(seed(i),i%12,rules,silent);
    expect(new Set(r.doors).size).toBe(3);
    r.input({pick:r.cart});
    to(r,r.cartAt);expect(r.marks).toEqual([false]);
    r.input('act');expect(r.done).toBe(false);
    to(r,r.arrival(r.target));r.input('act');
    expect(r.marks).toEqual([false,true]);
    const miss=new Bike(seed(i),i%12,rules,silent);
    miss.input({pick:(miss.cart+1)%3});to(miss,117);
    if(miss.target!==0)miss.input('act');
    to(miss,300);
    expect(miss.marks).toEqual([true,false]);
    const easy=new Bike(seed(i),i%12,{...rules,assist:true},silent);
    to(easy,easy.arrival(easy.target)+22);easy.input('act');
    expect(easy.marks[1]).toBe(true);
  }
});

test('the mop starts on its marker, sweeps coalesced moves and never counts dry cells twice',()=>{
  const cues:Cue[]=[];
  const m=new Mop(seed(),0,rules,c=>cues.push(c));
  m.input({gesture:'grab',x:564,y:m.y});expect(m.down).toBe(false);
  m.input({gesture:'grab',x:m.x,y:m.y});
  m.input({gesture:'drag',x:555,y:m.y});expect(m.marks).toEqual([true]);
  m.input({gesture:'drag',x:321,y:m.y});expect(m.score).toBe(1);
  m.input({gesture:'drag',x:885,y:m.y});expect(m.score).toBe(2);
  expect(cues).toEqual(['mop-swish','mop-swish']);
  const late=new Mop(seed(),9,rules,silent);
  late.input({gesture:'grab',x:late.x,y:late.y});
  late.input({gesture:'drag',x:900,y:late.y});
  expect(late.x).toBeLessThan(late.mat!.x);
  late.input('release');
  late.input({gesture:'grab',...late.sections[1][0]!});
  for(const t of late.sections[1])late.input({gesture:'drag',...t});
  expect(late.score).toBe(2);
});

test('keyboard mop routes around the dry mat on all twelve orders',()=>{
  for(let i=0;i<12;i++){
    const m=new Mop(seed(i),i,rules,silent);
    for(const tile of m.sections.flat()){
      for(let n=0;n<60 && !m.done && Math.hypot(m.x-tile.x,m.y-tile.y)>6;n++)
        m.advance({x:Math.abs(m.x-tile.x)>4?Math.sign(tile.x-m.x):0,y:Math.abs(m.y-tile.y)>4?Math.sign(tile.y-m.y):0});
    }
    expect(m.score).toBe(2);
  }
});

test('separate stem bands, a predictive tick and no double cut on a held key',()=>{
  const cues:Cue[]=[];
  const r=new Stem(seed(),7,rules,c=>cues.push(c));
  r.input('act');r.input('act');expect(r.marks).toEqual([false]);
  to(r,105+r.centers[1]);r.input('act');
  expect(r.marks).toEqual([false,true]);
  expect(cues).toEqual(['stem-miss','stem-tick','stem-snip']);
  const wide=new Stem(seed(),7,{...rules,assist:true},silent);
  to(wide,wide.centers[0]-16);wide.input('act');
  expect(wide.score).toBe(1);
});
