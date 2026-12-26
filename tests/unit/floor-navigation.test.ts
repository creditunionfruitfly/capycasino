import { expect, it } from 'vitest';
import { PlayClock } from '../../src/core/clock.ts';
import { Walker, type Layout } from '../../src/floor/navigation.ts';

const layout: Layout = { bounds:[-5,-5,5,5],spawn:[0,1],colliders:[[-1,-2,1,-1]],lights:[],zones:[] };
it('eases down at each waypoint and hands control straight back at walking speed',()=>{
  const walker=new Walker({...layout,spawn:[-4,2]});
  walker.target=[4,2];
  for(let i=0;i<12;i++) walker.step(0,0,false,1/30,true);
  expect(walker.speed).toBeCloseTo(3.6);
  for(let i=0;i<120 && walker.x<3.5;i++) walker.step(0,0,false,1/30,true);
  expect(walker.speed).toBeCloseTo(1.6);
  walker.target=[-4,2];
  for(let i=0;i<12;i++) walker.step(0,0,false,1/30,true);
  walker.step(0,-1,false,1/30,true);
  expect(walker.speed).toBeCloseTo(1.6);
  expect(walker.target).toBeUndefined();
});
it('slides along fixtures and keeps the camera segment inside the same room', () => {
  const player = new Walker(layout);
  for (let i=0;i<90;i++) player.step(0,1,true,1/30);
  expect(player.z).toBeGreaterThanOrEqual(-0.68);
  expect(player.z).toBeLessThan(-0.55);
  const arm = -3.2 * player.armFraction(0,-3.2);
  expect(player.z + arm).toBeCloseTo(-0.86);
  expect(player.armFraction(3.2,0)).toBe(1);
  for (let i=0;i<90;i++) player.step(1,1,true,1/30);
  expect(player.x).toBeCloseTo(4.68);
  expect(player.z).toBeCloseTo(-4.68);
  expect(player.x + 3.2*player.armFraction(3.2,0)).toBeCloseTo(4.86);
});
it('replays camera-relative inputs at the same distance across frame rates', () => {
  function replay(hz:number) {
    const clock = new PlayClock(), walker = new Walker(layout);
    walker.look(Math.PI / 2,0);
    for (let i=0;i<hz;i++) clock.advance(1/hz,dt=>walker.step(0,1,false,dt));
    return [walker.x,walker.z];
  }
  expect(replay(30)).toEqual(replay(120));
  expect(replay(60)[0]).toBeCloseTo(-1.6);
});
