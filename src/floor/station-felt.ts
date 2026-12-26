import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector2, Vector3 } from 'three';
import type { Piece } from '../games/station-types.ts';
import type { Station } from './resort-seating.ts';
import { chipCounts, chipDenominations, chipPalette, clamp01, dieFaces, dieHeight, dieOrientation, easeOut } from './piece-motion.ts';
import { cardFace, diePaint, painted, surface } from './piece-paint.ts';
import type { ShowOptions } from './station-cabinet.ts';
import { physicalWheel } from './station-wheels.ts';

const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const deck=[...Array.from('♠♥♣♦').flatMap(s=>ranks.map(r=>r+s)),'Joker','Back'];
function cardsOnFelt(group:Group,pieces:Piece[],art:HTMLImageElement|undefined,opt:ShowOptions,handOrigin:Vector3,seatAngle:number,old:ReadonlySet<string>) {
  const cards=pieces.filter(p=>p.kind==='card');
  if(opt.grossCents===undefined&&/blackjack|yuzu-21|free-soak/.test(opt.profileId)&&cards.some(c=>c.label==='Dealer 1')&&!cards.some(c=>c.label==='Dealer 2'))
    cards.push({kind:'card',label:'Dealer 2',value:'Back'});
  if(!cards.length)return ()=>{};
  // Atlas pages have equal UV rectangles. The mesh stretches each face back to 5:7.
  const atlas=surface(1024,1024),face=surface(104,144);
  deck.forEach((value,i)=>{cardFace(face,art,value,104,144,opt.fourColor);atlas.drawImage(face.canvas,(i%8)*128,Math.floor(i/8)*146,128,146);});
  const groups=new Map<string,Piece[]>();
  for(const p of cards){const key=p.label.replace(/ \d+$/,'');if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(p);}
  const geom=new BufferGeometry(),positions=new Float32Array(cards.length*12),uv:number[]=[],indices:number[]=[];
  const info:{x:number;z:number;delay:number;previous:boolean}[]=[];
  const lane=(label:string)=>/Dealer|Banker/i.test(label)?'dealer':/Your|Player|Guest/i.test(label)?'guest':/Board|Community/i.test(label)?'board':'opponents';
  const places=new Map<string,{center:number;spacing:number}>();
  for(const role of ['dealer','guest','board','opponents']){
    const hands=Array.from(groups).filter(([key])=>lane(key)===role);
    const count=hands.reduce((sum,[,hand])=>sum+Math.max(0,hand.length-1),0);
    const gap=.06,spacing=Math.min(.165,(1.94-hands.length*(.156+gap))/Math.max(1,count));
    const widths=hands.map(([,hand])=>.156+(hand.length-1)*Math.max(.034,spacing));
    const total=widths.reduce((a,b)=>a+b,0)+gap*Math.max(0,hands.length-1);
    let left=-total/2;
    hands.forEach(([key],i)=>{places.set(key,{center:left+widths[i]!/2,spacing:Math.max(.034,spacing)});left+=widths[i]!+gap;});
  }
  // Face each row toward the occupied stool, including side and opposite seats.
  const sin=Math.sin(seatAngle),cos=Math.cos(seatAngle);
  for(const [name,hand] of groups){
    const role=lane(name),z={dealer:-.27,guest:.34,board:.08,opponents:-.12}[role];
    const {center,spacing}=places.get(name)!;
    hand.forEach((p,i)=>{
      const n=info.length,idx=deck.indexOf(p.value),id=idx<0?53:idx;
      const x0=((id%8)*128+1)/1024,x1=x0+126/1024,yt=1-(Math.floor(id/8)*146+1)/1024,yb=yt-144/1024;
      uv.push(x0,yb,x1,yb,x1,yt,x0,yt);indices.push(n*4,n*4+1,n*4+2,n*4,n*4+2,n*4+3);
      const across=center+(i-(hand.length-1)/2)*spacing;
      info.push({x:across*cos+z*sin,z:z*cos-across*sin,delay:n*2,previous:old.has(p.label+'|'+p.value)});
    });
  }
  const attribute=new Float32BufferAttribute(positions,3);geom.setAttribute('position',attribute);geom.setAttribute('uv',new Float32BufferAttribute(uv,2));geom.setIndex(indices);
  const normals=new Float32Array(cards.length*12);for(let i=1;i<normals.length;i+=3)normals[i]=1;geom.setAttribute('normal',new Float32BufferAttribute(normals,3));
  const mesh=new Mesh(geom,painted(atlas));mesh.material.name='card-stock';mesh.frustumCulled=false;group.add(mesh);
  mesh.userData.readback=()=>info.flatMap((_,i)=>{
    if(attribute.getX(i*4)===attribute.getX(i*4+1))return [];
    const coords=geom.getAttribute('uv'),col=Math.floor(coords.getX(i*4)*8),row=Math.floor((1-coords.getY(i*4+2))*1024/146);
    return [{kind:'card',value:deck[row*8+col]}];
  });
  return (age:number)=>{
    info.forEach((p,i)=>{
      if(!p.previous&&age<p.delay){
        for(let j=0;j<4;j++)attribute.setXYZ(i*4+j,0,0,0);
        return;
      }
      const t=p.previous?1:clamp01((age-p.delay)/13),u=easeOut(t);
      const x=handOrigin.x+(p.x-handOrigin.x)*u,z=handOrigin.z+(p.z-handOrigin.z)*u,y=1.064+(handOrigin.y-1.064)*(1-u)+.075*Math.sin(t*Math.PI)+i*.00014;
      for(const [j,[dx,dz]] of [[-.078,.107],[.078,.107],[.078,-.107],[-.078,-.107]].entries())
        attribute.setXYZ(i*4+j,x+dx!*cos+dz!*sin,y,z+dz!*cos-dx!*sin);
    });attribute.needsUpdate=true;
  };
}

