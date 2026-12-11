import { expect, it } from 'vitest';
import programs from '../../data/floor-programs.json' with {type:'json'};
import {createRng} from '../../src/core/rng.ts';
import {dealerGames} from '../../src/games/dealer-games.ts';
import {spanishBonus} from '../../src/games/dealer-blackjack.ts';
import {threeCard} from '../../src/games/dealer-carnival.ts';
import {paiHigh, settings, houseWay, paiNet} from '../../src/games/dealer-pai-gow.ts';
import {categoryOf} from '../../src/games/poker-hands.ts';
import type {GameStep, StationRound, StationState} from '../../src/games/station-types.ts';

const rng=createRng('regressions');
function table(key:keyof typeof programs.profiles, order:number[], bet='Main', base=100, side:Record<string,number>={}) {
  const profile=programs.profiles[key], game=dealerGames[profile.gameId]!;
  const state:StationState & {sideBets:Record<string,number>}={sequence:0,memory:{shoeKey:profile.title,shoe:[...Array(104).fill(1),...order.reverse()]},sideBets:side};
  let result=game.start(profile,bet,base,rng,state), stake=base+(result.extraStakeCents??0);
  function act(action:string) {
    expect(result.actions).toContain(action);
    const round={privateState:result.privateState??{},pieces:result.pieces,stakeCents:stake} as StationRound;
    result=game.act!(profile,round,action,rng,state);
    stake+=result.extraStakeCents??0;
    return result;
  }
  return {first:result,act,stake:()=>stake};
}
it('peeks privately, exposes only dealer upcard and settles a split with side wager once',()=>{
  const t=table('shoe-blackjack',[6,4,19,8,2,9,8,10], 'Main', 100,{'Yuzu Pair':100});
  expect(t.first.pieces.filter(p=>p.label.startsWith('Dealer') && p.value!=='Back')).toHaveLength(1);
  t.act('Split'); t.act('Stand');
  const result=t.act('Stand');
  expect(t.stake()).toBe(300);
  // Dealer 6 + 10 + 10 busts. A rank match returns 13 units on the side.
  expect(result.grossCents).toBe(1700);
});
it('resolves natural ties using the table rules and supports VIP surrender',()=>{
  expect(table('shoe-blackjack',[12,25,11,10]).first.grossCents).toBe(100);
  expect(table('yuzu-21',[12,25,11,10]).first.grossCents).toBe(250);
  expect(table('vip-double-blackjack',[6,10,7,6]).act('Surrender').grossCents).toBe(50);
  expect(table('shoe-blackjack',[6,10,7,6]).first.actions).not.toContain('Surrender');
});
it('funds eligible Free Bet doubles and splits, and pushes on a dealer 22',()=>{
  const double=table('free-soak',[2,3,4,11,8,5]); // hard ten doubles to 20; dealer 15+7 busts at 22
  expect(double.act('Double').grossCents).toBe(100);
  expect(double.stake()).toBe(100);
  const split=table('free-soak',[12,4,25,8,9,9,9]);
  expect(split.act('Split').grossCents).toBe(300);
  expect(split.stake()).toBe(100);
});
it('counts Spanish bonus hands and double rescue, including split hand exclusions',()=>{
  const pays=programs.profiles['yuzu-21'].bonus21;
  expect(spanishBonus([43,44,45],pays)).toBe(3);
  expect(spanishBonus([4,5,6],pays)).toBe(2);
  expect(spanishBonus([4,18,32],pays)).toBe(1.5);
  const t=table('yuzu-21',[1,6,4,10,3,2]);
  expect(t.act('Double').actions).toContain('Rescue');
  expect(t.act('Rescue').grossCents).toBe(100);
});
it('reserves the second war stake, burns three and awards both stakes plus one ante for a second tie',()=>{
  const t=table('capy-war',[10,23,0,1,2,12,25]);
  expect(t.act('War').grossCents).toBe(300);
  expect(t.stake()).toBe(200);
});
it('distinguishes three-card straights, flushes, ace-low and king-ace-two',()=>{
  expect(threeCard([26,40,2])).toBeGreaterThan(threeCard([12,0,7]));
  expect(threeCard([12,26,40])).toBeLessThan(threeCard([26,40,2]));
  expect(Math.floor(threeCard([11,25,26])/4096)).toBe(0);
});
it('plays every carnival main bet through a decision and never exposes a private card early',()=>{
  for(const [id,actions,bet] of [
    ['tri-paw',['Play'],'Ante'],['hot-spring-holdem',['Check','Check','Play'],'Ante + Blind'],
    ['let-it-soak',['Pull back','Pull back'],'Three equal bets'],['pantanal-stud',['Raise 1×','Raise 2×','Raise 3×'],'Ante'],
    ['pai-gow',['House way'],'Main'],['open-pai-gow',['House way'],'Main'],
  ] as const){
    const t=table(id,[],bet);
    if(id!=='open-pai-gow')expect(t.first.pieces.some(p=>(p.label.startsWith('Dealer') || p.label.startsWith('Board')) && p.value!=='Back')).toBe(false);
    let r:GameStep=t.first;
    for(const action of actions)r=t.act(action);
    expect(Number.isSafeInteger(r.grossCents)).toBe(true);
    if(id==='let-it-soak')expect(r.grossCents!).toBeGreaterThanOrEqual(200);
  }
});
it('rejects fouled Pai Gow settings and treats the joker as an ace or straight/flush completion',()=>{
  expect(categoryOf(paiHigh([12,25,38,51,52]))).toBe(9);
  expect(categoryOf(paiHigh([5,6,8,9,52]))).toBe(8);
  expect(categoryOf(paiHigh([0,14,28,42,52]))).toBe(4);
  expect(categoryOf(paiHigh([0,13,26,40,52]))).toBe(3);
  const choices=settings([0,13,26,7,11,45,52]);
  expect(choices.every(c=>c.high>=c.low)).toBe(true);
  const set=houseWay(choices);
  expect(paiNet(set,set,false,true)).toBe(-1);
  const t=table('pai-gow',[]);
  const editor=t.act('Set hands');
  expect(editor.actions!.length).toBeGreaterThan(1);
  expect(t.act(editor.actions![1]!).grossCents).toBeDefined();
});

