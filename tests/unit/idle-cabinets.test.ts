import {describe,expect,it} from 'vitest';
import {Group,Mesh,Scene,Texture,Vector3} from 'three';
import layout from '../../public/assets/art/resort/layout.json' with {type:'json'};
import {stationPrograms} from '../../src/games/floor-catalog.ts';
import {idleCabinets} from '../../src/floor/idle-cabinets.ts';
import type {Station} from '../../src/floor/resort-seating.ts';

const cabinets=(layout.stations as Station[]).filter(s=>s.kind==='cabinet');
const title=(station:Station)=>stationPrograms(station)[0];
describe('idle cabinet artwork',()=>{
  it('fits both surfaces on all 251 cabinet fronts using one mesh and 14 title cells',()=>{
    const scene=new Scene();idleCabinets(scene,cabinets,title,new Texture());
    const surface=scene.children[0] as Mesh;
    expect(scene.children).toHaveLength(1);expect(cabinets).toHaveLength(251);
    expect(surface.geometry.index?.count).toBe(12*cabinets.length);
    const position=surface.geometry.getAttribute('position'),uv=surface.geometry.getAttribute('uv');
    const cells=new Map<string,string>();
    cabinets.forEach((s,i)=>{
      const vertex=i*8,seat=s.seats[0]!,direction=new Vector3(Math.sin(seat.yaw),0,Math.cos(seat.yaw));
      const a=new Vector3().fromBufferAttribute(position,vertex),b=new Vector3().fromBufferAttribute(position,vertex+1),c=new Vector3().fromBufferAttribute(position,vertex+2);
      const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      expect(normal.dot(direction)).toBeLessThan(-.999);expect(a.distanceTo(b)).toBeCloseTo(1.17,3);
      const key=uv.getX(vertex)+','+uv.getY(vertex);
      const id=title(s)!;
      if(cells.has(id))expect(cells.get(id)).toBe(key);else cells.set(id,key);
    });
    expect(cells.size).toBe(14);expect(new Set(cells.values()).size).toBe(14);expect(cells.has('vip-gold')).toBe(true);
  });
  it('retains branded panels until live art is ready and restores each guest or NPC slot on departure',()=>{
    const scene=new Scene(),update=idleCabinets(scene,cabinets.slice(0,2),title,new Texture());
    const index=(scene.children[0] as Mesh).geometry.index!;
    const original=Array.from(index.array),player=new Group(),npc=new Group();
    player.userData.station=cabinets[0]!.id;npc.userData.station=cabinets[1]!.id;scene.add(player,npc);
    update(player.userData.station,npc.userData.station);expect(Array.from(index.array)).toEqual(original);
    player.userData.cabinetArtReady=npc.userData.cabinetArtReady=true;
    update(player.userData.station,npc.userData.station);
    expect(new Set(index.array.slice(0,12)).size).toBe(1);expect(new Set(index.array.slice(12)).size).toBe(1);
    update(undefined,npc.userData.station);expect(Array.from(index.array.slice(0,12))).toEqual(original.slice(0,12));
    update();expect(Array.from(index.array)).toEqual(original);
  });
});
