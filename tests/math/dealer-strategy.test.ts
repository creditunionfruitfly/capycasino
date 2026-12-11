import {expect,it} from 'vitest';
import programs from '../../data/floor-programs.json' with {type:'json'};
import {createRng} from '../../src/core/rng.ts';
import {bestHigh} from '../../src/games/poker-hands.ts';
import {blackjackReport} from '../../tools/math/blackjack.ts';
import {exactThreeCard} from '../../tools/math/three-card.ts';
import {samplePai} from '../../tools/math/pai-gow.ts';
import {bestFast,sampleUltimate} from '../../tools/math/ultimate.ts';
import {sampleRounds} from '../../tools/math/roulette.ts';

it('derives the three-card Q-6-4 decision and its ante/play return exactly',()=>{
  const actual=exactThreeCard();
  expect(actual.disagreements).toBe(0);
  expect(actual.edgePerAnte).toBeCloseTo(.033729809436,10);
});
it('checks the independent UTH evaluator against exhaustive five-card combinations',()=>{
  const rng=createRng('ultimate/reference-parity'),deck=Array.from({length:52},(_,i)=>i);
  for(let n=0;n<3000;n++){
    for(let k=0;k<7;k++){const j=rng.int(k,51);[deck[k],deck[j]]=[deck[j]!,deck[k]!];}
    expect(bestFast(deck.slice(0,7))).toBe(bestHigh(deck.slice(0,7)));
  }
});
// Each reference mean was measured in one million seeded rounds. Include uncertainty of both estimates.
const eps=(n:number,sd:number)=>6*sd*Math.sqrt(1/n+1e-6);
it.each([
  ['shoe-blackjack',-.005299],['pitch-blackjack',.000708],['vip-double-blackjack',-.004138],
  ['vip-shoe-blackjack',-.003463],['yuzu-21',-.0182415],['free-soak',-.013095],
] as const)('replays the visible-card strategy and exact Yuzu side bet at %s',(key,reference)=>{
  const n=sampleRounds(),p=programs.profiles[key],seed='floor-audit/'+key;
  const result=blackjackReport(p,n,seed);
  expect(Math.abs(result.netPerAnte-reference)).toBeLessThan(eps(n,1.3));
  const prob=(4*p.decks-1)/((key==='yuzu-21'?48:52)*p.decks-1);
  expect(Math.abs(result.yuzuPairObserved-result.yuzuPairExact)).toBeLessThan(6*p.pairGrossPay*Math.sqrt(prob*(1-prob)/n));
  console.info(JSON.stringify({key,rounds:n,seed,...result}));
},1200000);
it('checks blind house way, open house way, and open best-response returns',()=>{
  const n=sampleRounds(),seed='floor-audit/pai-gow',reports=samplePai(n,seed);
  const targets=[.974614,.940548,.993543];
  for(const [i,r] of reports.entries())expect(Math.abs(r.rtp-targets[i]!)).toBeLessThan(eps(n,.8));
  expect(reports[2]!.rtp).toBeGreaterThan(reports[1]!.rtp);
  console.info(JSON.stringify({rounds:n,seed,reports}));
},1800000);
it('measures UTH play through each decision window under the published fixed policy',()=>{
  const n=sampleRounds(),seed='floor-audit/ultimate',result=sampleUltimate(n,seed);
  expect(Math.abs(result.edgePerAnte-.021272)).toBeLessThan(eps(n,5.2));
  expect(result.raisedEarly/n).toBeGreaterThan(.35);
  console.info(JSON.stringify({rounds:n,seed,...result}));
},1800000);

it('prices Spanish bonuses, late surrender and double rescue with a visible-card decision model',async()=>{
  const {spanishPolicy}=await import('../../tools/math/spanish-21.ts');
  const p=programs.profiles['yuzu-21'],n=sampleRounds(),seed='floor-audit/spanish/bonus-aware';
  const r=blackjackReport(p,n,seed,spanishPolicy(p));
  expect(Math.abs(r.netPerAnte+.0060125)).toBeLessThan(eps(n,1.3));
  console.info(JSON.stringify({n,seed,...r}));
},1200000);
