import {expect,it} from 'vitest';
import {freshRun,PlayerRun,ticksPerMinute} from '../../src/core/player-run.ts';
import type {StationRound} from '../../src/games/station-types.ts';
import {resolveProfile} from '../../src/games/floor-catalog.ts';
import {heatDesk,initialHeat,railWatch} from '../../src/heat/desk.ts';
import type {Seat} from '../../src/heat/play.ts';

function chair(id:string):Seat{
  return {station:'table',profile:resolveProfile(id)!,table:true,played:false};
}
const guest=()=>({...freshRun('June'),name:'June'});
it('activates a hot start only when requested and never stacks the same surround',()=>{
  for(const [query,heat,warning] of [['25',25,'notice'],['50',50,'watch'],['75',75,'backoff'],['-1',0,undefined]] as const){
    const run=freshRun('book');
    initialHeat(run,query);
    expect(run.heat).toBe(heat);
    expect(run.pit?.warning).toBe(warning);
  }
  const old=guest();
  old.heat=100;
  initialHeat(old,null);initialHeat(old,null);
  expect(old.pit?.timeOuts).toBe(1);
  expect(old.pit?.custody?.started).toBeUndefined();
});

it('observes only completed, different rounds at the same table within two metres of its edge',()=>{
  const rail=railWatch(),seat=chair('shoe-blackjack');
  const site={id:'table',bounds:[-1,0,-1,1,1,1]};
  const round:StationRound={id:1,profileId:seat.profile.id,stakeCents:100,step:0,pieces:[],privateState:{},bet:'Main',actions:[]};
  const see=(x:number,id:number,grossCents?:number)=>rail.witness(site,{station:'table',round:{...round,id,grossCents}},x,0);
  see(3.01,1,0);see(3,2);
  expect(rail.take(seat)).toBe(0);
  see(3,1,0);see(3,1,0);see(3,2,0);
  expect(rail.take(seat)).toBe(2);
  see(3,3,0);rail.move(3.01,0);see(2,4,100);
  expect(rail.take(seat)).toBe(1);
  see(2.99,5,0);
  expect(rail.take(chair('vip-shoe-blackjack'))).toBe(0);
});

it('requires a wager and five uninterrupted play minutes at a plain game',async()=>{
  const run=new PlayerRun({...guest(),heat:38});
  const desk=heatDesk(()=>run.data,async edit=>run.stageObservation(edit)?.apply()??false);
  const game=chair('keno');
  await desk.sit(game);
  run.advanceTo(ticksPerMinute*5,false);await desk.quiet();
  expect(run.data.heat).toBe(33);
  desk.accepted(game);
  run.advanceTo(ticksPerMinute*10-1,false);await desk.quiet();
  expect(run.data.heat).toBe(29);
  run.advanceTo(ticksPerMinute*10,false);await desk.quiet();await desk.quiet();
  expect(run.data.heat).toBe(25);
  const other=chair('shoe-blackjack');
  await desk.sit(other);desk.accepted(other);
  run.advanceTo(ticksPerMinute*15,false);await desk.quiet();
  expect(run.data.heat).toBe(20);
});

it('revokes services inside the open report if a tip drops the guest below VIP',async()=>{
  const run=new PlayerRun({...guest(),balanceCents:25000000,heat:10});
  const desk=heatDesk(()=>run.data,async change=>run.stageObservation(change)?.apply()??false,true);
  await desk.sit({...chair('salon-prive'),station:'table--12_-15.25'});
  expect(desk.serviceSeat).toBeDefined();
  expect((await desk.request('tip'))?.tipped).toBe(true);
  expect(desk.serviceSeat).toBeUndefined();
  expect(await desk.request('turn')).toBeUndefined();
  expect(run.data.pit?.turned).toBeUndefined();
});

it('cannot grant information or charge for a request without an accepted save',async()=>{
  const run=new PlayerRun({...guest(),heat:5});
  let stored=true;
  const desk=heatDesk(()=>run.data,async edit=>{
    const staged=run.stageObservation(edit);
    return stored && !!staged?.apply();
  });
  await desk.sit(chair('salon-prive'));
  stored=false;
  expect(await desk.request('turn')).toBeUndefined();
  expect(await desk.request('tip')).toBeUndefined();
  expect(run.data.heat).toBe(5);
  expect(run.data.balanceCents).toBe(guest().balanceCents);
  stored=true;
  expect((await desk.request('turn'))?.back).toContain('Leaf');
  expect(run.data.heat).toBe(15);
  expect((await desk.request('tip'))?.tipped).toBe(true);
  expect(run.data.heat).toBe(13);
  expect(await desk.request('tip')).toBeUndefined();
});
