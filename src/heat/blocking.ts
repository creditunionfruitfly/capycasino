import roster from '../../data/resort-staff.json' with {type:'json'};
import { PlayClock } from '../core/clock.ts';
import type { Layout } from '../floor/navigation.ts';
import { seatPaths, type Point } from '../floor/seat-path.ts';

export interface SceneSettings {
  noticed:number; ringMetres:number; minGuards:number; maxGuards:number;
  surroundTicks:number; escortTicks:number; releaseTicks:number;
}
export interface HeatCue {
  phase:'ambient'|'notice'|'watch'|'backoff'|'host'|'surround'|'escort'|'room'|'release';
  heat:number; speaker?:string; elapsed?:number; remaining?:number; duration?:number;
  guards?:number; seated?:boolean;
}
export const guards=['brick','boulder','gravel','pebble'];
export const bossAt=(ticks:number)=>Math.floor(ticks/(PlayClock.hz*roster.bossShiftSeconds))%2?'mr-marlowe':'mrs-tusk';
export const along=([x,z]:Point,yaw:number,r:number):Point=>[x+r*Math.sin(yaw),z+r*Math.cos(yaw)];
export const facing=(from:Point,to:Point)=>Math.atan2(to[0]-from[0],to[1]-from[1]);
export const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const between=(a:Point,b:Point,f:number):Point=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
export const progress=(t:number)=>Math.min(1,Math.max(0,t));
const turn=Math.PI/8;
const offsets=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8];

interface Ring {
  center:Point; yaw:number; camera:Point;
  places:{from:Point;to:Point}[];
}
export function blocking(layout:Layout) {
  const {clear,route}=seatPaths(layout);
  function approach(guest:Point,yaw:number,seated:boolean) {
    // A seated avatar is inside the table's footprint. Look out into the aisle
    // from their own eye rather than bringing a host through the game.
    const base=yaw+(seated?Math.PI:0);
    const eye=along(guest,base,seated?.67:0);
    for(const r of [3.3,2.45,1.85])for(const offset of offsets){
      const direction=base+offset*turn;
      if(seated && Math.abs(offset)>3)continue;
      const start=along(eye,direction,r),mark=along(eye,direction,1.77);
      if(clear(mark,start)&&clear(along(eye,direction,.85),mark))return {start,mark};
    }
    const mark=along(eye,base,1.65);
    return {start:mark,mark};
  }
  function formation(origin:Point,yaw:number,count:number,radius:number):Ring {
    // Fit the entire ring and the camera, preferentially at the guest's
    // feet. In a narrow aisle take a step out, never across a fixture.
    const sides=count===2?[4,-4]:count===3?[3,-3,8]:[3,-3,6,-6];
    const candidates=[origin];
    for(const r of [.7,1.4,2.1,3.1])for(let i=0;i<8;i++)candidates.push(along(origin,yaw+i*2*turn,r));
    let best:Ring|undefined,bestScore=-Infinity;
    for(const center of candidates){
      if(!clear(origin,center))continue;
      const reaches=Array.from({length:16},(_,i)=>{
        const angle=yaw+i*turn;
        for(const r of [4,2.85,2.25,1.65,radius])if(clear(center,along(center,angle,r)))return r;
        return 0;
      });
      for(const offset of offsets){
        const reach=(step:number)=>reaches[(offset+step+16)%16]!;
        const slots=[0,...sides];
        if(slots.some(step=>reach(step)<radius))continue;
        const space=reach(8);
        const score=space-distance(origin,center)*1.85-Math.abs(offset)*.11+
          slots.reduce((s,i)=>s+Math.min(2.85,reach(i))*.22,0);
        if(score<=bestScore)continue;
        const angle=yaw+offset*turn;
        bestScore=score;
        best={center,yaw:angle,camera:along(center,angle,-Math.max(1.45,Math.min(3.85,space))),
          places:slots.map(i=>({
            from:along(center,angle+i*turn,Math.min(2.85,reach(i))),
            to:along(center,angle+i*turn,radius),
          }))};
      }
      if(best && bestScore>=4.7)break;
    }
    // A saved guest may be inside a now-moved fixture. In that case stage
    // the cut at the unobstructed lobby rather than intersecting a cabinet.
    if(best)return best;
    const center=layout.spawn;
    return {center,yaw:Math.PI,camera:along(center,0,3.1),places:[0,...sides].map(step=>({
      from:along(center,Math.PI+step*turn,2.6),to:along(center,Math.PI+step*turn,radius),
    }))};
  }

  // Walk elapsed play ticks, never render frames. Only reroute after the
  // guest changes aisles. A slow head turn can lead the heavier body.
  let last=-1,actor='',mark:Point|undefined,current:Point=[0,0],path:Point[]=[];
  function follow(id:string,tick:number,guest:Point,yaw:number,seated:boolean) {
    const dt=tick-last;
    if(actor!==id || dt<0 || dt>PlayClock.hz*2 || !mark || distance(current,guest)>12){
      const walk=approach(guest,yaw,seated);
      actor=id;current=walk.start;mark=walk.mark;path=[mark];last=tick;
    }
    if(tick!==last && (distance(guest,mark)>3.25 || distance(guest,mark)<1.15)){
      const dest=approach(guest,yaw,seated).mark;
      if(distance(mark,dest)>.7){mark=dest;path=route(current,mark)??[];}
    }
    let stride=(tick-last)*.8/PlayClock.hz;
    while(stride>0 && path.length){
      const next=path[0]!,leg=distance(current,next);
      if(stride<leg){current=between(current,next,stride/leg);break;}
      current=next;stride-=leg;path.shift();
    }
    last=tick;
    return {at:current,yaw:facing(current,path[0]??guest),walking:!!path.length};
  }
  // An encounter usually cuts back to the same guest one frame later.
  // Keep the speaker where the camera left them, already facing the guest.
  function hold(id:string,tick:number,at:Point) {
    actor=id;last=tick;mark=current=at;path=[];
  }
  return {formation,approach,follow,hold,reset(){actor='';}};
}
