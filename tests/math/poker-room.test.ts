import {it,expect} from 'vitest';
import {splitPots} from '../../src/games/poker-pots.ts';
import {categoryOf,highFive,showdown} from '../../src/games/poker-hands.ts';
import {pokerRoomAdapter} from '../../src/games/poker-room.ts';
import type {StationState,TableProfile} from '../../src/games/station-types.ts';
import {createRng} from '../../src/core/rng.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};

it('uses exactly two Omaha hole cards and three board cards, including on the low half',()=>{
  const board=[8,9,10,11,12];
  expect(categoryOf(showdown('holdem',[13,14],board).high)).toBe(8);
  expect(categoryOf(showdown('omaha',[13,14,19,22],board).high)).toBeLessThan(8);
  const low=showdown('omaha-eight',[12,0,32,40],[14,28,42,8,10]);
  expect(Number.isFinite(low.low)).toBe(true);
  expect(showdown('omaha-eight',[9,10,11,12],[14,28,42,8,10]).low).toBe(-Infinity);
  expect(highFive([12,0,1,2,3])).toBeLessThan(highFive([0,1,2,3,4]));
  expect(showdown('triple-draw',[12,13,27,41,3],[]).high).toBeGreaterThan(showdown('triple-draw',[0,14,28,42,4],[]).high);
});
it('removes rake once, splits high/low side pots, and returns uncalled chips in full',()=>{
  const p=(paid:number,high:number,low:number)=>({paid,folded:false,high,low});
  const result=splitPots([p(100,9,-Infinity),p(245,8,5),p(400,7,5)],0,1000,50);
  expect(result.rake).toBe(50);
  expect(result.awards.reduce((a,b)=>a+b,0)).toBe(695);
  expect(result.pots.map(p=>p.amount)).toEqual([300,290,155]);expect(result.pots[2]!.awards[2]).toBe(155);
});
it('enumerates the standard five-card hand distribution',()=>{
  const counts=Array<number>(9).fill(0);
  for(let a=0;a<48;a++)for(let b=a+1;b<49;b++)for(let c=b+1;c<50;c++)
    for(let d=c+1;d<51;d++)for(let e=d+1;e<52;e++)counts[categoryOf(highFive([a,b,c,d,e]))]!++;
  expect(counts).toEqual([1302540,1098240,123552,54912,10200,5108,3744,624,40]);
},60000);
it('restores every mixed-game street and tournament stack from the saved round',()=>{
  for(const id of ['holdem','omaha','omaha-eight','horse','eight-game','noon-turbo','evening-turbo','deepstack','sit-and-go','capybara-classic'] as const){
    const profile={...programs.profiles[id],id} as TableProfile,stake=profile.minCents;
    const state:StationState={sequence:0,memory:{}},rng=createRng(id);
    let step=pokerRoomAdapter.start(profile,profile.bets[0]!,stake,rng,state);
    const games=new Set<string>();
    for(let n=0;n<3500 && step.grossCents===undefined;n++){
      state.memory=step.state!;state.shared=step.shared!;
      const actions=step.actions!;
      const action=(actions.includes('Next hand') && games.size>=(id==='eight-game'?8:id==='horse'?5:1) && actions.includes('Cash out'))?'Cash out':
        actions.find(a=>['Draw','Check','Call','Next hand'].includes(a))!;
      games.add(step.pieces.find(p=>p.label==='Game')!.value.split(' · ')[0]!);
      const round={id:1,profileId:id,bet:profile.bets[0]!,stakeCents:stake,step:n,pieces:step.pieces,actions,privateState:structuredClone(step.privateState!)};
      step=pokerRoomAdapter.act!(profile,round,action,rng,state);
    }
    expect(step.grossCents,id).toBeTypeOf('number');
    if('entryCents' in programs.profiles[id])expect([0,stake*3]).toContain(step.grossCents);
  }
});
