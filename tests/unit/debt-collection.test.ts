import {expect,it} from 'vitest';
import {actions} from '../../src/battle/engine.ts';
import {freshRun,PlayerRun,type SaveData} from '../../src/core/player-run.ts';
import {act,approach,deal,dueActor,mayContinue,meeting,settle} from '../../src/debt/collection.ts';
import {serve} from '../../src/debt/counter.ts';
import {minute,startBook} from '../../src/debt/ledger.ts';
import {vipAllowed} from '../../src/debt/vip.ts';
import {migrateSave} from '../../src/save/store.ts';

function due(seed='door',owed=50000){
  const data=freshRun(seed);data.name='Birdie';
  startBook(data,String(owed));
  data.ticks=data.ledger!.order!.due;
  return data;
}
const command={station:'green',profileId:'blackjack',bet:'Main',stakeCents:500,sequence:1,step:0};

it('collects from an excluded guest on the public floor and defers through custody, labor and both safe rooms',()=>{
  const g=due();
  expect(vipAllowed(g)).toBe(false);
  const foe=dueActor(g)!;
  expect(foe).toBeTruthy();
  expect(meeting(g,0,0)).toEqual({foe,wait:false});
  expect(meeting(g,-11,17)).toBeUndefined();
  expect(meeting(g,-14,-5)).toBeUndefined();
  const run=new PlayerRun(g);
  const job=run.startLaborShift('griddle-stack')!;
  expect(run.stageLedger(next=>approach(next,foe))).toBeUndefined();
  job.abandon();
  expect(run.stageLedger(next=>approach(next,foe))).toBeDefined();
  g.heat=100;
  const escort=new PlayerRun(g);
  escort.applyHeatSignal('luck');
  expect(escort.data.pit?.custody).toBeDefined();
  expect(meeting(escort.data,0,0)).toBeUndefined();
});

it('waits at the chair through the last decision and protects pending wagers against fresh bets',()=>{
  const g=due();
  const r={...command,id:1,pieces:[],actions:['Hit','Stand'],privateState:{}};
  g.wagers.green={round:r,memory:{},sequence:1};
  expect(meeting(g,0,0,'green')?.wait).toBe(true);
  expect(mayContinue(g,command)).toBe(false);
  expect(mayContinue(g,{...command,action:'Stand'})).toBe(true);
  expect(mayContinue(g,{...command,action:'Roll',spots:[{bet:'Field',stakeCents:100}]})).toBe(false);
  for(const action of ['Add Come and roll','Add Place 6 and roll','Odds 2 and roll'])
    expect(mayContinue(g,{...command,action})).toBe(false);
  expect(mayContinue(g,{...command,action:'Roll'})).toBe(true);
  r.actions=['Next hand','Cash out'];
  expect(meeting(g,0,0,'green')?.wait).toBe(false);
  expect(mayContinue(g,{...command,action:'Next hand'})).toBe(false);
  g.wagers.green.round={...r,grossCents:0,actions:[]};
  expect(meeting(g,0,0,'green')?.wait).toBe(false);
});

it('drains every mature off-seat ticket before the visit can freeze the clock',()=>{
  const g=due(),foe=dueActor(g)!;
  for(const action of ['Redeem','Reveal']){
    const round={...command,id:1,pieces:[],actions:[action],privateState:{dueTick:g.ticks}};
    g.wagers[action]={round,memory:{},sequence:1};
  }
  for(const action of ['Redeem','Reveal']){
    expect(meeting(g,0,0)).toBeUndefined();
    expect(approach(g,foe)).toBe(false);
    expect(mayContinue(g,{...command,action})).toBe(true);
    const r=g.wagers[action]!.round!;r.grossCents=500;r.actions=[];
  }
  expect(meeting(g,0,0)?.wait).toBe(false);
  expect(approach(g,foe)).toBe(true);
});

