import { describe, expect, it } from 'vitest';
import { Mesh, PlaneGeometry, Scene, Vector3 } from 'three';
import {clearTableIllustrations} from '../../src/floor/station-decor.ts';
import type {Station} from '../../src/floor/resort-seating.ts';
import titles from '../../data/machine-rules.json' with {type:'json'};
import { chipCounts, dieFaces, dieHeight, dieOrientation, euroPockets, reelAt, usPockets } from '../../src/floor/piece-motion.ts';

describe('committed physical outcomes',()=>{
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