it('recovers a complete saved round for each dealer profile with identical pieces, shoe, stake and credit',async()=>{
  const {wagerTransition}=await import('../../src/games/station-ledger.ts');
  for(const [id,profile] of Object.entries(programs.profiles)){
    const adapter=dealerGames[profile.gameId];
    if(!adapter)continue;
    const base=profile.minCents, initial=20_000_000;
    const cmd={station:'dealer',profileId:id,sequence:0,step:0,bet:profile.bets[0]!,stakeCents:base};
    let result=wagerTransition('dealer-profile-parity',initial,{},cmd,profile,adapter);
    const committed=result.round.pieces;
    expect(committed.some(piece=>piece.kind==='card')).toBe(true);
    while(result.round.grossCents===undefined){
      const before=result;
      const choices=before.round.actions;
      const action=['Stand','Play','House way','War','Let ride','Raise 1×','Check'].find(a=>choices.includes(a))??choices[0]!;
      const decision={...cmd,action,sequence:before.round.id,step:before.round.step};
      result=wagerTransition('dealer-profile-parity',before.balanceCents,before.wagers,decision,profile,adapter);
      const recovered=wagerTransition('dealer-profile-parity',before.balanceCents,JSON.parse(JSON.stringify(before.wagers)),decision,profile,adapter);
      expect(recovered).toEqual(result);
      expect(()=>wagerTransition('dealer-profile-parity',result.balanceCents,result.wagers,decision,profile,adapter)).toThrow();
    }
    expect(result.balanceCents).toBe(initial-result.round.stakeCents+result.round.grossCents);
    expect(result.round.pieces.some(piece=>piece.kind==='card')).toBe(true);
  }
});
it('keeps the stud side wager funded through folds and carries its shared meter between titles',()=>{
  let shared={};
  for(const key of ['pantanal-stud','let-it-soak'] as const){
    const profile=programs.profiles[key], adapter=dealerGames[profile.gameId]!;
    const state={sequence:0,memory:{},shared,sideBets:{Progressive:100}};
    const deal=adapter.start(profile,profile.bets[0]!,500,rng,state);
    expect(deal.extraStakeCents).toBe(key==='let-it-soak'?1100:100);
    expect(deal.shared?.studProgressiveCents).toBe(key==='let-it-soak'?1000160:1000080);
    shared=deal.shared!;
    if(key==='pantanal-stud'){
      const fold=adapter.act!(profile,{privateState:deal.privateState,pieces:deal.pieces,stakeCents:600} as StationRound,'Fold',rng,state);
      expect(fold.pieces.filter(p=>p.kind==='card')).toHaveLength(5);
      expect(fold.grossCents).toBe(deal.privateState!.sideGross);
    }
  }
});

