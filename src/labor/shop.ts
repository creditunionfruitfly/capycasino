import { ink,cream,teal,gold,red,blue,showing,since,frames,type Paint } from './paper.ts';
import { stamps,type Parcel } from './parcel-post.ts';
import { patterns,type Socks } from './sock-hop.ts';
import type { Shelf } from './shelf-shuffle.ts';
import type { Seedling } from './seedling-squad.ts';
import type { JobId } from './shift.ts';
import { clamp } from './round.ts';

const column=(i:number)=>373+228*i;
const spine=(i:number,n:number)=>310+i*580/(n-1);

export function shopBackdrop(d:Paint,id:JobId){
  const {tiles,board,box,line,sprite,oval}=d;
  switch(id){
    case 'parcel-post':
      tiles('#9b3239','#662838',70);
      for(let j=0;j<3;j++){
        const x=column(j);
        board(x-108,15,216,337,'#e55942');
        for(const u of [-92,92])for(const v of [33,334])oval(x+u,v,6,6,gold,3);
        board(x-87,29,174,174,cream);
        box(x-85,215,170,62,ink,8,4,'#ffa461');
        box(x-81,219,162,19,'#844753',4);
        sprite(8+j,x,314,77);
      }
      box(0,351,960,33,'#f7ad69',0,4);
      for(let i=0;i<24;i++)line(40*i+10,360,40*i,375,i%2?red:blue,16);
      return;
    case 'sock-hop':
      tiles('#ffe179','#cf9d59',61);
      for(let j=0;j<3;j++)board(column(j)-104,56,208,270,'#fff3df');
      for(let i=0;i<4;i++)sprite(9,53+i*54,287,70);
      line(0,34,960,34,ink,24);line(0,32,960,32,teal,14);line(0,30,960,30,'#73d5c5',4);
      for(let j=0;j<3;j++)sprite(8,column(j),322,168);
      return;
    case 'shelf-shuffle':
      tiles('#a35836','#814036',82);
      board(228,8,718,272,'#643642');
      for(let i=0;i<24;i++){
        const x=250+i*28;
        box(x,9,24,51+i%4*9,[teal,red,blue,'#976c97'][i%4]!,3,3);
        line(x+4,32,x+20,32,gold);
      }
      board(217,40,734,27,'#f5ae52',5);
      board(217,259,734,30,'#f5ae52',5);
      sprite(7,112,351,113);sprite(8,868,337,98);
      return;
    case 'seedling-squad':
      tiles('#a6d7af','#5b9180',96);
      for(let i=0;i<11;i++)line(96*i+8,71,96*i+70,10,'#d8ebb9',7);
      for(let i=0;i<16;i++)sprite(6,18+64*i,308-i*21%48,116,i%2?.32:-.61);
      board(-10,329,980,60,'#bd724a',3);
      for(let i=0;i<10;i++)oval(50+i*96,357,6,6,'#78403b',2);
      board(275,12,660,148,cream);
  }
}

export function post(d:Paint,r:Parcel){
  const {sprite,worker,tag,box,badge,reduced}=d,i=showing(r),hit=r.marks[i];
  const symbol=r.labels[i]!,sent=r.sent[i],age=since(r);
  const travel=reduced?1:clamp(age/12,0,1);
  const to=hit&&sent!==undefined?column(sent):142;
  const x=hit===undefined?102:102+(to-102)*travel;
  const y=hit===undefined?85:85+(hit?155:180)*travel;
  worker(r,92,282,169,r.accepting&&r.age<11);
  sprite(4,201,316,106,reduced?0:.32);
  for(let j=0;j<3;j++){
    const u=column(j);
    sprite(r.chutes[j]!,u,95,124);
    tag(stamps[r.chutes[j]!]!,u,180,152,cream);
    if(sent===j){
      box(u-79,219,158,hit&&travel>.75?5:35,'#99aabe',4,3);
      badge(hit,u,312,77);
    }
  }
  if(hit===false&&travel===1)sprite(5,168,310,143);
  if(hit===undefined||travel<1){
    const size=hit===undefined?188:188-90*travel;
    sprite(3,x,y,size);
    sprite(symbol,x+.078*size,y-.074*size,size*.45);
    if(r.controls.assist&&hit===undefined){
      box(160,82,99,93,cream,11,4);sprite(symbol,209,129,94);
    }
  }
  tag(hit===undefined?stamps[symbol]!:hit?'Sent':'Return',100,hit===undefined?171:72,156,hit===false?red:gold,hit===false?cream:ink);
}

