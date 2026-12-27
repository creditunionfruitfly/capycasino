import {expect,it} from 'vitest';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import type {DealerProfile} from '../../src/games/dealer-shoe.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {visibleRound} from '../../src/games/station-types.ts';
import {cardSignals,shoeRead} from '../../src/heat/cards.ts';

const stake=500,bank=100000,station='table',shoe='shoe-blackjack';
function open(order:number[],hiLo=0,id=shoe,side=0,enabled=true) {
  const p:DealerProfile=resolveProfile(id)!;
  const deck=Array.from({length:p.decks!*52},(_,i)=>i%52).filter(c=>p.gameId!=='spanish-21'||c%13!==8);
  for(const c of order)deck.splice(deck.indexOf(c),1);
  const remaining=p.decks===1?36:p.decks===2?52:208;
  const memory={shoeKey:id,hiLo,shoe:[...deck.slice(0,remaining+4-order.length),...order.slice().reverse()]};
  const cmd={station,profileId:id,sequence:0,step:0,bet:'Main',stakeCents:p.minCents,
    sideBets:side?{'Yuzu Pair':side}:undefined};
  return wagerTransition('grotto',bank,{[station]:{sequence:0,memory}},cmd,p,adapterFor(p)!,0,enabled?{heat:0}:undefined);
}
type Deal=ReturnType<typeof open>;
function act(before:Deal,action:string,funds=before.balanceCents) {
  const {profileId,bet,stakeCents,id,step}=before.round,p=resolveProfile(profileId)!;
  return wagerTransition('grotto',funds,before.wagers,{station,profileId,bet,stakeCents,sequence:id,step,action},p,adapterFor(p)!);
}
const index=(d:Deal,a:string)=>cardSignals(resolveProfile(d.round.profileId)!,d.wagers[station],a).indexPlay;

it('keeps the same choice, count and public layout until the actual ace peek',()=>{
  const natural=open([6,12,5,10],13),safe=open([6,12,5,7],13);
  expect(visibleRound(natural.round)).toEqual(visibleRound(safe.round));
  expect(natural.round.actions).toEqual(['No insurance','Insurance','Stand']);
  expect(natural.round.pieces.at(-1)?.value).toContain('CB$ 2.50');
  expect(natural.balanceCents).toBe(bank-stake);
  expect(natural.round.grossCents).toBeUndefined();
  const read=shoeRead(natural.wagers,station,resolveProfile(shoe)!,0)!;
  expect(read).toMatchObject({running:12,trueCount:3,remaining:208});
  expect(read).toEqual(shoeRead(safe.wagers,station,resolveProfile(shoe)!,0));
  expect(index(natural,'Insurance')).toBe(true);
  expect(index(safe,'No insurance')).toBe(false);
  expect(index(open([6,12,5,10],12),'Insurance')).toBe(false);
  expect(()=>act(natural,'Hit')).toThrow(/unavailable/);
  expect(()=>act(natural,'Insurance',249)).toThrow(/Insufficient/);
  expect(act(natural,'No insurance',0).balanceCents).toBe(0);
  expect(act(natural,'Insurance').balanceCents).toBe(bank);
  const bought=act(JSON.parse(JSON.stringify(safe)),'Insurance');
  expect(bought.round.stakeCents).toBe(750);
  expect(bought.round.actions).toContain('Hit');
  expect(()=>act(bought,'Insurance')).toThrow(/unavailable/);
  expect(act(bought,'Stand').balanceCents).toBe(bank-750);
  expect(natural.round.actions).toContain('Insurance');
});

it('pays exactly 2 to 1 on half of Main and preserves original natural and pair pay tables',()=>{
  const tied=act(open([12,25,11,10]),'Insurance');
  const won=act(open([12,25,11,7]),'Insurance');
  expect([tied.balanceCents,won.balanceCents]).toEqual([bank+stake,bank+stake]);
  expect(act(open([12,25,11,10],0,'yuzu-21'),'Insurance').round.grossCents).toBe(1250+750);
  const pair=act(open([6,12,19,11],0,shoe,100),'Insurance');
  expect(pair.round).toMatchObject({stakeCents:850,grossCents:1300+750});
  expect(pair.balanceCents).toBe(bank-850+2050);
});

it('declines to exactly the old deal, including Stand, on every US hole-card profile',()=>{
  for(const id of [shoe,'pitch-blackjack','vip-double-blackjack','vip-shoe-blackjack','yuzu-21','free-soak']){
    const order=[6,12,5,7];
    const first=open(order,0,id),plain=open(order,0,id,0,false);
    expect(plain.round.actions).not.toContain('Insurance');
    const declined=act(first,'No insurance');
    expect({...declined.round,step:0}).toEqual(plain.round);
    expect(declined.wagers[station]!.memory).toEqual(plain.wagers[station]!.memory);
    expect(declined.balanceCents).toBe(plain.balanceCents);
    expect(act(first,'Stand')).toEqual(act(plain,'Stand'));
    expect(open([6,11,5,12],0,id).round.actions).toEqual([]);
  }
});

it('compares the current exposed count, legal action, side of the index and table rules',()=>{
  const hard=[8,11,4,5];
  expect(index(open(hard,1),'Stand')).toBe(false);
  expect(index(open(hard,2),'Stand')).toBe(true);
  expect(index(open(hard,2),'Hit')).toBe(false);
  expect(index(open([12,8,3,7],9),'Stand')).toBe(false);
  expect(index(open([6,11,19,5],12),'Stand')).toBe(false);
  expect(index(open(hard,9,'vip-shoe-blackjack'),'Stand')).toBe(false);
  expect(index(open([8,11,2,5],13,'vip-shoe-blackjack'),'Surrender')).toBe(true);
  expect(index(open([8,2,0,4],-2),'Hit')).toBe(true);
  expect(index(open([8,2,0,4],-1),'Hit')).toBe(false);
  expect(index(open([8,4,11,9],17),'Split')).toBe(true);
  expect(index(open([2,9,4,4],15),'Double')).toBe(true);
  expect(index(open([2,9,4,4],15,'free-soak'),'Double')).toBe(false);
  expect(index(open(hard,17,'free-soak'),'Stand')).toBe(true);
  expect(index(open([6,12,5,10],13,'yuzu-21'),'Insurance')).toBe(false);
  expect(index(open([6,12,5,10],37,'yuzu-21'),'Insurance')).toBe(true);
  expect(index(act(open(hard,2),'Stand'),'Stand')).toBe(false);
});
