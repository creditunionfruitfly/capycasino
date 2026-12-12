import {expect,it} from 'vitest';
import {chipDraft,chipGame} from '../../src/floor/chip-layout.ts';
import {resolveProfile} from '../../src/games/floor-catalog.ts';
import type {Station} from '../../src/floor/resort-seating.ts';

it.each(['stadium-baccarat','stadium-roulette','rapid-roulette','bubble-craps'])('keeps %s numeric',id=>{
  expect(chipGame({kind:'terminal'} as Station,resolveProfile(id)!)).toBe(false);
});
it('removes the exact chip, counts matching stakes and sides, and cancels to zero',()=>{
  const d=chipDraft(resolveProfile('hot-spring-holdem')!);
  for(const amount of [500,2500,500])expect(d.add('Ante + Blind',amount,7500)).toBe('');
  expect(d.add('Trips',500,7500)).toBe('');
  expect(d.add('Trips',500,7500)).toBeTruthy();
  expect(d.cost()).toBe(7500);
  d.remove('Ante + Blind',2500);
  expect(d.wager()).toMatchObject({stakeCents:1000,sideBets:{Trips:500}});
  d.remove('Ante + Blind',500);d.remove('Ante + Blind',500);
  expect(d.problem()).toBeTruthy();
  d.remove('Trips',500);expect(d.cost()).toBe(0);
});
it('limits odds to the live contract and leaves ordinary rolls available',()=>{
  const p=resolveProfile('craps')!;
  const d=chipDraft(p,{memory:{tablePoint:6},sequence:1,round:{id:1,profileId:p.id,bet:'Pass',step:0,stakeCents:500,
    actions:['Roll'],pieces:[],privateState:{bets:[{name:'Pass',unit:500,point:6,odds:0}]}}});
  expect(d.problem()).toBe('');expect(d.add('Odds 1',2500,5000)).toBeTruthy();
  expect(d.add('Odds 1',500,5000)).toBe('');expect(d.wager().spots).toEqual([{bet:'Odds 1',stakeCents:500}]);
});
