import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { seatPaths } from '../../../src/floor/seat-path.ts';
import { Walker } from '../../../src/floor/navigation.ts';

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
for(const [x,z] of [[-14.6,-11.36],[-6.9,-24.5],[-5.3,-24.46]]){
  const cushion=trace([x,.9,z],[x,.45,z])[0];
  assert.equal(cushion?.object.material.name,'leather','mark must hit upholstered cushion');
  assert(Math.abs(cushion.point.y-.594)<.001);
  const doorway=z>-12?[-11.55,1.60,-10.61]:[-7.45,1.75,-22.2];
  assert.equal(trace(doorway,[x,1.18,z]).length,0,'salon sight line');
}
console.log('All existing reachable station exits preserved; three occupied cushions and sight lines clear.');

const roster=JSON.parse(await readFile('data/resort-staff.json','utf8'));
const walker=new Walker({...layout,colliders:layout.colliders.concat(layout.castColliders)});
const horizontal=3.2*Math.cos(walker.pitch);
assert.deepEqual(layout.cashiers.map(c=>c.id),['main','vip']);
for(const {id,position,target:[tx,ty,tz]} of layout.cashiers){
  const [x,z]=position;
  assert(paths.route(layout.spawn,position),id+' teller must be reachable');
  [walker.x,walker.z]=position;
  assert.equal(walker.armFraction(horizontal,-.3),1,id+' full shoulder camera');
  assert.equal(trace([x+horizontal,1.13+3.2*Math.sin(walker.pitch),z-.3],[tx,ty,tz-.95]).length,0,id+' teller eye line');
}
assert(paths.clear(layout.spawn,layout.cashiers[0].position),'direct lobby approach');
// The first and last marks are seated. The rest of the booth route is walked.
const aisle=roster.cheeseRoute.slice(1,-1).map(mark=>mark.position);
assert(aisle.every((p,i)=>paths.clear(aisle[Math.max(0,i-1)],p)),'clear booth route past the cigar rest');
for(const station of ['table--12_-15.25','table--7.15_-18.4','table--12_-22','vip-slot']){
  const {seats}=layout.stations.find(s=>s.id===station);
  assert.equal(seats.length,station==='vip-slot'?1:3);
  for(const {exit} of seats)assert(paths.route(layout.cashiers[1].position,exit),station+' route from VIP teller');
}
for(const x of [-32,0,32])assert(!paths.route(layout.spawn,[x,-30]),'rear partitions must seal the exterior');
console.log('Clear teller approaches, camera arms, booth walk and ten VIP seat exits. Exterior sealed.');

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
