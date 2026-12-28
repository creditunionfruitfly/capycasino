import {expect,it} from 'vitest';
import {createRng} from '../../src/core/rng.ts';
import config from '../../data/heat.json' with {type:'json'};
import programs from '../../data/floor-programs.json' with {type:'json'};
import {custodyAt,followsCount,luckyReceipt,observe,passBank,pit,rankCorrelation,release,
  tip,tipWait,visitTable,type Guest} from '../../src/heat/watch.ts';
import {validPit} from '../../src/heat/valid-pit.ts';

const guest=(heat=0):Guest=>({seed:'calliope',heat,ticks:0,balanceCents:100000,coolingTicks:0});

it('uses 40 opening stakes, tied average ranks, positive correlation and a minimum 4× spread',()=>{
  expect(rankCorrelation([[20,1],[20,1],[80,2]])).toBeCloseTo(1);
  expect(rankCorrelation([[20,2],[20,1],[80,3]])).toBeCloseTo(Math.sqrt(.75));
  expect(rankCorrelation([[20,0],[30,0]])).toBe(0);
  const p=guest(),mirror=guest(),tight=guest(),flat=guest();
  for(let i=0;i<81;i++){
    expect(followsCount(p,100*(1+i%4),i%4)).toBe(i>=39);
    expect(followsCount(mirror,100*(1+i%4),-(i%4))).toBe(false);
    expect(followsCount(tight,100+i%4,i%4)).toBe(false);
    expect(followsCount(flat,100,i%4)).toBe(false);
  }
  expect(p.pit?.hands).toHaveLength(40);
});

it('forks luck by run, physical seat and receipt, with a strict 20× floor for every house game',()=>{
  const games=new Set(Object.values(programs.profiles).map(p=>p.gameId));
  expect(games.size).toBe(26);
  const roll=(n:number)=>createRng('cedar').fork('luck').fork('table').fork('round:'+n).next();
  const ids=Array.from({length:10000},(_,i)=>i+1);
  const hit=ids.find(n=>roll(n)<.02)!,miss=ids.find(n=>roll(n)>=.02)!;
  const receipt={id:hit,stakeCents:125,grossCents:2500};
  expect(config.signals.luck).toEqual({minMultiple:20,chance:.02,heat:25});
  for(const game of games){
    const play=(r:typeof receipt)=>luckyReceipt('cedar','table',game,r);
    expect(play(receipt),game).toBe(game!=='poker-room');
    expect(play({...receipt,grossCents:2499})).toBe(false);
    expect(play({...receipt,id:miss})).toBe(false);
    expect(luckyReceipt('cedar','table',game,{...receipt,grossCents:undefined})).toBe(false);
    expect(luckyReceipt('cedar','npc-table',game,receipt)).toBe(false);
  }
  for(const id of ids)if(luckyReceipt('cedar','table','keno',{...receipt,id})!==(roll(id)<.02))throw Error('Drift at '+id);
});

it('separates distinct table visits from actual passes of the same bank in the ten minute window',()=>{
  const p=guest();
  expect(['a','b','b','a','c','c'].map(id=>visitTable(p,id))).toEqual([false,false,false,false,true,false]);
  expect(['bank-a','bank-b','bank-a','bank-a','bank-a'].map(id=>passBank(p,id))).toEqual([false,false,false,true,true]);
  p.ticks=18001;
  expect(visitTable(p,'d')).toBe(false);
  expect(passBank(p,'bank-a')).toBe(false);
  expect(validPit(p.pit,p.ticks,p.heat)).toBe(true);
  expect(validPit({...p.pit,history:[{signal:'forged',points:1,tick:0}]},p.ticks,0)).toBe(false);
});

it('preserves signals and the tip rate limit while keeping a single charge across reload',()=>{
  const g=guest(24);g.coolingTicks=1700;
  observe(g,'tableHopping');
  expect(g).toMatchObject({heat:29,coolingTicks:0,pit:{warning:'notice'}});
  pit(g).warning=undefined;
  expect(tip(g)).toBe(true);
  expect(g).toMatchObject({heat:27,balanceCents:99900});
  const resumed:Guest=JSON.parse(JSON.stringify(g));
  expect(tip(resumed)).toBe(false);
  resumed.ticks=8999;expect(tipWait(resumed)).toBe(1);
  resumed.ticks++;expect(tip(resumed)).toBe(true);
  observe(resumed,'luck');expect(pit(resumed).warning).toBe('watch');
  observe(resumed,'luck',true);expect(pit(resumed).warning).toBe('host');
  observe(resumed,'luck');
  expect(pit(resumed).warning).toBeUndefined();
  expect(validPit(resumed.pit,resumed.ticks,100)).toBe(true);
});

it('stages one surround, escort, timed or paid release, and escalates the next time out',()=>{
  const g=guest(99);
  observe(g,'holeCard');observe(g,'luck');
  expect(custodyAt(g)).toMatchObject({phase:'surround',remaining:9000});
  expect(release(g,true)).toBe(false);
  pit(g).custody!.started=0;g.ticks=150;
  expect(custodyAt(g)?.phase).toBe('escort');
  g.ticks=300;
  expect(custodyAt(g)).toMatchObject({phase:'room',remaining:9000});
  expect(release(g,false)).toBe(false);
  const poor={...structuredClone(g),balanceCents:99999};
  expect(release(poor,true)).toBe(false);
  expect(release(g,true)).toBe(true);
  expect(g).toMatchObject({balanceCents:0,heat:25});
  expect(release(g,true)).toBe(false);
  expect(validPit(g.pit,g.ticks,g.heat)).toBe(true);
  pit(g).custody=undefined;
  for(let i=0;i<3;i++)observe(g,'luck');
  pit(g).custody!.started=g.ticks;
  g.ticks+=300;
  expect(custodyAt(g)?.remaining).toBe(18000);
  g.ticks+=17999;
  expect(release(g,false)).toBe(false);
  g.ticks++;expect(release(g,false)).toBe(true);
  expect(g).toMatchObject({heat:25,balanceCents:0,pit:{timeOuts:2}});
  expect(custodyAt(g)?.phase).toBe('release');
});
