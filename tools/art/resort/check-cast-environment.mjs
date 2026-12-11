import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { seatPaths } from '../../../src/floor/seat-path.ts';

const path='public/assets/art/resort/';
const load=async name=>{
  const bytes=await readFile(path+name+'.glb');
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
};
const [floor,cast]=await Promise.all(['floor','cast-environment'].map(load));
floor.traverse(o=>{if(Number.isInteger(o.userData.castDrawCount))o.geometry.setDrawRange(0,o.userData.castDrawCount);});
floor.add(cast);floor.updateMatrixWorld(true);
const layout=JSON.parse(await readFile(path+'layout.json','utf8'));
const original=seatPaths(layout);
const paths=seatPaths({...layout,colliders:layout.colliders.concat(layout.castColliders)});
const ray=new Raycaster();
const at=p=>new Vector3(...p);
function trace(a,b){
  const origin=at(a),delta=at(b).sub(origin);ray.far=delta.length();
  ray.set(origin,delta.normalize());return ray.intersectObject(floor);
}
for(const {id,center:[,y],seat:[x,z],yaw,exit} of layout.springs){
  assert(paths.route(layout.spawn,exit),id+' exit must connect to the lobby');
  const surfaces=trace([x,.65,z],[x,-1.3,z]);
  assert(Math.abs(surfaces[0].point.y-y)<.001,id+' water at nose height');
  assert(surfaces.filter(h=>h.object.material.name!=='water').every(h=>h.point.y<-1.09),id+' submerged foot clearance');
  assert(Math.abs(surfaces.at(-1).point.y+1.17)<.001,id+' tile floor');
  const s=Math.sin(yaw),c=Math.cos(yaw);
  assert.equal(trace([x+1.36*s+.82*c,y+.57,z+1.36*c-.82*s],[x+.12*s,y+.10,z+.12*c]).length,0,id+' eye line');
  console.log(id,'water',surfaces[0].point.y.toFixed(3),'floor',surfaces.at(-1).point.y.toFixed(2),'clear approach & camera');
}
for(const {id,seats} of layout.stations) for(const {exit} of seats){
  if(original.route(layout.spawn,exit))assert(paths.route(layout.spawn,exit),id+' existing exit blocked by new furniture');
}
for(const [x,z] of [[-14.6,-11.36],[-14.85,-17.96],[-13.25,-17.92]]){
  const cushion=trace([x,.9,z],[x,.45,z])[0];
  assert.equal(cushion?.object.material.name,'leather','mark must hit upholstered cushion');
  assert(Math.abs(cushion.point.y-.594)<.001);
  const doorway=z>-12?[-11.55,1.60,-10.61]:[-14.83,1.65,-16.74];
  assert.equal(trace(doorway,[x,1.18,z]).length,0,'salon sight line');
}
console.log('All existing reachable station exits preserved; three occupied cushions and sight lines clear.');

const roster=JSON.parse(await readFile('data/resort-staff.json','utf8'));
for(const [id,{pad,slot}] of Object.entries(layout.ticketDesks)){
  const {approach,position}=roster.stations.find(post=>post.id===id);
  assert(paths.route(layout.spawn,approach) && paths.route(approach,position),id+' clerk approach');
  const station=layout.stations.find(s=>s.id===id);
  const room=id.split('-')[0];
  for(const target of [pad,slot]){
    const [x,y,z]=target, hit=trace([x,y+.06,z],[x,y-.01,z])[0];
    assert.equal(hit?.object.userData.castRoom,room,id+' cue contact under paw');
    assert(Math.abs(hit.point.y-y)<.002,id+' slip/slot height');
    assert(!paths.clear([x,z],[x,z]),id+' solid desk collision');
  }
  for(const seat of station.seats){
    const [x,z]=seat.position;
    assert(!trace([x,1.60,z-.15],station.target).some(hit=>hit.object.userData.castRoom===room),id+' clear seated board');
  }
  console.log(id,'pad, slot, NPC approach, desk collider and all three seated sight lines verified.');
}
assert(layout.castColliders.every(([l,b,r,t])=>l<r && b<t),'ordered furniture collision bounds');