it('claims one stud progressive ticket against the updated shared meter, even on a fold',()=>{
  const profile=programs.profiles['pantanal-stud'], game=dealerGames[profile.gameId]!;
  for(const [ordered,expected,remaining] of [
    [[8,9,10,11,12],1234647,1000000],[[0,1,2,3,4],123464,1111183],
    [[0,13,26,39,1],10000,1234647],[[0,13,26,1,14],2000,1234647],[[0,2,5,8,12],500,1234647],
  ] as const){
    const deck=Array.from({length:52},(_,i)=>i);
    let draws=0;
    const fixed={...rng,int:(_lo:number,i:number)=>{
      const card=ordered[draws++];
      const j=card===undefined?i:deck.indexOf(card);
      [deck[j],deck[i]]=[deck[i]!,deck[j]!];
      return j;
    }};
    const state={sequence:0,memory:{},shared:{studProgressiveCents:1234567},sideBets:{Progressive:100}};
    const start=game.start(profile,'Ante',500,fixed,state);
    expect(start.shared!.studProgressiveCents).toBe(remaining);
    const fold=game.act!(profile,{pieces:start.pieces,privateState:start.privateState,stakeCents:600} as StationRound,'Fold',rng,state);
    expect(fold.grossCents).toBe(expected);
    expect(fold.shared).toBeUndefined();
  }
});

it('continues dealt pitch shoes and reshuffles only before a deal below the cut',async()=>{
  const {shoe,draw,blackjackReserve,cutPosition}=await import('../../src/games/dealer-shoe.ts');
  expect([1,2,6].map(blackjackReserve)).toEqual([30,40,61]);
  for(const [key,cut] of [
    ['pitch-blackjack',30],['vip-double-blackjack',40],['shoe-blackjack',78],['vip-shoe-blackjack',78],
    ['free-soak',78],['yuzu-21',72],['capy-war',78],['mini-baccarat',104],['ez-baccarat',104],
  ] as const){
    const p=programs.profiles[key],state:StationState={sequence:0,memory:{}};
    expect(cutPosition(p)).toBe(cut);
    const first=shoe(p,state,rng);
    if(p.gameId.includes('blackjack')||p.gameId==='spanish-21')expect(cut).toBeGreaterThanOrEqual(blackjackReserve(p.decks));
    draw(first,first.length-cut);
    expect(shoe(p,state,rng)).toBe(first);
    const saved:StationState=JSON.parse(JSON.stringify(state));
    expect(shoe(p,saved,rng)).toEqual(first);
    draw(first,1);const second=shoe(p,state,rng);
    expect(second).not.toBe(first);expect(second).toHaveLength((p.gameId==='spanish-21'?48:52)*p.decks);
  }
});
