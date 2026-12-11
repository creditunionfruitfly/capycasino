import {expect,it} from 'vitest';
import profiles from '../../data/floor-programs.json' with {type:'json'};
import cfg from '../../data/poker-room.json' with {type:'json'};
import {pokerRoomAdapter} from '../../src/games/poker-room.ts';
import {nextPokerEvent,pokerEventKey,pokerStartLabel} from '../../src/games/poker-schedule.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {createRng} from '../../src/core/rng.ts';
import type {StationState} from '../../src/games/station-types.ts';

it('derives the next advertised tournament from play ticks, including exact boundaries and early entries',()=>{
  const cadence=cfg.tournamentSchedule;
  expect(Object.keys(cadence).sort()).toEqual(['capybara-classic','deepstack','evening-turbo','noon-turbo']);
  for(const [id,{periodTicks:t,offsetTicks:o}] of Object.entries(cadence)){
    expect(nextPokerEvent(id,0)).toEqual({number:1,tick:o});
    expect(nextPokerEvent(id,o)).toEqual({number:1,tick:o});
    expect(nextPokerEvent(id,o+1)).toEqual({number:2,tick:o+t});
    expect(nextPokerEvent(id,o+2*t)).toEqual({number:3,tick:o+2*t});
    expect(nextPokerEvent(id,0,4)).toEqual({number:5,tick:o+4*t});
  }
  expect(nextPokerEvent('sit-and-go',101,3)).toEqual({number:4,tick:101});
  expect(nextPokerEvent('holdem',101)).toBeUndefined();
  expect(()=>nextPokerEvent('sit-and-go',101,Number.MAX_SAFE_INTEGER)).toThrow();
  expect(pokerStartLabel(30*86400)).toBe('Day 2 00:00');
});

it('persists a shared event ordinal, honors a legacy local ordinal, and leaves other resort clocks alone',()=>{
  const p={...profiles.profiles['noon-turbo'],id:'noon-turbo'};
  const s={sequence:0,memory:{'event-noon-turbo':3},shared:{unrelatedMeter:1234},tick:37};
  const first=pokerRoomAdapter.start(p,'Enter',p.entryCents,createRng(1),s);
  const expected=nextPokerEvent(p.id,37,3)!;
  expect(first.shared?.[pokerEventKey(p.id)]).toBe(4);
  expect(first.pieces).toContainEqual({kind:'message',label:'Tournament',value:'Event 4 · '+pokerStartLabel(expected.tick)});
  const another:StationState=JSON.parse(JSON.stringify({...s,memory:{},shared:first.shared}));
  const next=pokerRoomAdapter.start(p,'Enter',p.entryCents,createRng(2),another);
  expect(next.shared?.[pokerEventKey(p.id)]).toBe(5);
  expect(next.shared?.unrelatedMeter).toBe(1234);
  expect(s.tick).toBe(37);
  expect(s.shared).toEqual({unrelatedMeter:1234});
});

it('serves a free tea without revealing cards, changing stacks, or shifting subsequent deals and opponents',()=>{
  const p={...profiles.profiles.holdem,id:'holdem'},base=p.minCents;
  const cmd={station:'poker-test',profileId:p.id,sequence:0,step:0,bet:p.bets[0]!,stakeCents:base};
  const start=wagerTransition('tea-at-the-felt',1_000_000,{},cmd,p,pokerRoomAdapter);
  type Receipt=typeof start;
  const act=(last:Receipt,action:string)=>wagerTransition('tea-at-the-felt',last.balanceCents,JSON.parse(JSON.stringify(last.wagers)),
    {...cmd,sequence:last.round.id,step:last.round.step,action},p,pokerRoomAdapter);
  let plain=start,served=act(start,'Order citrus tea');
  expect(served.balanceCents).toBe(plain.balanceCents);
  expect(served.round.stakeCents).toBe(base);
  expect(served.round.pieces.filter(x=>x.label!=='Citrus tea')).toEqual(plain.round.pieces);
  expect(served.round.pieces).toContainEqual({kind:'message',label:'Citrus tea',value:'Complimentary cup served'});
  expect(()=>act(served,'Order citrus tea')).toThrow();
  for(let i=0;i<16 && plain.round.grossCents===undefined;i++){
    const action=['Check','Call','Draw','Next hand'].find(a=>plain.round.actions.includes(a))!;
    plain=act(plain,action);served=act(served,action);
    expect(served.balanceCents).toBe(plain.balanceCents);
    expect(served.round.pieces.filter(x=>x.label!=='Citrus tea')).toEqual(plain.round.pieces);
    expect(served.round.actions).toEqual(plain.round.actions.filter(a=>a!=='Order citrus tea'));
    if(plain.round.privateState.room)expect(served.round.privateState.room).toEqual({...plain.round.privateState.room as object,teaServed:true});
  }
});
