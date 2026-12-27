import {expect,it} from 'vitest';
import {freshRun,PlayerRun,ticksPerMinute} from '../../src/core/player-run.ts';
import {migrateSave,SaveStore} from '../../src/save/store.ts';
import {custodyAt,observe,pit,release,tip} from '../../src/heat/watch.ts';

function admitted(){
  return new PlayerRun({...freshRun('entry'),name:'Cam',heat:76});
}
function surround(run:PlayerRun){
  const staged=run.stageObservation(g=>{
    observe(g,'luck');
    pit(g).custody!.started=g.ticks;
    return true;
  })!;
  expect(staged.apply()).toBe(true);
  expect(staged.apply()).toBe(false);
}

it('retains the clock, flat terms, frozen comps and watch history across a v5 save',()=>{
  const run=admitted();
  const data=run.data;
  expect(migrateSave(data)).toEqual(data);
  const staged=run.stageObservation(g=>{
    pit(g).hands.push([100,3]);
    pit(g).flat={cents:100,profile:'pitch-blackjack'};
    return true;
  })!;
  run.advanceTo(ticksPerMinute,false);
  staged.apply();
  const resumed=new PlayerRun(migrateSave(run.data)!);
  expect(resumed.data).toMatchObject({ticks:ticksPerMinute,heat:75,pit:{hands:[[100,3]],flat:{cents:100}}});
  expect(resumed.compsAvailable).toBe(false);
  resumed.advanceTo(ticksPerMinute*2,false);
  expect(resumed.data.pit?.flat).toBeUndefined();
  resumed.advanceTo(ticksPerMinute*27,false);
  expect(resumed.compsAvailable).toBe(true);
});

it('saves one receipt and warning together and isolates a failed tip from live data',async()=>{
  const run=admitted();
  const prior=run.data.balanceCents;
  const staged=run.stageObservation(g=>{
    g.wagers={'floor-meters':{memory:{grandCents:12345},sequence:0}};
    g.balanceCents+=900;
    observe(g,'indexPlay');
    return true;
  })!;
  expect(run.data).toMatchObject({balanceCents:prior,heat:76});
  expect(run.data.pit).toBeUndefined();
  expect(run.data.wagers['floor-meters']).toBeUndefined();
  staged.apply();
  const failed=run.stageObservation(tip)!;
  const disk=new SaveStore('test',{getItem:()=>null,setItem(){throw Error('disk full');}});
  expect(await disk.write(failed.candidate.data)).toBe(false);
  expect(run.data).toMatchObject({balanceCents:prior+900,heat:80,pit:{history:[{signal:'indexPlay'}]}});
  expect(run.data.pit?.tipsAt).toBeUndefined();
  expect(migrateSave(run.data)).toEqual(run.data);
});

it('prevents cash-out and new work in custody, pauses cooling, and never re-bills a resumed release',()=>{
  const run=admitted();
  surround(run);
  run.advanceTo(300+ticksPerMinute,true);
  expect(run.cashOut()).toBeUndefined();
  expect(run.startLaborShift('bento-by-bike')).toBeUndefined();
  const restored=new PlayerRun(migrateSave(JSON.parse(JSON.stringify(run.data)))!);
  expect(custodyAt(restored.data)).toMatchObject({phase:'room',remaining:ticksPerMinute*4});
  expect(restored.data.heat).toBe(100);
  const before=restored.data.balanceCents;
  const failed=restored.stageObservation(g=>release(g,true))!;
  expect(failed.candidate.data.balanceCents).toBe(before-100000);
  expect(restored.data.balanceCents).toBe(before);
  expect(restored.data.pit?.custody?.released).toBeUndefined();
  restored.stageObservation(g=>release(g,true))!.apply();
  const after=new PlayerRun(migrateSave(restored.data)!);
  after.advanceTo(ticksPerMinute*4,false);
  expect(after.stageObservation(g=>release(g,true))).toBeUndefined();
  expect(after.data).toMatchObject({heat:25,balanceCents:before-100000,pit:{timeOuts:1}});
  expect(after.cashOut()).toBeUndefined();
  after.stageObservation(g=>{pit(g).custody=undefined;return true;})!.apply();
  expect(after.cashOut()?.data.cashOut?.scoreCents).toBe(before-100000);
});

it('retires an obsolete ticket warning when the guest cools before leaving a shift',()=>{
  const run=new PlayerRun({...freshRun('shift-ticket'),name:'Cam',heat:50});
  const shift=run.startLaborShift('bento-by-bike')!;
  const ticket=run.stageObservation(g=>{observe(g,'luck');return true;})!;
  ticket.apply();
  expect(run.data.pit?.warning).toBe('backoff');
  const receipt=run.stageObservation(()=>true)!;
  run.advanceTo(ticksPerMinute,false);
  receipt.apply();
  expect(run.data.heat).toBe(74);
  expect(run.data.pit?.history[0]?.signal).toBe('luck');
  expect(run.data.pit?.warning).toBeUndefined();
  shift.abandon();
  expect(run.cashOut()).toBeDefined();
});

it('rejects future observations, fabricated custody orders and invalid samples',()=>{
  const run=admitted();
  surround(run);
  for(const change of [{tipsAt:1},{hands:[[1,NaN]]},{custody:{guards:88,started:0}},
    {custody:{guards:3,started:1}},{warning:'notice'},{timeOuts:-1}]){
    expect(migrateSave({...run.data,pit:{...run.data.pit,...change}})).toBeNull();
  }
  expect(migrateSave({...run.data,heat:25})).toBeNull();
});