function diceOnFelt(group:Group,pieces:Piece[],origin:Vector3) {
  const faces=pieces.filter(p=>p.kind==='die');if(!faces.length)return ()=>{};
  const atlas=surface(384,64);
  dieFaces.forEach((v,i)=>atlas.drawImage(diePaint(v).canvas,i*64,0));
  const geometry=new BoxGeometry(.104,.104,.104),uv=geometry.getAttribute('uv');geometry.clearGroups();
  for(let i=0;i<uv.count;i++)uv.setX(i,(Math.floor(i/4)+.015+.97*uv.getX(i))/6);
  const mat=painted(atlas),dice=faces.map(()=>new Mesh(geometry,mat));group.add(...dice);
  const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  for(const die of dice)die.userData.readback=()=>{
    if(!die.visible)return [];
    const face=axes.findIndex(n=>new Vector3().fromArray(n).applyQuaternion(die.quaternion).y>.999);
    return face<0?[]:[{kind:'die',value:String(dieFaces[Math.floor(uv.getX(face*4)*6)])}];
  };
  return (age:number)=>{
    dice.forEach((die,i)=>{
      die.visible=age>=i*2;
      const t=clamp01((age-i*2)/36),seg=t<=.56?t/.56:(t-.56)/.44;
      const endX=(i-(dice.length-1)/2)*.196,endZ=.195+.045*i;
      const px=.16+i*.07,pz=-.68;
      const x=t<=.56?origin.x+(px-origin.x)*seg:px+(endX-px)*easeOut(seg);
      const z=t<=.56?origin.z+(pz-origin.z)*seg:pz+(endZ-pz)*easeOut(seg);
      die.quaternion.copy(dieOrientation(Number(faces[i]!.value),t,2+i));
      // Use the rotated cube's support height so a turning corner cannot penetrate the layout.
      const e=die.quaternion, support=.052*(Math.abs(2*(e.x*e.y+e.w*e.z))+Math.abs(1-2*(e.x*e.x+e.z*e.z))+Math.abs(2*(e.y*e.z-e.w*e.x)));
      die.position.set(x,1.058+support+dieHeight(t),z);
    });
  };
}

