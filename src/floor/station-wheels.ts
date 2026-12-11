import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry } from 'three';
import profiles from '../../data/floor-programs.json' with {type:'json'};
import type { Piece } from '../games/station-types.ts';
import { clamp01, easeOut, euroPockets, redPockets, turn, usPockets } from './piece-motion.ts';
import { painted, surface } from './piece-paint.ts';

const wheel=profiles.profiles['money-wheel'];
const moneyStops=wheel.stopCounts.flatMap((count,i)=>Array.from({length:count},(_,j)=>({label:wheel.bets[i]!,order:(j+.5)/count}))).sort((a,b)=>a.order-b.order).map(p=>p.label);
export function physicalWheel(group:Group,piece:Piece,profileId:string) {
  const upright=piece.kind==='wheel',labels=upright?moneyStops:profileId==='american-roulette'?usPockets:euroPockets;
  const ctx=surface(1024,1024),radius=500,inside=upright?87:332;
  ctx.translate(512,512);
  labels.forEach((label,i)=>{
    ctx.save();ctx.rotate(i*turn/labels.length);
    const a=-Math.PI/2-Math.PI/labels.length,b=-Math.PI/2+Math.PI/labels.length;
    ctx.beginPath();ctx.arc(0,0,radius,a,b);ctx.arc(0,0,inside,b,a,true);ctx.closePath();
    ctx.fillStyle=upright?['#722e48','#243746','#357568','#6e4438'][i%4]!:/^0/.test(label)?'#186448':redPockets.has(label)?'#98334a':'#24232a';
    ctx.fill();ctx.strokeStyle='#ceb577';ctx.lineWidth=3;ctx.stroke();
    ctx.translate(0,upright?-402:-413);ctx.rotate(Math.PI/2);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff1c9';
    ctx.font='bold '+(upright?31:30)+'px serif';
    ctx.fillText(label==='Capybara Crown'?'CROWN':label==='Golden Yuzu'?'YUZU':label,0,0,upright?139:95);ctx.restore();
  });
  const mat=painted(ctx);mat.transparent=true;mat.alphaTest=.15;
  const diameter=upright?2.83:1.38;
  const face=new Mesh(new PlaneGeometry(diameter,diameter),mat);
  face.position.set(upright?0:-1.05,upright?2.28:1.217,upright?0:0);
  if(!upright)face.rotation.x=-Math.PI/2;
  group.add(face);
  const chosen=upright?Number(piece.values?.[0]??labels.indexOf(piece.value)):labels.indexOf(piece.value);
  const angle=Math.max(0,chosen)*turn/labels.length;
  const ball=upright?undefined:new Mesh(new SphereGeometry(.028,12,8),new MeshBasicMaterial({color:0xfff1c8}));
  if(ball)group.add(ball);
  const clapper=upright?new Group():undefined;
  if(clapper){
    const brass=new MeshBasicMaterial({color:0xe2bd70}),pin=new Mesh(new CylinderGeometry(.043,.043,.072,10),brass);
    pin.rotation.x=Math.PI/2;clapper.add(pin);
    const tongue=new Mesh(new ConeGeometry(.044,.18,3),brass);tongue.rotation.z=Math.PI;tongue.position.y=-.085;clapper.add(tongue);
    clapper.position.set(0,3.73,.061);group.add(clapper);
  }
  face.userData.readback=()=>{
    const a=ball?Math.atan2(ball.position.x-face.position.x,-ball.position.z)+face.rotation.z:face.rotation.z;
    const n=((Math.round(a*labels.length/turn)%labels.length)+labels.length)%labels.length;
    return [{kind:upright?'wheel':'pocket',value:labels[n],stop:n}];
  };
  return (age:number)=>{
    const t=clamp01(age/(upright?65:78)),rot=easeOut(t)*(turn*2+(upright?angle:.67));
    face.rotation.z=rot;
    if(clapper)clapper.rotation.z=.48*Math.sin(rot*labels.length)*(1-easeOut(t));
    if(ball){
      ball.visible=age>=0;
      // Clockwise orbit opposes the rotor; the final contact follows its winning pocket.
      const descent=clamp01((t-.48)/.38),fret=Math.sin(Math.PI*descent);
      const a=angle-rot+turn*5*easeOut(t/.86),r=.682-.086*easeOut(descent)+.012*fret*Math.sin(descent*turn*3);
      const lift=.038*(1-easeOut(descent))+.026*fret*Math.abs(Math.sin(descent*turn*2));
      ball.position.set(face.position.x+Math.sin(a)*r,1.245+lift,-Math.cos(a)*r);
    }
  };
}
