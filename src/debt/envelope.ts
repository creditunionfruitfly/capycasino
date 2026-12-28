import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import type { Point } from '../floor/seat-path.ts';
import { between, progress } from '../heat/blocking.ts';

// A folded cream note, dark return flap, stamped brass seal and two scored
// edges. All the paper and its contact shadow share one draw.
export function sealedNote(){
  const vertices:number[]=[],colors:number[]=[];
  function face(tint:number,y:number,...points:number[]){
    const c=new Color(tint);
    for(let i=2;i<points.length-2;i+=2)for(const j of [0,i,i+2]){
      vertices.push(points[j]!,y,points[j+1]!);colors.push(c.r,c.g,c.b);
    }
  }
  face(0x53362a,0,-1,-.6,1,-.6,1,.6,-1,.6);
  face(0xf4d699,.04,-1,-.6,1,-.6,1,.6,-1,.6);
  face(0xc5995c,.05,-1,.6,0,-.15,1,.6);
  face(0xffecbf,.06,-1,.6,0,-.07,1,.6);
  face(0x8d2935,.07,-1,-.6,0,.23,1,-.6);
  face(0xfff0cc,.08,-1,-.6,0,.16,1,-.6);
  const seal=Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5)]).flat();
  face(0xa92e2b,.09,...seal.map(v=>v*.2));
  face(0xe4ac45,.10,...seal.map(v=>v*.12));
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  const note=new Mesh(geometry,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}));
  note.name='Sealed booth envelope';
  return note;
}

// The small VIP side table is offset on the banquette. Keep to the clear
// crescent between the glassware and tray at each booth.
export function handoff(vip:boolean,ticks:number,reduced:boolean){
  const time=reduced?2.38:Math.min(2.62,.53+ticks*.045);
  const actor:Point=vip?[-14.6,-11.68]:[-3.18,-15.8];
  const origin:Point=[actor[0]+.34,actor[1]-.34];
  const contact:Point=vip?[-14.07,-12.14]:[-2.62,-15.95];
  const end:Point=vip?[-14.044,-12.28]:[-2.43,-15.53];
  const reach=progress((time-.53)/.8),slide=progress((time-1.33)/.93);
  const paper=between(between(origin,contact,reach),end,1-(1-slide)**2);
  const y=(vip?.745:.795)+.28*(1-reach);
  return {actor,paper,y,time};
}
