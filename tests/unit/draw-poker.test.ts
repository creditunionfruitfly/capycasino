import {expect,it} from 'vitest';
import {drawPokerAdapter,evaluateDraw} from '../../src/games/draw-poker.ts';
import {createRng} from '../../src/core/rng.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import catalog from '../../data/floor-programs.json' with {type:'json'};
it('ranks court pairs, bonus quads, wild royals, wheel straights and full houses',()=>{
  expect(evaluateDraw('jacks-or-better',[9,22,0,4,8]).multiplier).toBe(1);
  expect(evaluateDraw('jacks-or-better',[12,0,1,2,3]).multiplier).toBe(50);
  expect(evaluateDraw('bonus-poker',[12,25,38,51,1]).multiplier).toBe(80);
  expect(evaluateDraw('deuces-wild',[0,9,10,11,12]).multiplier).toBe(25);
  expect(evaluateDraw('deuces-wild',[0,13,26,39,12]).multiplier).toBe(200);
  expect(evaluateDraw('deuces-wild',[0,1,14,3,16]).multiplier).toBe(4);
  expect(evaluateDraw('deuces-wild',[9,22,8,21,31]).multiplier).toBe(0);
});
it('persists held card identity and hides all 47 potential replacements until draw',()=>{
  const p={...catalog.profiles['jacks-or-better'],id:'jacks-or-better'};
  const cmd={station:'bank-9',profileId:p.id,sequence:0,step:0,bet:'Hand',stakeCents:25};
  const initial=wagerTransition('x',500,{},cmd,p,drawPokerAdapter);
  expect(initial.round.pieces).toHaveLength(5);expect(initial.round.privateState.deck).toHaveLength(47);
  const held=wagerTransition('x',initial.balanceCents,initial.wagers,{...cmd,sequence:1,action:'Hold 1'},p,drawPokerAdapter);
  const saved=JSON.parse(JSON.stringify(held.wagers));
  const final=wagerTransition('x',held.balanceCents,saved,{...cmd,sequence:1,step:1,action:'Draw'},p,drawPokerAdapter);
  expect(final.round.pieces[0]?.value).toBe(initial.round.pieces[0]?.value);
  expect(new Set(final.round.pieces.slice(0,5).map(p=>p.value)).size).toBe(5);
  expect(final.round.privateState).toEqual({});
  expect(final.balanceCents).toBe(475+final.round.grossCents!);
  expect(()=>wagerTransition('x',final.balanceCents,final.wagers,{...cmd,sequence:1,step:1,action:'Draw'},p,drawPokerAdapter)).toThrow();
  expect(new Set(drawPokerAdapter.start(p,'Hand',25,createRng('x'),{sequence:0,memory:{}}).privateState?.deck as number[]).size).toBe(47);
});
