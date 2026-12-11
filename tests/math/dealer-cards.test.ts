import {expect,it} from 'vitest';
import {createRng} from '../../src/core/rng.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};
import {baccaratDeal} from '../../src/games/dealer-baccarat.ts';
import {shoe} from '../../src/games/dealer-shoe.ts';
import {alwaysWarReturn,baccaratReturns} from '../../tools/math/dealer-cards.ts';
import {sampleRounds} from '../../tools/math/roulette.ts';
import type {StationState} from '../../src/games/station-types.ts';

it('checks the eight-deck draw tableau against exact card-depletion enumeration',()=>{
  const exact=baccaratReturns(), n=sampleRounds(), rng=createRng('baccarat-tableau-v1');
  const state:StationState={sequence:0,memory:{}}, profile=programs.profiles['mini-baccarat'];
  let player=0,banker=0,ties=0,dragon=0;
  for(let i=0;i<n;i++){
    const d=baccaratDeal(shoe(profile,state,rng));
    if(d.playerTotal===d.bankerTotal) ties++;
    else if(d.playerTotal>d.bankerTotal) player++;
    else {banker++; if(d.banker.length===3 && d.bankerTotal===7) dragon++;}
  }
  expect(exact.banker).toBeCloseTo(.98942094,7);
  expect(exact.player).toBeCloseTo(.9876492,6);
  expect(exact.tie).toBeCloseTo(.8564038,6);
  expect(exact.ezBanker).toBeCloseTo(.989815,5);
  const tolerance=6/Math.sqrt(n);
  expect(Math.abs((2*player+ties)/n-exact.player)).toBeLessThan(tolerance);
  expect(Math.abs((1.95*banker+ties)/n-exact.banker)).toBeLessThan(tolerance);
  expect(Math.abs((2*banker+ties-dragon)/n-exact.ezBanker)).toBeLessThan(tolerance);
  expect(Math.abs(9*ties/n-exact.tie)).toBeLessThan(3*tolerance);
  console.info(JSON.stringify({exact,rounds:n,warReturn:alwaysWarReturn(6)}));
},120000);
it('always going to war produces the published six-deck edge',()=>{
  expect(1-alwaysWarReturn(6)).toBeCloseTo(.0288,4);
});

it('enumerates the three, six and seven card optional payouts independently',async()=>{
  const {categoryCounts,paidReturn}=await import('../../tools/math/carnival.ts');
  const six=categoryCounts(6), seven=categoryCounts(7);
  expect(Object.values(six).reduce((a,b)=>a+b,0)).toBe(20358520);
  expect(Object.values(seven).reduce((a,b)=>a+b,0)).toBe(133784560);
  expect(seven['Royal flush']).toBe(4324);
  const pairPlus=(48*41+52*31+720*7+1096*4+3744*2)/22100;
  const sixBonus=paidReturn(six,programs.profiles['tri-paw'].sixCardBonusGross);
  const trips=paidReturn(seven,programs.profiles['hot-spring-holdem'].tripsGross);
  expect(pairPlus).toBeCloseTo(.92724,4);
  expect(sixBonus).toBeGreaterThan(0);
  expect(trips).toBeGreaterThan(0);
  console.info(JSON.stringify({pairPlus,sixBonus,trips}));
});

it('optimizes both stud games over all legal decisions and every five-card hand', async()=>{
  const {exactStud}=await import('../../tools/math/stud.ts');
  expect(exactStud(true).edgePerAnte).toBeCloseTo(.035056792,8);
  expect(exactStud(false).edgePerAnte).toBeCloseTo(.049148583,8);
});

it('accounts for all five-card progressive funding in the stationary return', async()=>{
  const {categoryCounts,paidReturn}=await import('../../tools/math/carnival.ts');
  const {default:{studProgressive:terms}}=await import('../../data/floor-sessions.json',{with:{type:'json'}});
  const freq=categoryCounts(5),combinations=2598960, fixed=paidReturn(freq,terms.fixedCents);
  expect(Object.values(freq).reduce((a,b)=>a+b,0)).toBe(combinations);
  expect(freq['Royal flush']).toBe(4);
  // Royal resets inject a new meter. Secondary straight-flush awards reduce that same meter.
  const gross=(terms.contributionCents+terms.resetCents*freq['Royal flush']!/combinations+fixed)/terms.stakeCents;
  expect(gross).toBeCloseTo(.8780389078708407,12);
});