export function laundry(d:Paint,r:Socks) {
  const {worker,tag,sprite,box,badge,reduced}=d,i=showing(r);
  const sample=r.samples[i]!,hit=r.marks[i],age=since(r);
  worker(r,119,300,159,hit===true&&age<10);
  const sampleX=hit?74:130;
  sprite(sample,sampleX,102,hit?128:144);
  sprite(6,sampleX,37,71);
  if(hit){
    sprite(sample,178,112,140);
    sprite(!reduced&&age<8?7:6,179,37,72);
  }
  tag(patterns[sample]!,127,195,234,gold);
  for(const [j,pattern] of r.baskets[i]!.entries()){
    const x=column(j),focus=r.focus===j;
    if(focus){
      box(x-103,56,206,269,'#ffda7e',14,7,ink);
      box(x-95,65,190,250,'',11,4,teal);
    }
    const twin=r.controls.assist&&focus;
    if(twin)sprite(sample,x-48,181,103);
    const chosen=r.pegged[i]===j;
    const dy=reduced||!chosen?0:(hit?-1:1)*clamp(13-age,0,11)*4;
    sprite(pattern,x+(twin?43:0),179+dy,twin?126:183);
    tag(patterns[pattern]!,x,283,188,focus?teal:cream,focus?cream:ink,26);
    badge(chosen?hit:undefined,x,65,79);
  }
}

export function shop(d:Paint,r:Shelf) {
  const {worker,box,sprite,text,line,tag,badge,reduced}=d,i=showing(r);
  const {spines,book}=r.rows[i]!,n=spines.length,hit=r.marks[i],age=since(r);
  const w=clamp(370/n,72,112),height=178,x=spine(r.focus+.5,n);
  const volume=(id:number,x:number,y:number,num:number,width=w)=>{
    d.ctx.save();d.ctx.translate(x,y);d.ctx.scale(width/111,1);
    sprite(id,0,0,height*1.25);d.ctx.restore();
    text(num,x,y,36,ink,width-5);
  };
  worker(r,97,261,166,hit===true&&age<18);
  for(const [j,num] of spines.entries()){
    const u=spine(j,n);
    volume(j%2?3:0,u,170,num);
    if(j===n-1)break;
    const v=spine(j+.5,n),selected=j===r.focus;
    box(v-w*.42,92,w*.84,155,selected?'#fed280':'#563345',7,selected?5:2,selected?gold:'#f0c790');
    for(const edge of [-1,1])line(v+edge*w*.36,107,v+edge*w*.36,232,selected?ink:cream,3,8);
    text(j+1,v,173,31,selected?ink:cream);
  }
  tag('Return',115,33,172,cream);
  let u=164,v=149;
  if(hit!==undefined){
    const progress=reduced?1:clamp(age/13,0,1);
    u+=((hit?x:869)-u)*progress;
    v+=((hit?170:333)-v)*progress;
  }
  if(hit!==false||!reduced&&age<13)volume(1,u,v,book,hit?w*.76:95);
  else sprite(5,867,334,102);
  const before=spines[r.focus]!,after=spines[r.focus+1]!;
  tag(r.controls.assist?before+'     ?     '+after:'Find a gap for '+book,531,337,370,cream,ink,r.controls.assist?37:30);
  badge(hit,hit?x:794,hit?87:336,74);
  if(hit&&!reduced&&age>=13&&age<24)sprite(10,x,80,79);
}

export function nursery(d:Paint,r:Seedling) {
  const {box,line,tag,text,sprite,worker,badge,reduced}=d,i=showing(r);
  const hit=r.marks[i],level=r.levels[i]!/10,setting=r.bands[i]!;
  const target=315+setting*5.8,half=r.radius*5.8;
  const inside=Math.abs(level-setting)<=r.radius;
  box(315,58,580,56,'#378d95',9,4);
  const fill=reduced?Math.floor(level/2)*2:level;
  if(fill>0)box(315,58,fill*5.8,56,'#81e5ff',8);
  if(reduced)for(let j=1;j<50;j++)line(315+j*11.6,61,315+j*11.6,112,cream,1);
  for(let j=0;j<=10;j++){
    const x=315+j*58;
    line(x,99,x,112,ink,3);
    if(!(j%2))text(j*10,x,137,24);
  }
  box(target-half,53,half*2,66,inside?'#dcfa6166':'#ffcb5355',4,6);
  for(const x of [target-half,target+half])line(x,55,x,117,gold,4);
  line(315+level*5.8,51,315+level*5.8,120,ink,6);
  tag((setting-r.radius)+'–'+(setting+r.radius),target,32,131,inside?gold:cream);
  worker(r,123,212,259,r.pouring);
  const tilt=r.pouring&&!reduced;
  const pot=463+302*i;
  for(let j=0;j<2;j++){
    const x=463+j*302;
    sprite(3+j,x,280,156);sprite(r.marks[j]?7:5,x,215,125);
    const goal=r.bands[j]!;
    tag((goal-r.radius)+'–'+(goal+r.radius),x,291,125,i===j?gold:cream);
    badge(r.marks[j],x+(j?88:-84),280,64);
  }
  sprite(tilt?1:hit===undefined?0:2,pot-142,219,163,tilt?.59:0);
  if(tilt)for(let j=0;j<3;j++)sprite(8,pot-73+8*j,230+(frames(r.tick)*7+j*19)%56,28);
  const label=hit===undefined?inside?'Stop!':r.pouring?'Pouring':'Ready':hit?'Watered':level>setting?'Overflow':'Too little';
  tag(label+' · '+level.toFixed(1),139,333,258,inside?gold:cream);
}
