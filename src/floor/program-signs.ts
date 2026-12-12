import {BufferGeometry,CanvasTexture,Float32BufferAttribute,LinearFilter,Mesh,MeshBasicMaterial,SRGBColorSpace,TextureLoader,type Scene} from 'three';
import {assetUrl} from '../core/assets.ts';
import {idleCabinets,isCabinetTitle} from './idle-cabinets.ts';
import type {ResolvedProfile} from '../games/floor-catalog.ts';
import type {Station} from './resort-seating.ts';

const columns=4,tileW=256,tileH=40,capacity=64;
export function programSigns(scene:Scene,stations:Station[],profile:(s:Station)=>ResolvedProfile|undefined) {
  const cards=new Map<string,number>(),canvas=document.createElement('canvas');canvas.width=columns*tileW;canvas.height=tileH*16;
  const ctx=canvas.getContext('2d')!,map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;map.minFilter=LinearFilter;map.generateMipmaps=false;
  const geometry=new BufferGeometry(),pos=new Float32BufferAttribute(new Float32Array(capacity*36),3),uv=new Float32BufferAttribute(new Float32Array(capacity*24),2);
  geometry.setAttribute('position',pos);geometry.setAttribute('uv',uv);geometry.setDrawRange(0,0);
  const mesh=new Mesh(geometry,new MeshBasicMaterial({map}));mesh.name='Posted floor programs';mesh.frustumCulled=false;scene.add(mesh);
  let prior='';
  let cover:ReturnType<typeof idleCabinets>|undefined;
  const ready=new TextureLoader().loadAsync(assetUrl('art/machines/idle-cabinets.webp')).then(texture=>{
    cover=idleCabinets(scene,stations,s=>profile(s)?.id,texture);
    prior='';
  }).catch(()=>{}); // Existing posted placards still work when a texture is unavailable.
  function tile(p:ResolvedProfile) {
    let index=cards.get(p.id);if(index!==undefined)return index;
    index=cards.size;cards.set(p.id,index);
    const x=index%columns*tileW,y=Math.floor(index/columns)*tileH;
    ctx.fillStyle='#182e27';ctx.fillRect(x,y,tileW,tileH);ctx.strokeStyle='#be9e5f';ctx.lineWidth=2;ctx.strokeRect(x+2,y+2,tileW-4,tileH-4);
    ctx.fillStyle='#fff0b8';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 24px Georgia';
    ctx.fillText(p.title,x+tileW/2,y+tileH/2+1,tileW-12);map.needsUpdate=true;return index;
  }
  function update(x:number,z:number,ticks:number,active?:string|null,npc?:string|null){
    cover?.(active,npc);
    const key=[Math.round(x),Math.round(z),Math.floor(ticks/30),active].join();
    if(key===prior)return;prior=key;
    let count=0;
    for(const s of stations){
      const [sx,,sz]=s.target;
      if(count===capacity || s.id===active || Math.abs(sx-x)>8 || Math.abs(sz-z)>8)continue;
      const p=profile(s);if(!p || cover&&s.kind==='cabinet'&&isCabinetTitle(p.id))continue;
      const index=tile(p),left=index%columns/columns,right=left+1/columns,top=1-Math.floor(index/columns)/16,bottom=top-1/16;
      const machine=s.kind==='cabinet'||s.kind==='terminal',seat=s.seats[0]!;
      const length=machine?.86:1.20,h=machine?.15:.19;
      const dx=Math.sin(seat.yaw),dz=Math.cos(seat.yaw),distance=machine?.16:.47;
      const cx=sx-dx*distance,cz=sz-dz*distance,cy=machine?Math.min(2.05,s.bounds[4]-.09):s.kind==='booth'?1.96:1.25;
      const horizontalX=-dz*length/2,horizontalZ=dx*length/2;
      const lowL=[cx-horizontalX,cy-h/2,cz-horizontalZ],lowR=[cx+horizontalX,cy-h/2,cz+horizontalZ];
      const highL=[lowL[0]!,cy+h/2,lowL[2]!],highR=[lowR[0]!,cy+h/2,lowR[2]!];
      // Reverse the winding on the back face and keep its letters left to right.
      pos.set([...lowL,...lowR,...highR,...lowL,...highR,...highL,
        ...lowR,...lowL,...highL,...lowR,...highL,...highR],count*36);
      const face=[left,bottom,right,bottom,right,top,left,bottom,right,top,left,top];
      uv.set([...face,...face],count*24);count++;
    }
    mesh.visible=count>0;geometry.setDrawRange(0,count*12);pos.needsUpdate=true;uv.needsUpdate=true;
  }
  return Object.assign(update,{ready});
}
