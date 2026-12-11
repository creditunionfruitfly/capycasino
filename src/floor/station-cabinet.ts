import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SphereGeometry } from 'three';
import rules from '../../data/machine-rules.json' with {type:'json'};
import profiles from '../../data/floor-programs.json' with {type:'json'};
import type { Piece } from '../games/station-types.ts';
import { paintBoard,type BoardAt } from './station-board.ts';
import { cardFace, painted, surface, tile } from './piece-paint.ts';
import { clamp01, reelAt } from './piece-motion.ts';

type Program = keyof typeof profiles.profiles;
const currency=(cents:number)=>(cents/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export interface ShowOptions {fresh:boolean;stakeCents:number;grossCents?:number;profileId:string;tick:number;fourColor?:boolean;boardAt?:BoardAt}

function label(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,max:number,color='#ffedc9'){
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+size+'px sans-serif';ctx.fillText(text,x,y,max);
}
function plane(parent:Group,w:number,h:number,x:number,y:number,z:number,mat:MeshBasicMaterial) {
  const mesh=new Mesh(new PlaneGeometry(w,h),mat);mesh.position.set(x,y,z);mesh.userData.display=true;parent.add(mesh);return mesh;
}
function drum(group:Group,art:HTMLImageElement,strip:number[],x:number) {
  const ctx=surface(80,80*strip.length);
  for (let i=0;i<strip.length;i++) tile(ctx,art,4+strip[i]!,0,i*80,80,80);
  const mat=painted(ctx),map=mat.map!;map.wrapT=RepeatWrapping;
  // Only the visible arc between the cabinet's upper and lower masks is tessellated.
  const geom=new PlaneGeometry(.285,.48,1,24),pos=geom.getAttribute('position'),uv=geom.getAttribute('uv');
  for(let i=0;i<pos.count;i++) {
    const v=uv.getY(i),angle=(v-.5)*1.64;
    pos.setY(i,Math.sin(angle)*.33);pos.setZ(i,.33*(Math.cos(angle)-1));
    uv.setY(i,(v-.5)*3/strip.length);
  }
  geom.computeVertexNormals();
  const mesh=new Mesh(geom,mat);mesh.position.set(x,1.57,.213);mesh.userData.display=true;group.add(mesh);
  return (index:number)=>{map.offset.y=1-(index+.5)/strip.length;};
}

export function cabinet(group:Group,art:HTMLImageElement|undefined,courts:HTMLImageElement|undefined,
  pieces:Piece[],opt:ShowOptions,previous:number[],terminal=false) {
  const id=opt.profileId,title=rules.titles[id as keyof typeof rules.titles],program=profiles.profiles[id as Program];
  const count=title?.strips.length??0,mechanical=count===3&&!terminal;
  const canvas=surface(768,480),mat=painted(canvas);
  const screen=plane(group,terminal?.98:.99,terminal?.72:.65,0,terminal?1.10:1.565,terminal?.018:.108,mat);
  screen.rotation.x=terminal?-1.02:-.074;
  if (art&&!terminal) {
    const marquee=surface(512,128);marquee.drawImage(art,0,0,512,128,0,0,512,128);
    plane(group,1.15,.255,0,1.994,.046,painted(marquee));
  }
  let handle:Mesh|undefined;
  const lever=new Group();
  if(mechanical){
    const line=new Mesh(new BoxGeometry(.925,.008,.007),new MeshBasicMaterial({color:0xd5a147}));
    line.position.set(0,1.57,.22);group.add(line);
    lever.position.set(.544,1.25,.206);group.add(lever);
    const rod=new Mesh(new CylinderGeometry(.018,.026,.335,8),new MeshBasicMaterial({color:0xbda992}));
    rod.position.y=.163;lever.add(rod);
    handle=new Mesh(new SphereGeometry(.064,12,8),new MeshBasicMaterial({color:0xa63c4a}));
    handle.position.y=.337;lever.add(handle);
  }
  const spinSets:Piece[][]=[];
  for(const p of pieces.filter(p=>p.kind==='reel')){
    if(p.label==='Reel 1'||!spinSets.length)spinSets.push([]);
    spinSets.at(-1)!.push(p);
  }
  const stops=(spin:number)=>Array.from({length:count},(_,i)=>Number(spinSets[spin]?.[i]?.values?.[3]??previous[i]??0));
  const finalStops=stops(Math.max(0,spinSets.length-1));
  const drums=mechanical&&art?title.strips.map((s,i)=>drum(group,art,s,(i-1)*.3)):[];
  const cards=pieces.filter(p=>p.kind==='card');
  const money='Stake '+currency(opt.stakeCents)+(opt.grossCents===undefined?'':'    Return '+currency(opt.grossCents)+'    Net '+currency(opt.grossCents-opt.stakeCents));
  const routes=pieces.filter(p=>p.kind==='message'&&p.label.startsWith('Line '));
  let last='';
  function draw(ticks:number,reduced:boolean) {
    const elapsed=reduced||!opt.fresh?100000:Math.max(0,ticks-opt.tick);
    const spin=Math.min(Math.max(0,spinSets.length-1),Math.floor(elapsed/54));
    const age=elapsed-54*spin,starts=spin?stops(spin-1):previous,ends=stops(spin);
    const offsets=ends.map((stop,i)=>reelAt(starts[i]??0,stop,title!.strips[i]!.length,spinSets.length?clamp01(age/(21+i*3)):1));
    for(let i=0;i<drums.length;i++)drums[i]!(offsets[i]!);
    if(handle)lever.rotation.x=spinSets.length&&age<20?Math.sin(age/20*Math.PI)*1.03:0;
    const boardPeriod=opt.boardAt?Math.floor(ticks/30):0;
    const settled=age>=21+count*3||!spinSets.length,stamp=[boardPeriod,spin,settled,...offsets.map(x=>Math.round(x*32))].join('/');
    if(last===stamp)return;last=stamp;
    const ctx=canvas;ctx.fillStyle='#1a1921';ctx.fillRect(0,0,768,480);
    if(art)ctx.drawImage(art,0,0,512,128,0,0,768,105);
    else label(ctx,program?.title??id,384,51,42,730);
    if(title&&art&&!mechanical) {
      const left=23,top=112,h=79,w=(768-2*left)/count;
      ctx.save();ctx.beginPath();ctx.rect(left,top,768-2*left,3*h);ctx.clip();
      for(let i=0;i<count;i++){
        const s=title.strips[i]!,position=offsets[i]!,base=Math.floor(position),fraction=position-base;
        for(let row=-1;row<=2;row++){
          const index=((base+row)%s.length+s.length)%s.length;
          tile(ctx,art,4+s[index]!,left+i*w,top+(row+1-fraction)*h,w-3,h-1);
        }
      }
      ctx.restore();
      for(let i=0;i<=count;i++){ctx.fillStyle='#bb9a51';ctx.fillRect(left+i*w-2,top,3,h*3);}
      if(settled&&spin===spinSets.length-1&&routes.length&&opt.grossCents!==undefined&&opt.grossCents>opt.stakeCents){
        const line=rules.paylines[Number(routes.at(-1)!.label.slice(5))-1];
        if(line){ctx.beginPath();for(let i=0;i<count;i++){const x=left+(i+.5)*w,y=top+(line[i]!+.5)*h;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}ctx.strokeStyle='#ffeb9d';ctx.lineWidth=4;ctx.stroke();}
      }
    } else if(cards.length){
      const w=Math.min(123,680/cards.length),h=Math.min(187,w*1.48);
      cards.forEach((p,i)=>{
        ctx.save();ctx.translate((768-cards.length*w)/2+i*w,143);cardFace(ctx,courts,p.value,w-6,h,opt.fourColor);ctx.restore();
        if(p.values?.includes('Held'))label(ctx,'HELD',(768-cards.length*w)/2+(i+.5)*w,335,22,w);
      });
    } else if(!mechanical) {
      for(const [i,p] of pieces.slice(-5).entries())label(ctx,p.label+'   '+p.value,384,136+i*43,30,718);
      if(!pieces.length) label(ctx,'Place your wager',384,232,33,680);
    }
    if(art)ctx.drawImage(art,0,384,512,128,0,357,768,123);
    const status=spin?'Free spin '+spin+' of '+(spinSets.length-1):pieces.find(p=>p.label==='Final hand')?.value;
    const info=status??(title?'Three matching symbols · '+title.triplePays.map(n=>n+'×').join('   '):program?.title??'');
    label(ctx,info,384,388,23,700);
    label(ctx,money,384,435,26,710);
    if(opt.boardAt)paintBoard(ctx,opt.boardAt(ticks));
    mat.map!.needsUpdate=true;
  }
  draw(opt.tick,!opt.fresh);
  return {step:draw,handle,finalStops};
}
