import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import staff from '../../data/resort-staff.json' with {type:'json'};
import {boothApproach,boothCycle,cheeseBooth,ticksToCitrus,vipAllowed,vipEnabled,vipStation,
  vipVisitAllowed,vipWagerAllowed} from '../../src/debt/vip.ts';
import {staffSchedule} from '../../src/floor/staff-schedule.ts';
import {seatPaths} from '../../src/floor/seat-path.ts';
import type {Layout,Rect} from '../../src/floor/navigation.ts';
import {adapterFor,resolveProfile} from '../../src/games/floor-catalog.ts';
import {wagerTransition} from '../../src/games/station-ledger.ts';

it('honors the cents boundary and only a real invitation',()=>{
  expect(vipEnabled(['vip'])).toBe(true);
  expect(vipAllowed({balanceCents:24999999})).toBe(false);
  expect(vipAllowed({balanceCents:25000000})).toBe(true);
  expect(vipAllowed({balanceCents:0,ledger:{invited:true}})).toBe(true);
  expect(vipAllowed({balanceCents:24999999,ledger:{invited:false}})).toBe(false);
});

it('resumes one reserved VIP hand after reload without granting admission elsewhere',()=>{
  const station='table--7.15_-18.4',profileId='vip-shoe-blackjack',p=resolveProfile(profileId)!;
  const deal={station,profileId,sequence:0,step:0,bet:'Main',stakeCents:p.minCents};
  const deck=Array.from({length:312},(_,i)=>i%52);
  for(const c of [8,19,4,6])deck.push(...deck.splice(deck.indexOf(c),1));
  const initial={balanceCents:25000000,wagers:{[station]:{sequence:0,memory:{shoeKey:profileId,shoe:deck}}}};
  expect(vipWagerAllowed(initial,deal)).toBe(true);
  const reserved=wagerTransition('rope',initial.balanceCents,initial.wagers,deal,p,adapterFor(p)!);
  const low={balanceCents:reserved.balanceCents,wagers:JSON.parse(JSON.stringify(reserved.wagers))};
  expect(vipAllowed(low)).toBe(false);
  expect(vipVisitAllowed(low,station)).toBe(true);
  expect(vipVisitAllowed(low,station,profileId)).toBe(true);
  expect(vipVisitAllowed(low,station,'vip-double-blackjack')).toBe(false);
  for(const id of ['cashier-vip','vip-spring','booth-vip','table--12_-15.25','table--12_-22','vip-slot']){
    expect(vipStation(id)).toBe(true);
    expect(vipVisitAllowed(low,id)).toBe(false);
  }
  for(const id of ['cashier-main','yuzu-spring','garden-spring','booth-citrus','table--4.5_9.4'])
    expect(vipVisitAllowed(low,id)).toBe(true);
  const stand={...deal,sequence:1,action:'Stand'};
  expect(vipWagerAllowed(low,stand)).toBe(true);
  expect(vipWagerAllowed(low,{...stand,action:'Split'})).toBe(true);
  expect(vipWagerAllowed(low,{...stand,action:undefined})).toBe(false);
  expect(vipWagerAllowed(low,{...stand,spots:[{bet:'Main',stakeCents:10000}]})).toBe(false);
  expect(vipWagerAllowed(low,{...stand,step:1})).toBe(false);
  expect(vipWagerAllowed(low,{...stand,station:'table--4.5_9.4'})).toBe(false);
  const settled=wagerTransition('rope',low.balanceCents,low.wagers,stand,p,adapterFor(p)!);
  expect(vipWagerAllowed({...low,wagers:settled.wagers},stand)).toBe(false);
  expect(vipWagerAllowed(low,{...deal,station:'keno-booth',profileId:'keno'})).toBe(true);
});

it('opens lending only at the seated booth on the same tick as the visible schedule',()=>{
  const view=staffSchedule(staff,'rope'),cycle=boothCycle(staff);
  expect(cheeseBooth(0)).toBe('citrus');
  expect(cheeseBooth(1198*30)).toBe('citrus');
  expect(cheeseBooth(1198*30+1)).toBeUndefined();
  expect(cheeseBooth(1201*30)).toBeUndefined();
  expect(cheeseBooth(1300*30)).toBe('vip');
  for(let turn=1;turn<=4;turn++){
    const first=Math.ceil((turn*cycle.leg+2)*30);
    for(const tick of [first-61,first-60,first-1,first,first+12]){
      const actor=view(tick).find(p=>p.actor==='the-big-cheese')!;
      const waiting=['swagger','stand-from-stool','sit-on-stool'].includes(actor.action);
      expect(cheeseBooth(tick)).toBe(waiting?undefined:turn%2?'vip':'citrus');
      const left=ticksToCitrus(tick);
      expect(cheeseBooth(tick+left)).toBe('citrus');
      if(left)expect(cheeseBooth(tick+left-1)).toBeUndefined();
    }
  }
});

it('routes to within speaking range of both authored booths without walking through a fixture',()=>{
  const file=new URL('../../public/assets/art/resort/layout.json',import.meta.url);
  const layout=JSON.parse(readFileSync(file,'utf8')) as Layout & {castColliders:Rect[]};
  const aisles=seatPaths({...layout,colliders:layout.colliders.concat(layout.castColliders)});
  for(const side of ['vip','citrus'] as const){
    const [x,z]=boothApproach(side),actor=staff.cheeseRoute.at(side==='vip'?-1:0)!.position;
    expect(Math.hypot(x-actor[0]!,z-actor[1]!)).toBeLessThan(1.55);
    expect(aisles.route(layout.spawn,[x,z])).toBeDefined();
  }
});
