import {expect,it} from 'vitest';
import {freshRun} from '../../src/core/player-run.ts';
import {createRng} from '../../src/core/rng.ts';
import {adapterFor,rawAdapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {crapsAdapter,crapsSpotOptions} from '../../src/games/floor-craps.ts';
import {visibleRound,type GameAdapter,type SpotStake} from '../../src/games/station-types.ts';
import {validLedger,wagerTransition,type WagerCommand} from '../../src/games/station-ledger.ts';
import {migrateSave} from '../../src/save/store.ts';

const spot=(bet:string,stakeCents:number):SpotStake=>({bet,stakeCents});
function opening(id:string,spots:SpotStake[]):WagerCommand {
  return {station:'physical-table',profileId:id,sequence:0,step:0,bet:spots[0]!.bet,
    stakeCents:spots.reduce((sum,s)=>sum+s.stakeCents,0),spots};
}
const bank=2_000_000;
it.each([
  ['american-roulette',[spot('Red',500),spot('Straight 00',700),spot('Dozen 2',900)]],
  ['vip-roulette',[spot('Red',10000),spot('Black',10100),spot('Straight 0',10200)]],
  ['money-wheel',[spot('1',100),spot('2',200),spot('Golden Yuzu',900)]],
  ['sic-bo',[spot('Small',500),spot('Single number 2',600),spot('Total 8',700)]],
  ['mini-baccarat',[spot('Banker',1000),spot('Player',1100),spot('Tie',1200)]],
  ['ez-baccarat',[spot('Player',1000),spot('Banker',1500)]],
] as const)('%s uses exactly the single-draw result, shoe and individual payouts for every spot',(id,layout)=>{
  const p=resolveProfile(id)!,game=rawAdapterFor(p)!,cmd=opening(id,[...layout]);
  for(let seed=0;seed<120;seed++){
    const run=(command:WagerCommand)=>wagerTransition(String(seed),bank,{},command,p,game);
    const combined=run(cmd);
    let gross=0;
    for(const s of layout){
      const one=run({...cmd,...s,spots:undefined});
      expect(combined.round.pieces.filter(v=>v.kind!=='chips')).toEqual(one.round.pieces);
      expect(combined.wagers[cmd.station]!.memory).toEqual(one.wagers[cmd.station]!.memory);
      expect(combined.round.pieces).toContainEqual({kind:'chips',label:s.bet+' gross',value:String(one.round.grossCents)});
      gross+=one.round.grossCents!;
    }
    expect(combined.round.grossCents).toBe(gross);
    expect(combined.balanceCents).toBe(bank-cmd.stakeCents+gross);
  }
});

it('commits the physical layout and the numeric stadium ticket against one locked American draw',()=>{
  const id='american-roulette',p=resolveProfile(id)!,game=adapterFor(p)!;
  const c={...opening(id,[spot('Red',500),spot('Black',500),spot('Straight 00',700)]),station:'table-2.3_6.1'};
  const first=wagerTransition('shared layout',bank,{},c,p,game,5);
  expect(first.balanceCents).toBe(bank-1700);expect(first.round.grossCents).toBeUndefined();
  const receipt=visibleRound(first.round);
  expect(receipt.pieces.map(x=>x.kind)).toEqual(['ticket']);
  receipt.spots![0]!.stakeCents=1;
  expect(first.round.spots).toEqual(c.spots);
  const stadium=resolveProfile('stadium-roulette')!;
  const etg={station:'electronic',profileId:stadium.id,sequence:0,step:0,bet:'Red',stakeCents:100};
  const single=wagerTransition('shared layout',first.balanceCents,first.wagers,etg,stadium,adapterFor(stadium)!,10);
  const saved=migrateSave(JSON.parse(JSON.stringify({...freshRun('shared layout'),balanceCents:single.balanceCents,wagers:single.wagers})))!;
  const reveal={...c,sequence:1,action:'Reveal',spots:undefined};
  const paid=wagerTransition(saved.seed,saved.balanceCents,saved.wagers,reveal,p,game,300);
  const terminal=wagerTransition(saved.seed,paid.balanceCents,paid.wagers,{...etg,sequence:1,action:'Reveal'},stadium,adapterFor(stadium)!,300);
  const pocket=paid.round.pieces.find(v=>v.kind==='pocket')!;
  expect(terminal.round.pieces).toContainEqual(pocket);
  expect(terminal.balanceCents).toBe(bank-1800+paid.round.grossCents!+terminal.round.grossCents!);
  expect(()=>wagerTransition(saved.seed,paid.balanceCents,paid.wagers,reveal,p,game,301)).toThrow();
  expect(paid.round.spots).toEqual(c.spots);
});

function throwDice(a:number,b:number):GameAdapter {
  const dice=()=>{const faces=[a,b];return {...createRng('test die'),int:()=>faces.shift()!};};
  return {...crapsAdapter,start:(p,name,stake,_rng,state)=>crapsAdapter.start(p,name,stake,dice(),state),
    act:(p,r,action,_rng,state)=>crapsAdapter.act!(p,r,action,dice(),state)};
}
it('continues a single craps roll with differently sized line, odds, come and place contracts',()=>{
  const p=resolveProfile('craps')!,c=opening(p.id,[spot('Pass',500),spot('Place 6',600),spot('Don’t pass',500)]);
  const roll=wagerTransition('rail',bank,{},c,p,throwDice(2,2));
  expect(crapsSpotOptions(p,roll.wagers[c.station])).toContain('Odds 3');
  expect(crapsSpotOptions(p,roll.wagers[c.station])).not.toContain('Pass');
  const additions=opening(p.id,[spot('Odds 1',500),spot('Odds 3',500),spot('Come',700),spot('Place 6',600)]);
  const cmd={...additions,action:'Roll',sequence:1};
  const second=wagerTransition('rail',roll.balanceCents,roll.wagers,cmd,p,throwDice(3,3));
  expect(second.round.pieces.filter(v=>v.kind==='die')).toHaveLength(2);
  expect(second.round.pieces).toContainEqual({kind:'chips',label:'Place 6 gross',value:'2600'});
  expect(second.balanceCents).toBe(bank-3900);
  expect(second.round.spots).toContainEqual(spot('Place 6',1200));
  const final=wagerTransition('rail',second.balanceCents,JSON.parse(JSON.stringify(second.wagers)),
    {...cmd,step:1,spots:undefined},p,throwDice(2,5));
  expect(final.round.stakeCents).toBe(3900);expect(final.round.grossCents).toBe(4350);
  expect(final.balanceCents).toBe(bank+450);expect(validLedger(final.wagers)).toBe(true);
  expect(()=>wagerTransition('rail',final.balanceCents,final.wagers,cmd,p,throwDice(2,5))).toThrow();
});

it('rejects the whole layout on a stale, unsupported, over-limit, unaffordable or illegal spot',()=>{
  const p=resolveProfile('euro-roulette')!,game=rawAdapterFor(p)!,c=opening(p.id,[spot('Red',500),spot('Black',600)]);
  const rejects=(bad:WagerCommand,available=bank)=>expect(()=>wagerTransition('reject',available,{},bad,p,game)).toThrow();
  for(const s of [spot('Red',0),spot('Red',499),spot('Red',599),spot('Red',500.5),spot('Straight 00',500),spot('Black',500)])
    rejects(opening(p.id,[s,spot('Black',500)]));
  rejects({...c,spots:[]});rejects({...c,stakeCents:500});rejects({...c,sequence:1});rejects(c,1000);
  rejects(opening(p.id,[spot('Red',p.maxCents),spot('Black',500)]));
  const dealer=resolveProfile('shoe-blackjack')!,bet=dealer.bets[0]!;
  expect(()=>wagerTransition('reject',bank,{},opening(dealer.id,[spot(bet,dealer.minCents)]),dealer,adapterFor(dealer)!)).toThrow();
  const rail=resolveProfile('craps')!,r=opening(rail.id,[spot('Pass',500)]);
  const point=wagerTransition('reject',bank,{},r,rail,throwDice(3,3)),before=JSON.stringify(point.wagers);
  for(const extra of [spot('Odds 1',600),spot('Odds 2',500),spot('Pass',500),spot('Place 5',rail.maxCents)]){
    const add={...opening(rail.id,[extra]),sequence:1,action:'Roll'};
    expect(()=>wagerTransition('reject',point.balanceCents,point.wagers,add,rail,throwDice(2,5))).toThrow();
    expect(JSON.stringify(point.wagers)).toBe(before);
  }
});
