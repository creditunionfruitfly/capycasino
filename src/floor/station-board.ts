import { Mesh, PlaneGeometry, type Group, type Scene } from 'three';
import posts from '../../data/resort-staff.json' with {type:'json'};
import type { Piece } from '../games/station-types.ts';
import type { Station } from './resort-seating.ts';
import { painted, surface } from './piece-paint.ts';

export interface PublicBoard {title:string;event:string;lines:string[];balls?:number[]}
export type BoardAt=(tick:number)=>PublicBoard;

export function paintBoard(ctx:CanvasRenderingContext2D,data:PublicBoard) {
  const width=ctx.canvas.width,height=ctx.canvas.height;
  ctx.save();ctx.scale(width/1024,height/384);
  ctx.fillStyle='#172832';ctx.fillRect(0,0,1024,384);
  ctx.strokeStyle='#c7a369';ctx.lineWidth=8;ctx.strokeRect(4,4,1016,376);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f9e9c6';ctx.font='bold 39px serif';
  ctx.fillText(data.title,512,42,960);ctx.font='bold 27px sans-serif';ctx.fillStyle='#d2b575';ctx.fillText(data.event,512,89,960);
  if(data.balls?.length){
    data.balls.forEach((ball,i)=>{
      const x=90+i%10*94,y=154+Math.floor(i/10)*82;ctx.beginPath();ctx.arc(x,y,31,0,Math.PI*2);
      ctx.fillStyle='#f4dfab';ctx.fill();ctx.fillStyle='#242634';ctx.font='bold 34px sans-serif';ctx.fillText(String(ball),x,y);
    });
  }
  const rows=data.balls?.length?data.lines.slice(0,1):data.lines.slice(0,6);
  ctx.fillStyle='#e1e7dc';ctx.font='bold 27px sans-serif';
  rows.forEach((s,i)=>ctx.fillText(s,512,data.balls?.length?324:132+i*40,935));ctx.restore();
}
const boards=new WeakMap<Scene,Map<string,ReturnType<typeof boardScreen>>>();
function boardScreen(scene:Scene,keno:boolean,source:BoardAt) {
  const ctx=surface(1024,384),mat=painted(ctx);
  const panel=new Mesh(new PlaneGeometry(keno?4.77:5.77,keno?1.58:1.33),mat);
  panel.position.set(keno?12:11.8,2.30,keno?20.695:13.905);panel.name=keno?'Keno public draw':'Book public markets';scene.add(panel);
  let last=-1,prior='';
  return {
    source(next:BoardAt){source=next;last=-1;},
    update(tick:number){
      if(Math.floor(tick/30)===last)return;
      last=Math.floor(tick/30);const data=source(tick),stamp=JSON.stringify(data);if(stamp===prior)return;
      prior=stamp;paintBoard(ctx,data);mat.map!.needsUpdate=true;
    }
  };
}
export function setPublicBoard(scene:Scene,id:string,at:BoardAt,tick:number) {
  const screens=boards.get(scene)??new Map<string,ReturnType<typeof boardScreen>>();
  boards.set(scene,screens);const key=id==='keno'?'keno':'book';
  const existing=screens.get(key);
  if(existing)existing.source(at);else screens.set(key,boardScreen(scene,key==='keno',at));
  screens.get(key)!.update(tick);
}
export function refreshPublicBoards(scene:Scene,tick:number) {for(const b of boards.get(scene)?.values()??[])b.update(tick);}

export function ticketSlip(parent:Group,station:Station,pieces:Piece[],stake:number,gross:number|undefined) {
  const slips=pieces.filter(p=>p.kind==='ticket');if(!slips.length)return;
  const ctx=surface(384,256);ctx.fillStyle='#f7efda';ctx.fillRect(0,0,384,256);ctx.fillStyle='#353022';
  ctx.textAlign='left';ctx.font='bold 26px serif';ctx.fillText('CAPY CASINO',15,35);
  ctx.strokeStyle='#9b8262';ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(12,49);ctx.lineTo(370,49);ctx.stroke();
  ctx.font='bold 25px sans-serif';ctx.fillText(slips[0]!.label,15,85,352);
  ctx.font='22px sans-serif';ctx.fillText(slips[0]!.value,15,123,352);
  ctx.fillText('Stake CB$ '+(stake/100).toFixed(2),15,162);
  ctx.fillText(gross===undefined?'Open ticket':'Return CB$ '+(gross/100).toFixed(2),15,201);
  const ticket=new Mesh(new PlaneGeometry(.21,.14),painted(ctx));ticket.name='Printed wager ticket';parent.add(ticket);
  if(station.kind==='booth'){
    const desk=posts.stations.find(p=>p.id===station.id);
    if(!desk)return;
    ticket.position.set(desk.position[0]!+.40-parent.position.x,.931,desk.position[1]!+.51-parent.position.z);
    ticket.rotation.x=-Math.PI/2;
  }else{ticket.position.set(.30,.973,.284);ticket.rotation.x=-1;}
}
