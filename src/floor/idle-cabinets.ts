import {BufferAttribute,BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,SRGBColorSpace,type Scene,type Texture} from 'three';
import panels from '../../art/machines/panels.json' with {type:'json'};
import type {Station} from './resort-seating.ts';

// The source order and padded rectangles are shared with tools/art/machines/idle.py.
const slots=new Map(panels.filter(p=>p.id!=='court-faces').map((p,i)=>[p.id,i]));
const atlasSize=1024,cell=256;
export const isCabinetTitle=(id:string)=>slots.has(id);

export function idleCabinets(scene:Scene,stations:Station[],title:(station:Station)=>string|undefined,texture:Texture){
  const positions:number[]=[],uvs:number[]=[],indices:number[]=[],firstIndex=new Map<string,number>();
  for(const station of stations){
    if(station.kind!=='cabinet')continue;
    const slot=slots.get(title(station)??'');
    if(slot===undefined)continue;
    firstIndex.set(station.id,indices.length);
    const [x,,z]=station.target,angle=station.seats[0]!.yaw+Math.PI,cos=Math.cos(angle),sin=Math.sin(angle);
    const left=((slot%4)*cell+2.5)/atlasSize,right=((slot%4)*cell+253.5)/atlasSize;
    const row=Math.floor(slot/4)*cell;
    function face(width:number,bottom:number,top:number,depthBelow:number,depthAbove:number,firstPixel:number,lastPixel:number) {
      const firstVertex=positions.length/3;
      for(const [across,y,depth] of [[-width/2,bottom,depthBelow],[width/2,bottom,depthBelow],[width/2,top,depthAbove],[-width/2,top,depthAbove]] as const)
        positions.push(x+across*cos+depth*sin,y,z+depth*cos-across*sin);
      const low=1-(row+lastPixel+.5)/atlasSize,high=1-(row+firstPixel+.5)/atlasSize;
      uvs.push(left,low,right,low,right,high,left,high);
      indices.push(firstVertex,firstVertex+1,firstVertex+2,firstVertex,firstVertex+2,firstVertex+3);
    }
    // The header sits within the original brass frame. The tilted screen stands
    // just ahead of the baked stepper glass and poker lettering.
    face(1.17,1.972,2.188,-.047,-.047,2,61);
    face(.99,1.241,1.889,.142,.094,68,253);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  const index=new BufferAttribute(new Uint16Array(indices),1);
  geometry.setIndex(index);geometry.computeBoundingSphere();
  texture.colorSpace=SRGBColorSpace;
  const mesh=new Mesh(geometry,new MeshBasicMaterial({map:texture}));mesh.name='Idle cabinet marquees and screens';scene.add(mesh);

  let formerPlayer:string|undefined,formerNpc:string|undefined;
  function ready(id?:string|null){
    return id && firstIndex.has(id) && scene.children.some(child=>child.userData.station===id&&child.userData.cabinetArtReady) ? id : undefined;
  }
  function visible(id:string,show:boolean){
    const start=firstIndex.get(id)!;
    for(let i=start;i<start+12;i++)index.setX(i,show?indices[i]!:indices[start]!);
    index.addUpdateRange(start,12);index.needsUpdate=true;
  }
  return (playerId?:string|null,npcId?:string|null)=>{
    const player=ready(playerId),npc=ready(npcId);
    if(formerPlayer===player&&formerNpc===npc)return;
    for(const old of [formerPlayer,formerNpc])if(old&&old!==player&&old!==npc)visible(old,true);
    for(const next of [player,npc])if(next&&next!==formerPlayer&&next!==formerNpc)visible(next,false);
    formerPlayer=player;formerNpc=npc;
  };
}
