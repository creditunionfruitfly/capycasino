import type { Layout, Rect } from '../floor/navigation.ts';
import { seatPaths, type Point } from '../floor/seat-path.ts';
import { along, distance, facing } from '../heat/blocking.ts';
import { quietArea, quietRooms } from './quiet-area.ts';

export interface Chair {position:Point;exit:Point;yaw:number}
export interface Lens {eye:Point;direction:Point;halfWidth:number}
const halfTurn=Math.PI/2;
const offsets=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8];

export function collectionMarks(layout:Layout){
  const [left,back,right,front]=layout.bounds;
  const blocked=quietRooms.map((room):Rect=>[...room]);
  const {clear}=seatPaths({...layout,colliders:[...layout.colliders,...blocked]});
  const open=([x,z]:Point)=>x>left+.32&&x<right-.32&&z>back+.32&&z<front-.32&&clear([x,z],[x,z]);

  // Let the seated hand finish. A slot camera is already behind the avatar
  // and a rail can have an even longer arm. Exclude its entire view cone.
  function wait(at:Point,yaw:number,lens:Lens,chair?:Chair){
    const seat=chair?.position??at,aisle=chair?.exit;
    const [sx,sz]=lens.eye,[fx,fz]=lens.direction;
    const reverse=(chair?.yaw??yaw)+Math.PI;
    for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5]){
      const angle=reverse+offset*Math.PI/8;
      for(const length of [3.18,2.57,2.06,1.57,1.12]){
        const p=along(seat,angle,length);
        const x=p[0]-sx,z=p[1]-sz,depth=x*fx+z*fz;
        if(depth>-.6&&Math.abs(x*fz-z*fx)<.6+(depth+.6)*lens.halfWidth)continue;
        if(open(p)&&clear(aisle??along(seat,angle,.98),p))return p;
      }
    }
    // Against a banquette wall, wait in the side aisle beyond the lens.
    for(const side of [1,-1])for(const step of [1.4,2.2,3.1]){
      const p:Point=[sx-fx*.82+side*fz*step,sz-fz*.82-side*fx*step];
      if(open(p)&&distance(p,seat)>1&&(!aisle||clear(aisle,p)))return p;
    }
  }

  function duel(at:Point,yaw:number,waiting?:Point){
    if(quietArea(...at))return;
    // Test the camera, both participants and the entire approach. If a
    // wall abuts the chair exit, move the actors into the
    // adjacent aisle for this cut without touching the walker's coordinates.
    const base=waiting&&distance(at,waiting)>.5?facing(at,waiting):yaw;
    const centers=[at];
    for(const r of [.61,1.12])for(let i=0;i<8;i++)centers.push(along(at,base+i*Math.PI/4,r));
    for(const guest of centers){
      if(!open(guest)||guest!==at&&open(at)&&!clear(at,guest))continue;
      for(const reach of [2.46,1.96,1.59])for(const step of offsets){
        const heading=base+step*Math.PI/8;
        const to=along(guest,heading,Math.min(1.43,reach-.34));
        const start=along(guest,heading,reach);
        if(!open(start)||!clear(guest,start))continue;
        for(const side of [1,-1]){
          const shoulder=heading+side*halfTurn;
          const eye=along(along(guest,heading,-.58),shoulder,.69);
          if(!open(eye)||!clear(guest,eye)||!clear(eye,to)||!clear(eye,start))continue;
          const keep=waiting&&step===0&&distance(waiting,to)<1.09&&distance(guest,waiting)>1.64
            &&open(waiting)&&clear(eye,waiting)&&clear(waiting,to);
          return {guest,heading,eye,aim:along(to,shoulder,-.21),to,from:keep&&waiting?waiting:start};
        }
      }
    }
  }
  return {wait,duel};
}
