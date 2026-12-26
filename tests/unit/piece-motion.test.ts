import { describe, expect, it, vi } from 'vitest';
import { Group, Mesh, PlaneGeometry, Scene, Vector3 } from 'three';
import {clearTableIllustrations} from '../../src/floor/station-decor.ts';
import type {Station} from '../../src/floor/resort-seating.ts';
import {chipStacks,felt} from '../../src/floor/station-felt.ts';
import {physicalWheel} from '../../src/floor/station-wheels.ts';
import config from '../../data/floor-programs.json' with {type:'json'};
import titles from '../../data/machine-rules.json' with {type:'json'};
import { chipCounts, dieFaces, dieHeight, dieOrientation, euroPockets, reelAt, usPockets } from '../../src/floor/piece-motion.ts';

describe('committed physical outcomes',()=>{
  it('preserves stack counts and denominations in the batched desktop inlays',()=>{
    for(const tier of ['desktop','phone','low']){
      const group=new Group();group.userData.tier=tier;
      const pile=chipStacks(group,2651,0,0,'Wager')!;
      expect(group.children).toHaveLength(1);
      expect(pile.userData.readback()).toEqual([{kind:'chips',label:'Wager',value:'2651',count:5}]);
      expect(pile.geometry.parameters.radialSegments).toBe(tier==='desktop'?32:12);
      expect(pile.material.name==='inlaid-chip').toBe(tier==='desktop');
    }
  });
  it('puts every drawn face upward and finishes every rebound at the felt',()=>{
    const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for(const [side,face] of dieFaces.entries()){
      const up=new Vector3().fromArray(axes[side]!).applyQuaternion(dieOrientation(face,1,7));
      expect(up.distanceTo(new Vector3(0,1,0))).toBeLessThan(1e-10);
    }
    expect(dieHeight(1)).toBeCloseTo(0);
    for(let step=0;step<=300;step++)expect(dieHeight(step/300)).toBeGreaterThanOrEqual(0);
  });
  it('lands each physical strip on every exact virtual stop and preserves adjacent symbols',()=>{
    for(const title of Object.values(titles.titles))for(const strip of title.strips){
      for(let stop=0;stop<strip.length;stop++)for(let start=0;start<strip.length;start++){
        const end=Math.round(reelAt(start,stop,strip.length,1))%strip.length;
        expect(end).toBe(stop);
        for(const delta of [-1,0,1])expect(strip[(end+delta+strip.length)%strip.length]).toBe(strip[(stop+delta+strip.length)%strip.length]);
      }
    }
  });
  it('covers each pocket and conserves displayed chips including cent change',()=>{
    expect(new Set(euroPockets).size).toBe(37);expect(new Set(usPockets).size).toBe(38);
    for(const amount of [0,1,24,101,1254,75301,123456789])
      expect(chipCounts(amount).reduce((sum,r)=>sum+r.count*r.denom,0)).toBe(amount);
  });
});

it('keeps decorative cards off a shared felt until the last presentation leaves',()=>{
  const scene=new Scene(),geo=new PlaneGeometry(.13,.18),mesh=new Mesh(geo);
  mesh.name='Nave__cards';mesh.rotation.x=-Math.PI/2;mesh.position.y=1.056;scene.add(mesh);scene.updateMatrixWorld(true);
  const station:Station={id:'pit',label:'Blackjack',kind:'table',bounds:[-1,0,-1,1,2,1],target:[0,1.05,0],seats:[]};
  const before=Array.from(geo.index!.array),leaveNpc=clearTableIllustrations(scene,station);
  const hidden=Array.from(geo.index!.array),leaveGuest=clearTableIllustrations(scene,station);
  expect(hidden).not.toEqual(before);
  leaveNpc();expect(Array.from(geo.index!.array)).toEqual(hidden);
  leaveGuest();expect(Array.from(geo.index!.array)).toEqual(before);
});

it('places the ball in every labeled pocket and the Big Six pointer on every committed wedge',()=>{
  const noop=()=>{};
  const drawing={canvas:{},translate:noop,save:noop,rotate:noop,beginPath:noop,arc:noop,closePath:noop,fill:noop,stroke:noop,fillText:noop,restore:noop};
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>drawing})});
  try{
    const table=config.profiles['money-wheel'];
    const stops=table.stopCounts.flatMap((n,i)=>Array.from({length:n},(_,j)=>({id:i,angle:(j+.5)/n}))).sort((a,b)=>a.angle-b.angle).map(w=>table.bets[w.id]!);
    for(const [profile,labels] of [['euro-roulette',euroPockets],['american-roulette',usPockets],['money-wheel',stops]] as const){
      const upright=profile==='money-wheel';
      for(const [i,label] of labels.entries()){
        const root=new Group();
        const step=physicalWheel(root,{kind:upright?'wheel':'pocket',label:'Physical stop',value:label,values:[String(i)]},profile);
        // A release can skip frames, reach exactly its last contact, or resume fully settled.
        for(const age of [-15,1,12,53,78,10000]){
          step(age);
          if(age<78)continue;
          root.updateMatrixWorld(true);
          const face=root.children[0]!,indicator=root.children[1]!;
          const contact=face.worldToLocal(indicator.getWorldPosition(new Vector3()));
          const idx=(Math.round(Math.atan2(contact.x,contact.y)*labels.length/(2*Math.PI))+labels.length)%labels.length;
          expect(idx).toBe(i);
          expect(face.userData.readback()).toEqual([{kind:upright?'wheel':'pocket',value:label,stop:i}]);
        }
      }
    }
  }finally{vi.unstubAllGlobals();}
});

it('recovers integer stakes, pot, payout and change from the instanced chips on the felt',()=>{
  const root=new Group();
  const station:Station={id:'poker',label:'Poker',kind:'table',bounds:[-1,0,-1,1,2,1],target:[0,1.05,0],seats:[
    {position:[-.7,1.1],exit:[-.8,1.4],yaw:2.9}
  ]};
  const stage=felt(root,station,0,[{kind:'chips',label:'Pot',value:'3128131'},{kind:'message',label:'Citrus tea',value:'Complimentary cup served'}],
    {fresh:true,profileId:'holdem',stakeCents:755,grossCents:1759,tick:25},undefined,new Set());
  const read=()=>root.children.flatMap(n=>n.userData.readback?.()??[]).map(({label,value})=>[label,value]);
  stage.step(26,false);expect(read()).toEqual([['Wager','755'],['Pot','3128131']]);
  stage.step(215,false);expect(read()).toEqual([['Payout','1759'],['Pot','3128131']]);
  expect(root.getObjectByName('Citrus tea')).toBeInstanceOf(Mesh);
});
