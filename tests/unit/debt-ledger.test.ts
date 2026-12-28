import {expect,it} from 'vitest';
import {advanceBook,borrow,finished,minute,openBook,recordPlay,repay,riskWindow,startBook,tier,type Guest} from '../../src/debt/ledger.ts';

function visit(owed=0,seed='pinkie'){
  const g:Guest={ticks:0,seed,balanceCents:10000000};
  startBook(g,String(owed));
  const b=g.ledger!;
  function pass(minutes:number,pool=false){
    const tick=g.ticks+Math.round(minutes*minute);
    advanceBook(g,tick,pool);
    g.ticks=tick;
  }
  return {g,b,pass};
}

it('credits principal once, books the vig, charges interest before another spot and keeps the cooling period',()=>{
  const {g,b,pass}=visit();
  expect(borrow(g)).toBe(true);
  expect([g.balanceCents,b.owed]).toEqual([11000000,1100000]);
  pass(60-1/minute);
  expect(borrow(g)).toBe(false);
  expect(b.owed).toBe(1100000);
  pass(1/minute);
  expect(b.owed).toBe(1155000);
  expect(borrow(g)).toBe(true);
  expect(b.owed).toBe(2255000);
  expect(repay(g,b.owed)).toBe(true);
  expect(g.balanceCents).toBe(9745000);
  expect(borrow(g)).toBe(false);
  expect([b.since,b.interestAt,b.order]).toEqual([undefined,undefined,undefined]);
  pass(75);
  expect(borrow(g)).toBe(true);
  expect(b.interestAt).toBe(195*minute);
  expect(b.entries.map(e=>[e.kind,e.balance])).toEqual([
    ['spot',1100000],['juice',1155000],['spot',2255000],['repay',0],['spot',1100000],
  ]);
});

it('repays exactly, rejects invalid, unaffordable and repeated requests without edits',()=>{
  const {g,b}=visit(120000);
  const save=structuredClone(g);
  for(const invalid of [0,-1,NaN,.5,Infinity,b.owed,b.owed+1]){
    expect(repay(g,invalid)).toBe(false);
    expect(g).toEqual(save);
  }
  expect(repay(g,9000001)).toBe(true);
  expect(b.owed).toBe(2999999);
  expect(b.order).toBeUndefined();
  expect(repay(g,9000001)).toBe(false);
  startBook(g,'900000');
  expect(g.ledger?.owed).toBe(2999999);
});

it('keeps a dated visit for an overdue penny and cancels the visit on full repayment',()=>{
  const {g,b,pass}=visit(1);
  repay(g,99);
  pass(180-1/minute);
  expect(tier(b,g.ticks)).toBe(0);
  pass(1/minute);
  expect(tier(b,g.ticks)).toBe(1);
  expect(b.order?.from).toBe(180*minute);
  expect(repay(g,1)).toBe(true);
  expect(b.order).toBeUndefined();
  pass(1440);
  expect(b.owed).toBe(0);
});

it('matches clock steps and reload across compound and tier boundaries',()=>{
  const one=visit(47000),steps=visit(47000);
  one.pass(1200);
  for(let m=0;m<1200;m++)steps.pass(1);
  expect(one.g).toEqual(steps.g);
  expect(one.b.order?.from).toBe(120*minute);
  const replay:Guest=JSON.parse(JSON.stringify(one.g));
  advanceBook(replay,1300*minute,false);
  one.pass(100);
  expect(replay.ledger).toEqual(one.b);
});

it('increases pressure with debt, preserves the deadline on partial payment and rests the winner’s opponent',()=>{
  expect([1,2,3].map(riskWindow)).toEqual([[8,15],[8,12],[8,11]]);
  const seen=new Set<string>();
  for(let i=0;i<100;i++){
    const {g,b}=visit(200000,'door '+i);
    const {actor,due}=b.order!;
    seen.add(actor);
    expect(due).toBeGreaterThanOrEqual(8*minute);
    expect(due).toBeLessThanOrEqual(11*minute);
    expect(repay(g,1)).toBe(true);
    expect(b.order!.tier).toBe(2);
    expect(b.order!.due).toBeLessThanOrEqual(due);
    expect(b.order!.actor).not.toBe('accountant');
    const first=b.order!;
    g.ticks=first.due;
    finished(g,first.actor,true);
    expect(b.wins).toBe(1);
    expect(b.rest[first.actor]).toBe(g.ticks+15*minute);
    expect(b.order!.actor).not.toBe(first.actor);
  }
  expect([...seen].sort()).toEqual(['accountant','knuckles','lefty','mudslide','pinstripe']);
});

it('only restores Nerve in the water and never awards a host invitation on a push or a returned stake',()=>{
  const {b,pass}=visit();
  b.nerve=77;
  pass(60);
  expect(b.nerve).toBe(77);
  pass(1,true);
  expect(b.nerve).toBe(87);
  pass(.05,true);
  pass(.05,true);
  expect(b.nerve).toBe(88);
  pass(2,true);
  expect(b.nerve).toBe(100);
  const book=openBook();
  recordPlay(book,1000);
  recordPlay(book,5000000,5000000);
  recordPlay(book,1,5000000);
  expect(book.invited).toBe(false);
  recordPlay(book,1000,5001000);
  expect(book).toMatchObject({hands:3,biggest:5000000,invited:true,unread:true});
  book.unread=false;
  recordPlay(book,1000,7001000);
  expect(book.unread).toBe(false);
});
