import { readFileSync } from 'node:fs';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Walker, type Layout, type Rect } from '../../src/floor/navigation.ts';
import type { CastDirection } from '../../src/floor/resort-staff.ts';
import type { CastPose } from '../../src/floor/staff-schedule.ts';
import { seatPaths, type Point } from '../../src/floor/seat-path.ts';
import { LightRanker } from '../../src/render/lights.ts';
import { collectionMarks } from '../../src/debt/collection-blocking.ts';
import { debtScene } from '../../src/debt/staging.ts';

function stage(){
  const player=new Group(),camera=new PerspectiveCamera(58,16/9,.045,145),scene=new Scene();
  const walker=new Walker({bounds:[-20,-25,20,25],spawn:[0,0],colliders:[],lights:[],zones:[]});
  const ranker=new LightRanker(4);
  const watcher:CastDirection={marks:new Map([['mrs-tusk',{position:[1,2] as Point,yaw:0,action:'stare',time:0}]])};
  const staff={
    poses:[] as CastPose[],direction:watcher as CastDirection|undefined,
    direct(shot?:CastDirection){this.direction=shot;},
  };
  player.rotation.y=Math.PI;camera.position.set(0,1.71,.78);
  const view=debtScene(scene,camera,player,walker,staff,'low',ranker);
  return {view,walker,scene,player,camera,staff,ranker,watcher};
}

it('waits outside the seated view, keeps Heat active and leaves gameplay untouched',()=>{
  const {view,staff,camera,player,watcher}=stage();
  for(const seat of [undefined,{position:[0,0] as Point,yaw:Math.PI,exit:[0,.95] as Point}]){
    view.frame({phase:'waiting',actor:'pinstripe',elapsed:30,seat},false);
    expect(staff.direction?.marks.size).toBe(2);
    expect(staff.direction?.marks.has('mrs-tusk')).toBe(true);
    expect(view.stats.position![1]).toBeGreaterThan(camera.position.z+.6);
    expect(camera.position.toArray()).toEqual([0,1.71,.78]);
    expect(player.rotation.y).toBe(Math.PI);
    view.restore();expect(staff.direction).toBe(watcher);
  }
});

it('checks the lens, walk and conversation marks against the real tables, slots and walls',()=>{
  const floor=JSON.parse(readFileSync('public/assets/art/resort/layout.json','utf8')) as Layout&{castColliders:Rect[]};
  const layout={...floor,colliders:floor.colliders.concat(floor.castColliders)};
  const stage=collectionMarks(layout),{clear}=seatPaths(layout);
  const visits:Point[]=[layout.spawn,[-4.5,11.69],[-24.73,-17.33],[-12.7,21.5],[-6.55,-14.12],
    [-10.4,-8.9],[-11.9,-9.25],[-10.4,-10.7]];
  for(const guest of visits){
    const shot=stage.duel(guest,Math.PI)!;
    expect(clear(shot.eye,shot.guest)&&clear(shot.eye,shot.to)&&clear(shot.eye,shot.from)).toBe(true);
    expect(clear(shot.from,shot.to)).toBe(true);
  }
  expect(stage.duel([-10,15],0)).toBeUndefined();
  expect(stage.duel([-12,-7],0)).toBeUndefined();
});

it('directs the resident from swagger to tell and restores the floor after a held reaction',()=>{
  for(const [actor,tell] of [['lefty','sleeve-twitch'],['pinstripe','tie-straighten'],['knuckles','knuckle-crack'],
    ['mudslide','drink-sip'],['accountant','calculator-tap']] as const){
    const {view,walker,staff,camera,player,ranker,watcher}=stage();
    camera.setViewOffset(1280,720,122,20,1280,720);
    for(const [elapsed,action] of [[0,'swagger'],[49,'path-block'],[93,tell]] as const){
      view.frame({actor,phase:'approach',elapsed},false);
      expect(staff.direction?.marks.size).toBe(1);
      expect(staff.direction?.marks.get(actor)?.action).toBe(action);
      expect(camera.view?.enabled).toBe(false);
    }
    view.frame({actor,phase:'approach',elapsed:0},true);
    expect(view.stats.action).toBe(tell);expect(view.stats.travel).toBe(1);
    camera.updateMatrixWorld();
    const [x,z]=view.stats.position!;
    const face=new Vector3(x,1.4,z).project(camera);
    const shoulder=new Vector3(walker.x,1.28,walker.z).project(camera);
    expect(face.y).toBeGreaterThan(.1);
    expect(Math.abs(shoulder.x-face.x)).toBeGreaterThan(.32);
    view.frame({actor,phase:'resolution',elapsed:35,won:false},false);
    expect(view.stats.action).toBe('gloat');
    view.frame({actor,phase:'resolution',elapsed:35,won:true},false);
    expect(view.stats.action).toBe('sulk');
    view.restore();
    expect(staff.direction).toBe(watcher);
    expect(camera.view).toMatchObject({enabled:true,offsetX:122,offsetY:20});
    expect(camera.position.toArray()).toEqual([0,1.71,.78]);
    expect(ranker.slots[3]?.light).toBeUndefined();
    expect([walker.x,walker.z,player.rotation.y]).toEqual([0,0,Math.PI]);
  }
});

it('shows one envelope on the active booth table, then releases its geometry',()=>{
  for(const vip of [true,false]){
    const {staff,view,scene,player}=stage();
    staff.poses.push({actor:'the-big-cheese',appearance:'the-big-cheese',position:vip?[-14.6,-11.36]:[-3.18,-15.8],
      yaw:Math.PI/2,action:'booth-sit',time:0,height:0});
    view.frame({phase:'envelope',elapsed:0},false);
    expect(staff.direction?.marks.get('the-big-cheese')?.grip?.hand).toBe('l');
    view.frame({phase:'envelope',elapsed:45},false);
    expect(scene.children).toHaveLength(1);
    expect(scene.children[0]!.position.y).toBeCloseTo(vip?.745:.795);
    view.restore();expect(player.visible).toBe(true);
    view.frame(undefined,false);expect(scene.children).toHaveLength(0);
  }
});
