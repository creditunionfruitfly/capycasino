import { Group, PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { Walker } from '../../src/floor/navigation.ts';
import { benchPose, heatScene } from '../../src/heat/scene.ts';
import { benchFront } from '../../src/heat/security.ts';
import { LightRanker } from '../../src/render/lights.ts';

function stage() {
  const walker=new Walker({bounds:[-10,-10,10,10],spawn:[0,0],colliders:[],lights:[],zones:[]});
  const camera=new PerspectiveCamera(58,16/9,.045,70),player=new Group(),ranker=new LightRanker(4);
  camera.position.set(0,1.7,3);camera.layers.enable(3);
  const view=heatScene(new Scene(),{} as WebGLRenderer,camera,player,walker,undefined,'phone',{
    ringMetres:1.2,minGuards:2,maxGuards:4,noticed:25,surroundTicks:150,escortTicks:150,releaseTicks:72,
  },ranker);
  return {view,walker,camera,player,ranker};
}

it('keeps the off-seat watcher on the last spoken mark until the guest moves or cools',()=>{
  const {view}=stage();
  view.frame({phase:'notice',heat:25,elapsed:84},84,false);
  const last=view.stats.actors[0]!;
  expect(last).toMatchObject({id:'mrs-tusk',action:'stare'});
  view.restore();
  view.frame({phase:'ambient',heat:25},85,false);
  expect(view.stats.actors[0]?.position).toEqual(last.position);
  view.frame({phase:'ambient',heat:24},86,false);
  expect(view.stats.actors).toEqual([]);
});

it('cuts to the active boss or host and restores the camera, guest and last ranked light',()=>{
  const {view,camera,player,ranker}=stage();
  for(const phase of ['watch','backoff','host'] as const) {
    view.frame({phase,heat:75,speaker:'mr-marlowe',seated:true,elapsed:107},250,false);
    expect(view.stats.actor).toBe(phase==='host'?'primrose':'mr-marlowe');
    expect(view.stats.action).toBe({watch:'earpiece-touch',backoff:'arms-crossed',host:'guide-guest'}[phase]);
    expect(player.visible).toBe(false);
    expect(ranker.slots).toHaveLength(4);
    expect(ranker.slots[3]?.light?.id).toBe(-1);
    view.restore();
    expect(ranker.slots[3]).toEqual({light:undefined,weight:0});
    expect(camera.position.toArray()).toEqual([0,1.7,3]);
    expect(camera.layers.mask).toBe(9);
    expect(player.visible).toBe(true);
  }
});

it('shows the assembled group immediately with reduced motion and after convergence on a normal shot',()=>{
  const {view,walker}=stage();
  for(const reduced of [true,false]){
    view.frame({phase:'surround',heat:100,guards:4,elapsed:reduced?0:140},140,reduced);
    expect(view.stats).toMatchObject({guards:4,actor:'mrs-tusk',action:'beckon',playerAction:'paws-up'});
    expect(view.stats.actors).toHaveLength(5);
    expect(view.stats.ring).toHaveLength(4);
    for(const distance of view.stats.ring)expect(distance).toBeCloseTo(1.2);
    view.restore();
    expect([walker.x,walker.z]).toEqual([0,0]);
  }
});

it('preserves the floor yaw even after a half turn and resets inherited rolls for the next shot',()=>{
  const {view,player}=stage();
  player.rotation.set(0,Math.PI,0);
  view.frame({phase:'surround',heat:100},100,true);
  view.restore();
  expect(player.rotation.toArray().slice(0,3)).toEqual([0,Math.PI,0]);
  // The equivalent quaternion can be decomposed into these Euler angles.
  player.rotation.set(Math.PI,0,Math.PI);
  view.frame({phase:'surround',heat:100},101,true);
  expect([player.rotation.x,player.rotation.z]).toEqual([0,0]);
  view.restore();
  expect(player.rotation.toArray().slice(0,3)).toEqual([Math.PI,0,Math.PI]);
});

it('faces the room and clears the front piping before the guest and Doze turn to leave',()=>{
  const sitting=benchPose(3,false,false);
  expect(sitting.visitor.yaw).toBeGreaterThan(0);
  expect(Math.cos(sitting.visitor.yaw)).toBeGreaterThan(.95);
  const start=benchPose(0,true,false);
  expect(start.visitor).toEqual(sitting.visitor);
  expect(start.officer).toEqual(sitting.officer);
  for(const role of ['visitor','officer'] as const){
    const seated=sitting[role],front=14.1+benchFront;
    // Both knees, including the nearer one after yaw. The authored -77°
    // thigh rotation follows a 6 cm hip retreat on an 18 cm leg.
    const knee=.18*Math.sin(77*Math.PI/180)-.06;
    const near=seated.position[1]+knee*Math.cos(seated.yaw)-.18*Math.abs(Math.sin(seated.yaw));
    expect(near).toBeGreaterThan(front+.12);
    const rising=benchPose(.34,true,false)[role];
    expect(rising.position[1]).toBeGreaterThan(front+.25);
    expect(rising.height).toBeLessThan(seated.height);
    expect(benchPose(52/30,true,false)[role]).toEqual(benchPose(0,true,true)[role]);
  }
  expect(benchPose(52/30,true,false).upright).toBe(true);
});