function serveTea(group:Group,x:number,z:number){
  const profile=[[0,0],[.075,0],[.083,.008],[.075,.014],[.030,.014],[.038,.020],[.054,.088],[.049,.091],[.046,.077],[0,.077]];
  const shape=new LatheGeometry(profile.map(([r,h])=>new Vector2(r,h)),12);
  const points=shape.getAttribute('position'),colors=new Float32Array(points.count*3);
  const cream=new Color('#ecdbb7'),tea=new Color('#ae6e35'),trim=new Color('#66958f');
  for(let i=0;i<points.count;i++){
    const row=i%profile.length,ink=row>=8?tea:row===2||row===6?trim:cream;
    ink.toArray(colors,i*3);
  }
  shape.setAttribute('color',new Float32BufferAttribute(colors,3));
  const cup=new Mesh(shape,new MeshBasicMaterial({vertexColors:true}));cup.name='Citrus tea';cup.position.set(x,1.057,z);group.add(cup);
}

const chipColors=chipPalette.map(c=>new Color(c));
const centsByInk=new Map(chipColors.map((c,i)=>[c.getHex(),chipDenominations[i]!]));
export function chipStacks(group:Group,amount:number,x:number,z:number,label:string,denomination?:number) {
  const stacks=denomination?[{index:chipDenominations.indexOf(denomination),count:amount/denomination}]:chipCounts(amount);
  const all=stacks.reduce((n,s)=>n+s.count,0);
  if(!all)return;
  const inlay=group.userData.tier==='desktop';
  const geo=new CylinderGeometry(.038,.038,.009,inlay && all<=200 ? 32 : 12),surfaceColors=new Float32Array(geo.getAttribute('position').count*3).fill(1);
  if(inlay){
    // The cap has planar UVs. Keep its coordinates separate from the edge wrap.
    const normal=geo.getAttribute('normal'),uv=geo.getAttribute('uv');
    for(let i=0;i<normal.count;i++)if(normal.getY(i))uv.setY(i,uv.getY(i)+2);
  }else for(let i=0;i<26;i++){const c=(i%13)%3===0?.35:.95;surfaceColors.fill(c,i*3,i*3+3);}
  geo.setAttribute('color',new Float32BufferAttribute(surfaceColors,3));
  const mesh=new InstancedMesh(geo,new MeshBasicMaterial({vertexColors:true}),all);group.add(mesh);
  if(inlay)mesh.material.name='inlaid-chip';
  const obj=new Object3D(),ink=new Color();
  let n=0;for(const [j,s] of stacks.entries())for(let k=0;k<s.count;k++){
    obj.position.set(x+j*.082,1.062+.009*(k+.5),z);obj.updateMatrix();mesh.setMatrixAt(n,obj.matrix);mesh.setColorAt(n++,chipColors[s.index]!);
  }
  mesh.userData.readback=()=>{
    if(!mesh.visible)return [];
    let value=0;
    for(let i=0;i<mesh.count;i++){mesh.getColorAt(i,ink);value+=centsByInk.get(ink.getHex())??0;}
    return [{kind:'chips',label,value:String(value),count:mesh.count}];
  };
  return mesh;
}

