import {expect,it} from 'vitest';
import {PlayerRun,freshRun} from '../../src/core/player-run.ts';
import {borrow,minute,recordPlay,repay,startBook} from '../../src/debt/ledger.ts';
import {migrateSave,SaveStore} from '../../src/save/store.ts';

function stay(amount=''){
  const data=freshRun('mahogany');
  data.name='Pear';
  startBook(data,amount);
  return new PlayerRun(data);
}
it('migrates a V5 run without inventing outstanding debt or losing a frozen edition',()=>{
  const old={...freshRun('jetty'),schemaVersion:5,name:'Ivy',runNumber:9,bestScoreCents:11000000};
  expect(migrateSave(old)).toEqual({...old,schemaVersion:6});
  const ending=new PlayerRun(migrateSave(old)!).cashOut()!.data;
  expect(migrateSave({...ending,schemaVersion:5})).toEqual(ending);
});

it('stores a signed score and never allows an old zero-debt quote or a fabricated balance',()=>{
  const run=stay('140000');
  const saved=run.cashOut()!.data;
  expect(saved.cashOut).toMatchObject({balanceCents:10000000,debtCents:14000000,scoreCents:-4000000});
  expect(migrateSave(saved)).toEqual(saved);
  expect(migrateSave({...saved,cashOut:{...saved.cashOut,debtCents:0}})).toBeNull();
  const next=freshRun('morning',saved);
  expect(migrateSave(next)?.bestScoreCents).toBe(-4000000);
  expect(next.ledger).toBeUndefined();
});

it('only posts an accepted payment once and rolls back a failed spot',async()=>{
  const run=stay('60000');
  const draft=run.stageLedger(borrow)!;
  const store=new SaveStore('main',{getItem:()=>null,setItem:()=>{throw Error('Disk full');}});
  expect(await store.write(draft.candidate.data)).toBe(false);
  expect(run.data.ledger!.owed).toBe(6000000);
  expect(run.data.balanceCents).toBe(10000000);
  const payment=run.stageLedger(next=>repay(next,1000001))!;
  expect(run.data.ledger!.order).toBeDefined();
  expect(payment.candidate.data.ledger!.order).toBeUndefined();
  expect(payment.apply()).toBe(true);
  expect(payment.apply()).toBe(false);
  expect(run.data.balanceCents).toBe(8999999);
  expect(migrateSave(run.data)).toEqual(run.data);
});

it('resumes a dated order and fails closed on bad money, cooldowns, history or Nerve',()=>{
  const run=stay('56000');
  run.advanceTo(185*minute,false);
  const save=JSON.parse(JSON.stringify(run.data));
  expect(migrateSave(save)).toEqual(run.data);
  const b=run.data.ledger!;
  for(const change of [{owed:0},{owed:1.5},{since:-1},{interestAt:123},{spotAt:1},{nerve:101},{rest:{toString:1}},
    {items:['cigar','cigar']},{entries:[null]},{entries:b.entries.slice(1)},{entries:[]},{invited:true},{order:null},
    {order:{...b.order,actor:'accountant'}},{order:{...b.order,due:1}}]){
    expect(migrateSave({...save,ledger:{...b,...change}})).toBeNull();
  }
});

it('rejects missing, early and repeated charges even when the totals match',()=>{
  const run=stay('11000');
  run.advanceTo(120*minute,false);
  const ledger=run.data.ledger!,[first,a,b]=ledger.entries;
  for(const entries of [[first,{...a,tick:0},b],[first,a,{...b,tick:a!.tick}],[first,{...a,tick:b!.tick}],[first]]){
    const owed=entries.at(-1)!.balance;
    expect(migrateSave({...run.data,ledger:{...ledger,entries,owed}})).toBeNull();
  }
  const small=stay('1');
  small.stageLedger(next=>repay(next,99))!.apply();
  small.advanceTo(300*minute,false);
  expect(migrateSave(small.data)).toEqual(small.data);
  small.stageLedger(borrow)!.apply();
  small.advanceTo(360*minute,false);
  expect(migrateSave(small.data)).toEqual(small.data);
});

it('does not lose hourly interest, soak progress or a receipt while a pending write commits',()=>{
  const run=stay('49000');
  run.data.ledger!.nerve=1;
  run.advanceTo(59*minute,false);
  const wager=run.stageObservation(next=>{
    recordPlay(next.ledger,50,5000050);
    next.ledger!.nerve+=5;
    return true;
  })!;
  expect(run.data.ledger!.invited).toBe(false);
  run.advanceTo(60*minute,true);
  expect(wager.candidate.data.ledger!.entries).toHaveLength(1);
  expect(migrateSave(wager.candidate.data)).toEqual(wager.candidate.data);
  expect(wager.apply()).toBe(true);
  expect(run.data.ledger).toMatchObject({nerve:16,invited:true,owed:5145000,hands:1});
  expect(migrateSave(run.data)).toEqual(run.data);
});
