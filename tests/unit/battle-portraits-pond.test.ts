import { expect, it } from 'vitest';
import { PlayClock } from '../../src/core/clock.ts';
import { pondPose } from '../../src/debt/pond.ts';

it('keeps the bowler in the left third with room for the Gazette in landscape',()=>{
  for(const aspect of [4/3,16/9,19.5/9,21/9]){
    for(const t of [0,2,4,8,11,16,30]){
      const {hat,w,fish}=pondPose(aspect,t*PlayClock.hz);
      expect(hat.x-hat.r).toBeGreaterThan(0);
      expect(hat.x+hat.r).toBeLessThan(w/3);
      expect(fish).toHaveLength(5);
      for(const koi of fish){
        expect(koi.x).toBeGreaterThan(0);expect(koi.x).toBeLessThan(w);
        expect(koi.y).toBeGreaterThan(0);expect(koi.y).toBeLessThan(720);
        expect(Number.isFinite(koi.angle)).toBe(true);
      }
    }
  }
});

it('stops ripples, drift and koi together on pause and reduced motion',()=>{
  const first=pondPose(16/9,0);
  expect(pondPose(16/9,1)).toEqual(first);
  expect(pondPose(16/9,PlayClock.hz).frame).toBe(12);
  expect(pondPose(16/9,PlayClock.hz).fish).not.toEqual(first.fish);
  expect(pondPose(16/9,300,true)).toEqual(first);
});
