import { ink,cream,teal,gold,blue,red,showing,since,frames,type Paint } from './paper.ts';
import { awnings,type Bike } from './bento-by-bike.ts';
import type { Griddle } from './griddle-stack.ts';
import type { Mop } from './mop-sweep.ts';
import type { Stem } from './stem-trim.ts';
import type { JobId } from './shift.ts';
import { clamp } from './round.ts';

const lane=(i:number)=>306+i*142;
const row=(i:number)=>191+74*i;
const blade=580;

export function serviceBackdrop(d:Paint,id:JobId){
  const {tiles,box,board,line,sprite,oval}=d;
  switch(id){
    case 'griddle-stack':
      tiles('#db5542','#952f37',52);
      board(225,-16,721,356,'#713349',28);
      for(let i=0;i<5;i++){
        box(lane(i)-62,4,124,327,i%2?'#ffd485':'#ffe3a3',15);
        for(let j=0;j<7;j++)oval(lane(i),35+j*44,5,5,'#e6a870');
      }
      sprite(11,112,79,183);
      box(0,318,960,66,'#ea9951',0,5);
      for(let i=0;i<23;i++)box(42*i,361,42,23,i%2?cream:red);
      line(5,326,955,326,'#ffc17c',6);
      return;
    case 'bento-by-bike':
      box(0,0,960,165,'#ffe29c');
      oval(745,49,33,33,'#fab85a');
      for(let i=0;i<21;i++){
        const x=i*53-20,h=21+(i*37%51);
        box(x,102-h,48,h,'#f4ad76',5);
        for(let j=0;j<3;j++)box(x+5+j*14,112-h,7,12,cream,1);
      }
      box(0,96,960,69,'#39acab');
      for(let i=0;i<30;i++)line(i*38-15,110+i*23%42,i*38+18,110+i*23%42,'#a5e2c5',4);
      box(0,156,960,228,'#de935a',0,5);
      for(let i=0;i<3;i++)box(0,row(i)-32,960,65,i===1?'#d77c4d':'#ec995f');
      return;
    case 'mop-sweep':
      tiles('#addbbd','#609b96',64);
      for(let i=0;i<15;i++)for(let j=0;j<7;j++)oval(i*64,j*64,7,7,teal);
      board(-14,-12,230,408,'#6eb5ad');
      for(let i=0;i<7;i++)sprite(9,28+i*26,261-(i*53%216),30+(i%3)*13);
      sprite(2,61,302,129);sprite(3,154,303,118);
      return;
    case 'stem-trim':
      tiles('#a8749a','#774777',42);
      board(189,6,755,355,'#e5c6df');
      for(let i=0;i<5;i++)line(206+i*22,15,206,15+i*22,'#f5dfed');
      board(272,121,650,172,'#593450');
      for(let i=0;i<16;i++)line(304+i*39,271,304+i*39,i%5===0?239:257,'#fbcdac');
      for(let i=0;i<3;i++){sprite(5,69+i*35,108,130);sprite(2+i,49+i*51,72-i%2*20,106);}
      sprite(9,89,164,141);
  }
}

export function diner(d:Paint,r:Griddle) {
  const {sprite,line,box,text,tag,worker,badge,reduced}=d;
  const top=2+r.topping,x=lane(r.lane);
  worker(r,108,246,203,!r.done&&r.tick%30<8);
  sprite(10,182,298,90,.46);
  text('ORDER',111,41,21);
  [0,1,top].forEach((i,j)=>sprite(i,111,125-j*27,69));
  for(let i=0;i<5;i++){
    const selected=Math.abs(r.lane-i)<=(r.controls.assist?1:0);
    if(selected)box(lane(i)-59,10,118,304,'#fff7c780',12,6,teal);
    text(i+1,lane(i),340,28);
  }
  const fold=r.score===2&&r.tick>=r.arrivals[1]+12;
  sprite(fold?7:6,x,279,128);
  if(fold){sprite(8,113,82,115);sprite(14,x,190,96);}
  else {
    sprite(0,x,260,125);
    if(r.marks[0])sprite(1,x,231,122);
    if(r.marks[1])sprite(top,x,r.marks[0]?205:231,122);
    if(r.score===2)sprite(5,x,178,118);
  }
  for(const i of [0,1] as const){
    const v=lane(r.lanes[i]),prop=i===0?1:top;
    if(r.marks[i]!==undefined){
      if(!r.marks[i]){sprite(prop,v,264,98,.35);sprite(9,v,210,78);}
      badge(r.marks[i],v,44,68);
    }else if(i===r.item){
      const remaining=r.arrivals[i]-r.tick;
      const end=i===1&&r.marks[0]?205:231;
      line(v,27,v,end,red,5,11);
      if(reduced)for(let j=0;j<5;j++)d.oval(v,99+j*26,11,11,remaining<=(5-j)*22?teal:cream,3);
      sprite(prop,v,reduced?50:end-(end-44)*clamp(remaining/87,0,1),122);
    }
  }
  tag(fold?'Served!':r.item?'Topping':'Patty',110,354,183,cream);
}

