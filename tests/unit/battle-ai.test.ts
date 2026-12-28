import {expect,it,vi} from 'vitest';
import {createRng} from '../../src/core/rng.ts';
import {bestHigh} from '../../src/games/poker-hands.ts';
import {actor,plan,sleeve} from '../../src/battle/ai.ts';
import {estimate,rankSeven} from '../../src/battle/equity.ts';

it('agrees with the table evaluator including two trips, three pairs, wheels and a board straight flush',()=>{
  const fixtures=[
    [0,13,26,2,15,28,5], [5,18,7,20,10,23,0], [12,0,14,28,42,16,5],
    [8,9,10,11,12,23,36], [12,0,1,2,3,8,22], [12,25,38,51,5,18,31],
    [9,7,1,5,4,2,11], [12,25,1,14,10,9,8],
  ];
  const rng=createRng('seven');
  for(let i=0;i<512;i++){
    const hand=new Set<number>();
    while(hand.size<7)hand.add(rng.int(0,51));
    fixtures.push([...hand]);
  }
  for(const cards of fixtures)expect(rankSeven(cards),cards.join()).toBe(bestHigh(cards));
});

const royal={hole:[11,12],board:[8,9,10,13,26]};
const split={hole:[13,27],board:[8,9,10,11,12]};
it('ties unused kickers after a pair, two pairs or trips',()=>{
  for(const cards of [[1,36,35,40,28,51,32],[1,14,27,12,36,35,32],[1,14,10,23,12,35,32]]){
    const changed=[...cards.slice(0,6),30];
    const rank=bestHigh(cards);
    expect(rankSeven(cards)).toBe(rank);
    expect(rankSeven(changed)).toBe(rank);
    expect(bestHigh(changed)).toBe(rank);
  }
});

it('deals 200 independent run-outs per choice from visible cards and the owner’s discard alone',()=>{
  const rng=createRng('unknown'),roll=vi.spyOn(rng,'int');
  expect(estimate(split,rng)).toBe(.5);
  expect(roll).toHaveBeenCalledTimes(200*2);
  expect(roll).toHaveBeenNthCalledWith(1,0,44);
  expect(roll).toHaveBeenNthCalledWith(2,1,44);
  roll.mockClear();
  expect(estimate({...royal,discarded:22},rng)).toBe(1);
  expect(roll).toHaveBeenNthCalledWith(1,0,43);
  roll.mockClear();
  const chance=estimate({hole:[0,13],board:[]},rng);
  expect(roll).toHaveBeenCalledTimes(200*7);
  expect(chance).toBeGreaterThan(0);
  expect(chance).toBeLessThan(1);
  // The decision signature intentionally contains neither the deal nor the
  // player's cards. Different unseen cards cannot affect the same street.
  const pick=(player:number[])=>{
    const table={...royal,player};
    return plan('knuckles',table,40,createRng('same'));
  };
  expect(pick([0,1])).toEqual(pick([15,18]));
});

it('honors all five profiles and makes the tell noisy, including sleeve feints',()=>{
  const actors=['mudslide','pinstripe','knuckles','lefty','accountant'] as const;
  expect(actors.map(id=>actor(id).nerve)).toEqual([60,80,100,110,140]);
  const rng=createRng('late shift');
  let sips=0,bluffs=0,raises=0,twitches=0,palms=0;
  for(let i=0;i<160;i++){
    const turn=rng.fork(String(i));
    const mud=plan('mudslide',split,40,turn),pin=plan('pinstripe',split,40,turn);
    if(!mud.calls20)throw Error('Mudslide folded a split board');
    if(mud.tell)sips++;
    if(pin.move!=='check')bluffs++;
    const heavy=plan('knuckles',royal,40,turn);
    if(heavy.move==='raise20')raises++;
    const tight=plan('accountant',split,40,turn);
    if(tight.calls10 || tight.calls20)throw Error('The Accountant ignored the size threshold');
  }
  for(let i=0;i<4000;i++){
    const twitch=sleeve({hole:[11,3],board:[]},rng.fork('paw'+i));
    if(twitch.tell)twitches++;
    if(twitch.swap!==undefined){
      if(!twitch.tell||twitch.swap!==1)throw Error('Unannounced or invalid palm');
      palms++;
    }
  }
  expect(sips/160).toBeGreaterThan(.65);expect(sips/160).toBeLessThan(.95);
  expect(bluffs/160).toBeGreaterThan(.25);expect(bluffs/160).toBeLessThan(.65);
  expect(raises/160).toBeGreaterThan(.7);
  expect(palms/twitches).toBeGreaterThan(.72);expect(palms/twitches).toBeLessThan(.88);
});
