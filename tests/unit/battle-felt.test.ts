import {expect,it} from 'vitest';
import {battleView,startBattle,playBattle} from '../../src/battle/engine.ts';
import {reactions} from '../../src/battle/felt.ts';

it('performs the publicly shown tell and reserves the knockout pose for a finished duel',()=>{
  const fight=startBattle('receipt','lefty',100,0,{spritzer:0,yuzu:0,cigar:0});
  const v=battleView(fight);
  expect(reactions({...v,tell:true})[1]).toBe('tell');
  expect(reactions({...v,tell:false,move:'check'})[1]).toBe('think');
  expect(reactions(battleView(playBattle(fight,'fold')!))).toEqual(['fold','idle']);
  expect(reactions({...v,outcome:'win'})).toEqual(['victory','knockout']);
  expect(reactions({...v,outcome:'loss'})).toEqual(['knockout','victory']);
});
