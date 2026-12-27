import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PlayClock } from '../../src/core/clock.ts';
import { blocking, bossAt, distance } from '../../src/heat/blocking.ts';
import { seatPaths, type Point } from '../../src/floor/seat-path.ts';
import type { Layout, Rect } from '../../src/floor/navigation.ts';
import roster from '../../data/resort-staff.json' with {type:'json'};

const floor=JSON.parse(readFileSync('public/assets/art/resort/layout.json','utf8')) as Layout&{castColliders:Rect[]};
const layout={...floor,colliders:floor.colliders.concat(floor.castColliders)};
const paths=seatPaths(layout);

it('changes the watcher at the scheduled pit handoff, including a loaded mid-shift run',()=>{
  const shift=PlayClock.hz*roster.bossShiftSeconds;
  expect([0,shift-1,shift,2*shift].map(bossAt)).toEqual(['mrs-tusk','mrs-tusk','mr-marlowe','mrs-tusk']);
});

it.each([2,3,4])('leaves room for the boss and %i guards to converge without crossing a fixture',count=>{
  const points:Point[]=[layout.spawn,[-12.7,21.5],[-12.7,-15.05],[-6.55,-14.12],[-9.5,17.28]];
  const stage=blocking(layout);
  for(const point of points){
    const {center,camera,places}=stage.formation(point,Math.PI,count,1.2);
    expect(places).toHaveLength(count+1);
    expect(distance(center,camera)).toBeGreaterThan(1.2);
    for(const [i,{from,to}] of places.entries()){
      expect(paths.clear(from,to)).toBe(true);
      expect(distance(center,to)).toBeCloseTo(1.2);
      for(const p of places.slice(i+1))expect(distance(to,p.to)).toBeGreaterThan(.85);
    }
  }
});

it('moves the watcher on the play clock and holds a clear speaking distance',()=>{
  const stage=blocking(layout);
  const pose=(t:number)=>stage.follow('mrs-tusk',t,layout.spawn,Math.PI,false);
  const first=pose(0);
  expect(first.walking).toBe(true);
  const next=pose(PlayClock.hz);
  expect(distance(first.at,next.at)).toBeCloseTo(.8);
  expect(pose(PlayClock.hz)).toEqual(next);
  const arrived=pose(2*PlayClock.hz);
  expect(arrived.walking).toBe(false);
  expect(distance(arrived.at,layout.spawn)).toBeGreaterThan(1.5);
  stage.reset();
  expect(pose(3*PlayClock.hz)).toEqual(first);
});