function pause(g:SaveData){
  const revived=migrateSave(JSON.parse(JSON.stringify(g)));
  expect(revived).toEqual(g);
  return revived!;
}
it('only commits a loss once, protects inventory and preserves the debt and final opponent',()=>{
  let g=due('press',200000);
  const {sequence,owed}=g.ledger!,foe=dueActor(g)!;
  g.ledger!.nerve=3;g.ledger!.items=['cigar','yuzu'];g.consecutiveLosses=2;
  g.balanceCents=35000;
  expect(approach(g,foe)).toBe(true);
  g=pause(g);
  const run=new PlayerRun(g);
  run.advanceTo(g.ticks+minute,true);
  expect(run.data.ticks).toBe(g.ticks);
  expect(run.cashOut()).toBeUndefined();
  expect(run.startLaborShift('griddle-stack')).toBeUndefined();
  expect(serve(g,'cashier-main',{kind:'pay',cents:1})).toBe(false);
  expect(deal(g,sequence)).toBe(true);
  g=pause(g);
  expect(migrateSave({...g,seed:'another'})).toBeNull();
  expect(migrateSave({...g,ledger:{...g.ledger,nerve:50}})).toBeNull();
  expect(act(g,sequence,0,'cigar')).toBe(true);
  expect(act(g,sequence,0,'fold')).toBe(false);
  expect(act(g,sequence,1,'fold')).toBe(true);
  g=pause(g);
  const live=new PlayerRun(g);
  const change=live.stageLedger(next=>settle(next,sequence))!;
  expect(live.ended).toBe(false);
  expect(live.data.balanceCents).toBe(35000);
  expect(live.data.ledger!.items).toEqual(['cigar','yuzu']);
  expect(change.candidate.ended).toBe(true);
  expect(change.apply()).toBe(true);
  expect(change.apply()).toBe(false);
  expect(live.data.collection).toBeUndefined();
  expect(live.data.balanceCents).toBe(0);
  expect(live.data.ledger).toMatchObject({hands:1,items:['yuzu'],lastOpponent:foe,owed,nerve:1,wins:0});
  expect(settle(g,sequence)).toBe(true);
  expect(settle(g,sequence)).toBe(false);
  expect(pause(g)).toEqual(live.data);
});

it('collects only the vig and can recover from exhaustion without resetting the run',()=>{
  const g=due();
  const b=g.ledger!;
  b.nerve=0;
  const {sequence,owed}=b;
  approach(g,dueActor(g)!);
  deal(g,sequence);
  expect(g.collection!.game!.last?.reason).toBe('exhausted');
  expect(settle(g,sequence)).toBe(true);
  expect(g).toMatchObject({balanceCents:9000000,consecutiveLosses:1});
  expect(b).toMatchObject({hands:0,nerve:0,owed});
  const run=new PlayerRun(g);
  run.advanceTo(g.ticks+minute,true);
  expect(run.data.ledger!.nerve).toBe(10);
  expect(run.ended).toBe(false);
});

it('plays a real victory, clears the stubs and remembers that opponent’s cooldown',()=>{
  for(let seed=0;seed<24;seed++){
    const g=due('showdown '+seed),b=g.ledger!;
    const {sequence,owed}=b,foe=dueActor(g)!;
    g.consecutiveLosses=2;
    approach(g,foe);deal(g,sequence);
    for(let i=0;i<100&&!g.collection!.game!.outcome;i++){
      const opts=actions(g.collection!.game!);
      const move=opts.includes('next')?'next':opts.includes('raise20')?'raise20':opts[0]!;
      if(!act(g,sequence,i,move))throw Error('Legal play was refused');
    }
    if(g.collection!.game!.outcome!=='win')continue;
    expect(settle(g,sequence)).toBe(true);
    expect(b.rest[foe]).toBe(g.ticks+15*minute);
    expect(b).toMatchObject({wins:1,owed,lastOpponent:foe});
    expect(pause(g)).toMatchObject({balanceCents:10000000,consecutiveLosses:0});
    g.ticks=b.order!.due;
    approach(g,dueActor(g)!);deal(g,b.sequence);
    expect(pause(g).collection!.game!.initial.pokerFace).toBe(.05);
    return;
  }
  throw Error('All seeded victories disappeared');
});
