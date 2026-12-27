import {expect,it} from 'vitest';
import {freshRun, pendingWagers, PlayerRun} from '../../src/core/player-run.ts';
import {adapterFor, resolveProfile} from '../../src/games/floor-catalog.ts';
import {SaveStore,migrateSave} from '../../src/save/store.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';
import {visibleRound,type TableProfile,type GameAdapter} from '../../src/games/station-types.ts';

const profile:TableProfile={gameId:'test',title:'Test',minCents:1,maxCents:10000,stepCents:1,bets:['Hand'],decisions:['Draw']};
const command={station:'test-station',profileId:'test',sequence:0,step:0,stakeCents:15,bet:'Hand'};
const game:GameAdapter={
  start:(_p,_b,_s,rng)=>({pieces:[{kind:'card',value:'Back',label:'Dealer'}],privateState:{hole:rng.int(1,52)},actions:['Draw']}),
  act:(_p,r)=>({pieces:[{kind:'card',value:String(r.privateState.hole),label:'Dealer'}],grossCents:2*r.stakeCents}),
};
it('migrates fractional balances and retains the reserved stake, hidden draw and next decision across reloads',()=>{
  const initial=freshRun('dealer');
  const legacy={...initial,schemaVersion:3,balance:100.05};
  const old=migrateSave(legacy)!;
  expect(old.balanceCents).toBe(10005);
  const dealt=wagerTransition(old.seed,old.balanceCents,old.wagers,command,profile,game);
  expect(dealt.balanceCents).toBe(9990);
  const visible=visibleRound(dealt.round);
  expect(visible).not.toHaveProperty('privateState');
  visible.pieces[0]!.value='Changed by presentation';
  expect(dealt.round.pieces).toEqual([{kind:'card',value:'Back',label:'Dealer'}]);
  const loaded=migrateSave(JSON.parse(JSON.stringify({...old,balanceCents:dealt.balanceCents,wagers:dealt.wagers})))!;
  expect(()=>wagerTransition(loaded.seed,loaded.balanceCents,loaded.wagers,command,profile,game)).toThrow();
  const act={...command,sequence:1,action:'Draw'};
  const finish=wagerTransition(loaded.seed,loaded.balanceCents,loaded.wagers,act,profile,game);
  expect(finish.balanceCents).toBe(10020);
  expect(finish.round.pieces[0]!.value).toBe(String(dealt.round.privateState.hole));
  expect(()=>wagerTransition(loaded.seed,finish.balanceCents,finish.wagers,act,profile,game)).toThrow();
});
it('recovers from a failed write, and selects exactly one winner when two tabs submit a pending decision',async()=>{
  let raw:string|null=null,fail=true;
  const port={getItem:()=>raw,setItem:(_key:string,next:string)=>{raw=next;},
    async replaceItem(_key:string,previous:string|null,next:string){if(fail)throw Error('Interrupted');if(raw!==previous)return false;raw=next;return true;}};
  const first=new SaveStore('main',port);
  const {data}=await first.load('game');
  const dealt=wagerTransition(data.seed,data.balanceCents,data.wagers,command,profile,game);
  const save={...data,balanceCents:dealt.balanceCents,wagers:dealt.wagers};
  expect(await first.write(save)).toBe(false);
  expect(raw).toBe(null);
  fail=false;
  expect(await first.write(save)).toBe(true);
  const second=new SaveStore('main',port);
  const loaded=(await second.load('unused')).data;
  const finish=wagerTransition(loaded.seed,loaded.balanceCents,loaded.wagers,{...command,sequence:1,action:'Draw'},profile,game);
  const settled={...loaded,balanceCents:finish.balanceCents,wagers:finish.wagers};
  expect((await Promise.all([first.write(settled),second.write(settled)])).sort()).toEqual([false,true]);
  expect((await new SaveStore('main',port).load('unused')).data.balanceCents).toBe(data.balanceCents+15);
});
it('rejects negative, fractional, over-limit and overdrawn wagers',()=>{
  for(const v of [-1,1.5,10001,101]) expect(()=>wagerTransition('a',100,{}, {...command,stakeCents:v},profile,game)).toThrow();
});
it('keeps every reserved station open until the guest collects once, independently of neighboring hands', () => {
  const npc = wagerTransition('dusk', 100, {}, { ...command, station: 'npc-test' }, profile, game);
  const run = new PlayerRun({ ...freshRun('dusk'), name: 'Pepper', wagers: npc.wagers });
  const play = (station: string, profileId: string, action?: string) => {
    const p = resolveProfile(profileId)!, { seed, balanceCents, wagers, ticks } = run.data;
    const prior = wagers[station]?.round;
    run.applyWager(wagerTransition(seed, balanceCents, wagers, { station, profileId, action, selection: ['10'],
      sequence: prior?.id ?? 0, step: prior?.step ?? 0, bet: p.bets[0]!, stakeCents: p.minCents }, p, adapterFor(p)!, ticks));
  };
  play('craps-rail', 'craps');
  play('table--12_3', 'holdem');
  play('keno-booth', 'keno');
  const pending = pendingWagers(run.data.wagers);
  expect(pending.map(w => [w.station, w.actions[0], w.dueTick])).toEqual([
    ['craps-rail', 'Roll', undefined], ['table--12_3', 'Call', undefined], ['keno-booth', 'Redeem', 5400],
  ]);
  expect(pending[2]).not.toHaveProperty('privateState');
  expect(run.cashOut()).toBeUndefined();
  play('table--12_3', 'holdem', 'Fold');
  expect(pendingWagers(run.data.wagers)[1]!.actions).toContain('Cash out');
  play('table--12_3', 'holdem', 'Cash out');
  expect(run.ended).toBe(false);
  for (let i = 0; i < 100 && run.data.wagers['craps-rail']!.round!.actions.length; i++) play('craps-rail', 'craps', 'Roll');
  const ticket = run.data.wagers;
  run.advanceTo(5400, false);
  expect(run.cashOut()).toBeUndefined();
  play('keno-booth', 'keno', 'Redeem');
  const result = run.cashOut()!.data;
  expect(result.wagers['npc-test']).toEqual(npc.wagers['npc-test']);
  expect(result.cashOut!.scoreCents).toBe(run.data.balanceCents);
  expect(migrateSave(result)).toEqual(result);
  expect(migrateSave({ ...result, wagers: ticket })).toBeNull();
});