export function felt(group:Group,station:Station,seatIndex:number,pieces:Piece[],opt:ShowOptions,art:HTMLImageElement|undefined,old:Set<string>){
  const seat=station.seats[seatIndex]??station.seats[0]!,seatX=seat.position[0]-station.target[0],seatAngle=Math.atan2(seatX,seat.position[1]-station.target[2]);
  const origin=new Vector3(0,1.35,-.49);
  if(station.dealer)origin.set(station.dealer[0]-station.target[0],1.31,(station.dealer[1]-station.target[2])*.64);
  let releaseAt:number|undefined;
  const cards=cardsOnFelt(group,pieces,art,opt,origin,seatAngle,old),dice=diceOnFelt(group,pieces,origin);
  const result=pieces.find(p=>p.kind==='wheel'||p.kind==='pocket');
  const wheel=result?physicalWheel(group,result,opt.profileId):undefined;
  const isWheel=station.id==='big-six',sin=Math.sin(seatAngle),cos=Math.cos(seatAngle);
  const sx=-.59*cos+.57*sin,sz=.57*cos+.59*sin;
  const wager=!isWheel?chipStacks(group,opt.stakeCents,sx,sz,'Wager'):undefined;
  const payout=!isWheel&&opt.grossCents?chipStacks(group,opt.grossCents,sx,sz,'Payout'):undefined;
  if(payout)payout.visible=false;
  if(!isWheel)for(const [i,p] of pieces.filter(p=>p.kind==='chips').entries())chipStacks(group,Number(p.value),-.74+(i%4)*.38,-.06+Math.floor(i/4)*.22,p.label);
  if(pieces.some(p=>p.kind==='message'&&p.label==='Citrus tea'))serveTea(group,.61*cos+.46*sin,.46*cos-.61*sin);
  return {
    step(tick:number,reduced:boolean){
      const age=reduced||!opt.fresh?100000:Math.max(0,tick-opt.tick);
      // A visible dealer releases from the actual paw marker. A distant or
      // culled actor has a fixed fallback so presentation always completes.
      if(releaseAt===undefined&&age>=62)releaseAt=62;
      const travel=age-(releaseAt??Infinity);
      cards(travel);dice(travel);wheel?.(travel);

      if(wager){wager.position.z=.28*(1-easeOut(age/12));wager.visible=travel<67||opt.grossCents===undefined;}
      if(payout){payout.visible=travel>=67;payout.position.z=-.52*(1-easeOut((travel-67)/16));}
    },
    release(position:number[],tick:number,markTime:number){
      const age=tick-opt.tick;
      if(releaseAt!==undefined||Math.abs(age-markTime*30)>8)return false;
      origin.set(position[0]!-group.position.x,position[1]!,position[2]!-group.position.z);
      releaseAt=Math.max(0,age);return true;
    },
  };
}

export function board(group:Group,station:Station,pieces:Piece[],opt:ShowOptions) {
  const ctx=surface(1024,384);ctx.fillStyle='#192932';ctx.fillRect(0,0,1024,384);
  ctx.strokeStyle='#c7a369';ctx.lineWidth=8;ctx.strokeRect(4,4,1016,376);
  ctx.fillStyle='#f7e8c7';ctx.font='bold 40px serif';ctx.textAlign='center';ctx.fillText(station.label,512,57);
  const balls=pieces.filter(p=>p.kind==='ball'),text=pieces.filter(p=>p.kind!=='ball');
  if(balls.length)balls.forEach((p,i)=>{const x=90+i%10*94,y=125+Math.floor(i/10)*82;ctx.beginPath();ctx.arc(x,y,31,0,Math.PI*2);ctx.fillStyle='#e6d1a3';ctx.fill();ctx.fillStyle='#242534';ctx.font='bold 31px sans-serif';ctx.fillText(p.value,x,y+11);});
  else for(const [i,p] of text.slice(-5).entries()){ctx.fillStyle='#e0ded4';ctx.font='30px sans-serif';ctx.fillText(p.label+'   '+p.value,512,123+i*43,920);}
  ctx.font='bold 27px sans-serif';ctx.fillStyle='#dec385';ctx.fillText(opt.grossCents===undefined?'Open tickets':'Return CB$ '+(opt.grossCents/100).toFixed(2),512,349);
  const panel=new Mesh(new PlaneGeometry(station.id==='keno-booth'?4.77:5.77,station.id==='keno-booth'?1.58:1.33),painted(ctx));panel.position.set(0,station.target[1],.145);panel.userData.display=true;group.add(panel);
}
