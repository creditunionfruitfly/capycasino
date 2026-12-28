import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {freshRun,PlayerRun} from '../../src/core/player-run.ts';
import {minute,openBook,startBook} from '../../src/debt/ledger.ts';
import {atDesk,bars,price,receipt,serve} from '../../src/debt/counter.ts';
import {cheeseBooth,ticksToCitrus} from '../../src/debt/vip.ts';
import type {StationRound} from '../../src/games/station-types.ts';
import {tableComp} from '../../src/heat/watch.ts';
import {seatPaths} from '../../src/floor/seat-path.ts';
import type {Layout,Rect} from '../../src/floor/navigation.ts';
import menu from '../../data/ledger.json' with {type:'json'};

const guest=()=>({...freshRun('velvet'),name:'Ivy',ledger:openBook()});
const slip:StationRound={id:1,step:0,profileId:'euro-roulette',bet:'1',stakeCents:200000,
  pieces:[],actions:[],privateState:{},grossCents:7200000};
it('follows the real booth rotation for business while the public cage can always take payments',()=>{
  const g=guest();
  for(const site of [undefined,'booth-vip','citrus-bar','cashier-main','cashier-vip','grazing-garden'] as const)
    expect(serve(g,site,{kind:'spot'})).toBe(false);
  expect(serve(g,'booth-citrus',{kind:'spot'})).toBe(true);
  g.ticks=1201*30;
  expect(cheeseBooth(g.ticks)).toBeUndefined();
  expect(serve(g,'booth-citrus',{kind:'pay',cents:1})).toBe(false);
  g.ticks=1300*30;
  expect(cheeseBooth(g.ticks)).toBe('vip');
  expect(serve(g,'booth-vip',{kind:'pay',cents:1})).toBe(false);
  expect(serve(g,'cashier-main',{kind:'pay',cents:1})).toBe(true);
  g.ticks+=ticksToCitrus(g.ticks);
  expect(serve(g,'booth-citrus',{kind:'pay',cents:1099999})).toBe(true);
  expect(g.ledger.owed).toBe(0);
});

it('locks a booth again as soon as the balance falls below the rope, unless Primrose invites you',()=>{
  const g=guest();g.ticks=1300*30;
  expect(serve(g,'booth-vip',{kind:'spot'})).toBe(false);
  g.balanceCents=25000000;
  expect(serve(g,'booth-vip',{kind:'spot'})).toBe(true);
  expect(serve(g,'booth-vip',{kind:'pay',cents:1000001})).toBe(true);
  expect(atDesk(g,'booth-vip')).toBe(false);
  receipt(g,'roulette-single-zero',undefined,undefined,slip);
  expect(atDesk(g,'booth-vip')).toBe(true);
  expect(g.ledger.unread).toBe(true);
  expect(serve(g,undefined,{kind:'read'})).toBe(true);
  expect(g.ledger.unread).toBe(false);
  expect(serve(g,'booth-vip',{kind:'pay',cents:g.ledger.owed})).toBe(true);
});

it('cannot turn a buy-in, cumulative cash game stack or a return of chips into a single win',()=>{
  const g=guest();
  const hand=(stack:number,paid:number,actions:string[],tournament=false)=>({...slip,grossCents:undefined,
    privateState:{room:{tournament,seats:[{stack,paid}]}},actions});
  const dealt=hand(6300000,700000,['Call']);
  const between=hand(9000000,0,['Next hand','Cash out']);
  receipt(g,'poker-room',undefined,undefined,dealt);
  receipt(g,'poker-room','Call',dealt,between);
  receipt(g,'poker-room','Cash out',between,{...slip,grossCents:9000000});
  receipt(g,'poker-room','Fold',hand(6000000,2,['Fold'],true),hand(6000000,0,['Next hand'],true));
  expect(g.ledger).toMatchObject({biggest:2000000,hands:2,invited:false});
  receipt(g,'poker-room','Call',dealt,hand(12000000,0,['Next hand']));
  expect(g.ledger).toMatchObject({biggest:5000000,hands:3,invited:true});
});

it('grants and redeems comps below Heat 50 and carries one of each item with no duplicate charges',()=>{
  const g=guest(),b=g.ledger;
  b.nerve=51;
  const tea=()=>receipt(g,'poker-room',tableComp,undefined,{...slip,grossCents:undefined});
  const play=()=>receipt(g,'roulette-single-zero',undefined,undefined,slip);
  play();play();
  expect(b.nerve).toBe(56);
  expect(b.compCents).toBe(2160);
  g.ticks=menu.freeDrinkMinutes*minute;g.heat=50;
  play();tea();
  expect([b.compCents,b.nerve]).toEqual([2160,56]);
  b.compCents=price('plate');
  const plate=()=>serve(g,'grazing-garden',{kind:'order',item:'plate',comp:true});
  expect(plate()).toBe(false);
  g.heat=49;tea();
  expect(b.nerve).toBe(61);
  expect(plate()).toBe(true);
  expect([b.compCents,b.nerve]).toEqual([0,86]);
  const purse=g.balanceCents;
  for(const item of bars){
    const buy=()=>serve(g,'citrus-bar',{kind:'order',item,comp:false});
    expect(buy()).toBe(true);
    expect(buy()).toBe(false);
  }
  expect(b.items).toEqual(bars);
  expect(g.balanceCents).toBe(purse-bars.reduce((n,item)=>n+price(item),0));
  g.balanceCents=0;
  expect(serve(g,'grazing-garden',{kind:'order',item:'plate',comp:false})).toBe(false);
});

it('keeps Nerve recovery in the water while the spa continues to cool Heat',()=>{
  const g=freshRun('bather');startBook(g);
  g.heat=20;g.ledger!.nerve=50;
  const run=new PlayerRun(g);
  run.advanceTo(minute,true,false);
  expect(run.data.heat).toBeLessThan(20);
  expect(run.data.ledger!.nerve).toBe(50);
  run.advanceTo(2*minute,true,true);
  expect(run.data.ledger!.nerve).toBe(60);
});
it('reaches each counter by the authored aisles with the cast in place',()=>{
  const file=new URL('../../public/assets/art/resort/layout.json',import.meta.url);
  const map=JSON.parse(readFileSync(file,'utf8')) as Layout & {castColliders:Rect[]};
  const paths=seatPaths({...map,colliders:map.colliders.concat(map.castColliders)});
  for(const {position} of Object.values(menu.sites))
    expect(paths.route(map.spawn,[position[0]!,position[1]!])).toBeDefined();
});
