import {expect,it} from 'vitest';
import {bookBoard,drawKeno,kenoBoard,marketShares} from '../../src/games/ticket-board.ts';
import {ticketAdapter} from '../../src/games/tickets.ts';
import type {StationRound,StationState} from '../../src/games/station-types.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};
import {createRng} from '../../src/core/rng.ts';

function binomial(n:number,k:number){
  let product=1;
  for(let i=1;i<=k;i++)product=product*(n-i+1)/i;
  return product;
}
it('pays each keno spot count inside the posted 25–29% range by exact hypergeometric calculation',()=>{
  for(const [i,row] of programs.profiles.keno.grossByHits.entries()){
    const spots=i+1, total=binomial(80,spots);
    expect(row.length).toBe(spots+1);
    const rtp=row.reduce((sum,pay,h)=>sum+pay*binomial(20,h)*binomial(60,spots-h)/total,0);
    expect(rtp).toBeGreaterThanOrEqual(.71);expect(rtp).toBeLessThanOrEqual(.75);
  }
});
it('commits private keno balls once and shows the same twenty-ball draw on the board at maturity',()=>{
  const state={sequence:0,memory:{},runSeed:'world',tick:5399,selection:['1','20','80']};
  const rng=createRng('station'),p={...programs.profiles.keno,id:'keno'};
  const opened=ticketAdapter.start(p,p.bets[0]!,100,rng,state);
  expect(opened.pieces).toHaveLength(1);
  const round={...opened,id:1,profileId:p.id,bet:p.bets[0]!,stakeCents:100,step:0,actions:opened.actions!,privateState:opened.privateState!} as StationRound;
  expect(()=>ticketAdapter.act!(p,round,'Redeem',rng,state)).toThrow();
  state.tick++;
  const settled=ticketAdapter.act!(p,round,'Redeem',rng,state);
  const balls=settled.pieces.filter(x=>x.kind==='ball').map(x=>Number(x.value));
  expect(balls).toEqual(kenoBoard('world',5400).draw);
  expect(new Set(balls).size).toBe(20);
  expect(Math.min(...balls)).toBeGreaterThan(0);expect(Math.max(...balls)).toBeLessThan(81);
  expect(balls).not.toEqual(drawKeno('world',2));
});
it('prices and locks race tickets from public legs, rejecting expired quotes and late wagers',()=>{
  const p={...programs.profiles['swim-race'],id:'swim-race'};
  const state={sequence:0,memory:{},runSeed:'race',tick:7200,selection:[] as string[]};
  const board=bookBoard('race','swim-race',state.tick);
  expect(board.visible).toHaveLength(1);
  const market=board.markets.find(m=>m.open)!;
  state.selection=[market.name,market.quote];
  const rng=createRng(12),step=ticketAdapter.start(p,'In-play',1000,rng,state);
  const round={...step,id:1,profileId:p.id,bet:'In-play',stakeCents:1000,step:0,actions:step.actions!,privateState:step.privateState!} as StationRound;
  state.tick=8100;
  expect(()=>ticketAdapter.start(p,'In-play',1000,rng,state)).toThrow();
  expect(bookBoard('race','swim-race',8700).markets.every(m=>!m.open)).toBe(true);
  state.tick=9000;
  const outcome=ticketAdapter.act!(p,round,'Redeem',rng,state as StationState);
  expect(outcome.grossCents).toBe(market.name===bookBoard('race','swim-race',9000).lastWinner?Math.floor(1000*market.numerator/market.denominator):0);
  expect(marketShares([1,1],[])).toEqual([.5,.5]);expect(marketShares([1,1],[1,0])).toEqual([.5,.5]);
  expect(marketShares([2,4,2,3],[]).reduce((a,b)=>a+b,0)).toBeCloseTo(1,12);
});