export function street(d:Paint,r:Bike){
  const {box,board,tag,worker,sprite,line,oval,badge,reduced}=d;
  const panel=r.beside>=0?r.beside:clamp(Math.round((r.tick-117)/54),0,2);
  const target=r.arrival(r.target),dist=r.tick-target;
  // Let the correct porch stay still for the extra assist window.
  const hold=r.controls.assist?Math.sign(dist)*Math.min(14,Math.max(0,36-Math.abs(dist)),Math.abs(dist)):0;
  const ride=reduced?0:(r.tick-hold)*4;
  const y=row(r.lane),x=284;
  for(let j=0;j<2;j++)for(let i=0;i<12;i++){
    const u=i*96-ride%96;line(u,228+j*74,u+42,228+j*74,cream,5);
  }
  box(0,y-33,960,66,'#fff2ae77',0,4,cream);
  d.ctx.save();d.ctx.beginPath();d.ctx.rect(154,0,806,156);d.ctx.clip();
  for(let i=0;i<3;i++){
    const u=x+(reduced?(i-panel)*216:r.arrival(i)*4-ride);
    const near=r.beside===i, delivered=r.rang===i&&r.marks[1];
    board(u-77,22,154,131,near?gold:cream);
    sprite(r.doors[i]!,u,60,107);
    tag(awnings[r.doors[i]!]!,u,130,145,near?teal:blue,cream);
    if(r.rang===i&&!delivered)sprite(11,u,88,128);
    if(delivered){
      const v=reduced?85:Math.max(85,165-since(r)*4);
      sprite(10,u-50,v,58);sprite(10,u+50,v,58);sprite(6,u,v,92);
    }
  }
  d.ctx.restore();
  if(r.tick<r.cartAt+24){
    const cartX=reduced?r.marks[0]===undefined?543:95:x+(r.cartAt-r.tick)*9;
    sprite(5,cartX,row(r.cart)-7,119);
    badge(r.marks[0],cartX,row(r.cart),81);
  }
  board(9,8,143,137,cream);
  sprite(r.doors[r.target]!,80,51,98);
  tag(awnings[r.doors[r.target]!]!,80,123,132,gold);
  for(let i=0;i<3;i++)tag(i+1,913,row(i),62,r.lane===i?gold:cream);
  oval(x,y+23,103,11,'#5a282761');
  for(const dx of [-64,62])sprite(3,x+dx,y,68,reduced?0:frames(r.tick)*.51);
  sprite(4,x,y-24,163);
  worker(r,x-12,y-73,r.lane===0?124:141,!r.done);
  if(!r.marks[1])sprite(6,x-80,y-56,75);
  if(r.beside>=0&&!r.done){
    sprite(7,x+106,y-28,92,reduced?0:Math.sin(frames(r.tick))*0.2);
    tag(awnings[r.doors[r.beside]!]!,x+226,y,141,gold);
  }
  badge(r.marks[1],x+95,y-35);
}
export function hall(d:Paint,r:Mop){
  const {sprite,worker,tag,oval,line,reduced}=d;
  worker(r,109,140,213,r.sweeping);
  if(r.mat){
    sprite(6,r.mat.x,r.mat.y,161);
    tag('Dry mat',r.mat.x,r.mat.y,119,cream,ink,24);
  }
  r.sections.forEach((section,i)=>{
    const middle=section[1]!;
    for(const t of section){
      if(!t.wet){sprite(14,t.x,t.y,43);continue;}
      sprite(4,t.x,t.y,i?102:134);
      for(let j=-1;j<=1;j++)line(t.x+j*14-9,t.y+14,t.x+j*14+9,t.y-14,'#8f393e',4);
    }
    if(section.some(t=>t.wet)){
      const y=middle.y+(i&&r.mat?(middle.y>190?68:-64):(middle.y>190?-79:79));
      tag(i?'Trail':'Juice',middle.x+(i?45:0),y,112,cream);
      sprite(5,middle.x+(i?131:86),y,53,.3);
    }else d.badge(true,middle.x,middle.y,79);
  });
  oval(r.x,r.y,r.radius,r.radius,'#fafff352',5,teal);
  sprite(!reduced&&r.sweeping&&frames(r.tick)%4<2?1:0,r.x,r.y-24,121);
  if(!r.lifted&&r.tick<71&&r.x===306)sprite(7,r.x,r.y+2,81);
}

export function florist(d:Paint,r:Stem) {
  const {box,sprite,line,tag,worker,badge,reduced}=d,i=showing(r);
  const cut=r.marks[i],end=r.cutAt[i]??r.centers[i]+r.band+1;
  const distance=cut===undefined?r.distance:r.centers[i]-end;
  const offset=clamp(distance*4,-245,272);
  const x=blade+(reduced?0:offset),pointer=blade-(reduced?offset:0);
  const aligned=Math.abs(distance)<=r.band;
  worker(r,133,263,240,cut===undefined&&aligned);
  line(305,190,881,190,ink,24);line(305,190,881,190,'#8acb63',15);
  const bloom=clamp(x+188,695,856);
  sprite(5,bloom-31,182,91,-.3);sprite(2+i,bloom,187,112);
  box(x-r.band*4,138,r.band*8,119,aligned?'#8ce8bc':'#ffb5ce',10,4);
  line(x,140,x,255,ink,4,9);
  for(const dir of [-1,1])line(pointer,131,pointer+dir*15,116,gold,8);
  line(pointer,132,pointer,278,gold,4);
  sprite(cut===undefined?0:1,pointer,278,147);
  tag(cut===undefined?aligned?'Snip now!':'At the ribbon':cut?'Trimmed':'Missed',556,62,283,aligned?gold:cream,ink,32);
  if(cut){
    const y=reduced?305:Math.min(305,201+since(r)*6);
    sprite(5,841,y-47,87);sprite(2+i,847,y-73,81);sprite(6,842,y,113);
  }
  badge(cut,358,63,80);
}
