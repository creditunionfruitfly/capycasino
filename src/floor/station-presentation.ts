import { Group, InstancedMesh, Mesh, Raycaster, Vector2, type Camera, type Material, type MeshBasicMaterial, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import titles from '../../data/machine-rules.json' with {type:'json'};
import type { Piece } from '../games/station-types.ts';
import type { GripEvent } from './cast-props.ts';
import type { Station } from './resort-seating.ts';
import { lightPhysicalPieces } from './piece-light.ts';
import type { LightRanker } from '../render/lights.ts';
import { artSheet } from './piece-paint.ts';
import { setPublicBoard,refreshPublicBoards,ticketSlip } from './station-board.ts';
import { cabinet, type ShowOptions } from './station-cabinet.ts';
import { clearTableIllustrations } from './station-decor.ts';
import { board, felt, chipStacks } from './station-felt.ts';

function dispose(root:Group) {
  root.removeFromParent();
  const mats=new Set<Material>(),geometries=new Set<Mesh['geometry']>();
  root.traverse((p:Object3D)=>{
    if(p instanceof Mesh){
      if(p instanceof InstancedMesh)p.dispose();
      geometries.add(p.geometry);
      for(const m of Array.isArray(p.material)?p.material:[p.material])mats.add(m);
    }
  });
  for(const m of mats){(m as MeshBasicMaterial).map?.dispose();m.dispose();}
  for(const g of geometries)g.dispose();
}
const pokerTitles=new Set(['jacks-or-better','deuces-wild','bonus-poker']);
export function stationPresentation(scene:Scene,tier:'desktop'|'phone'|'low') {
  let active:Station|undefined,index=0,version=0,stamp=0,reduce=false;
  let stage:Group|undefined,handle:Mesh|undefined,frame:((tick:number,reduced:boolean)=>void)|undefined;
  let release:((pos:number[],tick:number,markTime:number)=>void)|undefined,stopTick=0,previous=new Set<string>(),latestProfile='';
  let physical:ReturnType<typeof lightPhysicalPieces>=[];
  let lastProbe=-Infinity,observed:unknown[]=[];
  let lastFaces:number[]=[],restoreIllustrations:(()=>void)|undefined;
  let draft:Group|undefined,draftMaterials:typeof physical=[];
  function preview(stacks?:ReadonlyMap<string,number[]>,take?:(name:string,chip:number)=>void){
    if(draft)dispose(draft);
    draft=undefined;draftMaterials=[];
    if(!active||!stacks?.size||active.kind!=='table'&&active.id!=='craps-rail')return;
    const seat=active.seats[index]!,[x,,z]=active.target;
    // Split tall stacks without changing their denomination. Large spreads use
    // the counted betting layout alone so a partial 3D preview never understates a bet.
    const piles:{name:string;value:number;count:number}[]=[];
    for(const [name,chips] of stacks){
      for(const value of new Set(chips)){
        for(let n=chips.filter(v=>v===value).length;n>0;n-=20){
          if(piles.length===10)return;
          piles.push({name,value,count:Math.min(20,n)});
        }
      }
    }
    draft=new Group(); draft.userData.tier=tier;
    draft.position.set(x,0,z);draft.rotation.y=Math.atan2(seat.position[0]-x,seat.position[1]-z);
    scene.add(draft);
    piles.forEach(({name,value,count},i)=>{
      const mesh=chipStacks(draft!,count*value,(i-(piles.length-1)/2)*.116,.19,name,value)!;
      mesh.userData.take=()=>take?.(name,value);
    });
    draftMaterials=lightPhysicalPieces(draft,tier);
  }
  function clear(){
    if(stage)dispose(stage);
    stage=undefined;lastProbe=-Infinity;observed=[];physical=[];frame=undefined;release=undefined;handle=undefined;
  }
  function seat(s?:Station,i=0){
    if(active?.id===s?.id&&index===i)return;
    preview();clear();restoreIllustrations?.();restoreIllustrations=undefined;version++;active=s;index=i;lastFaces=[];previous=new Set();latestProfile='';
  }
  function show(s:Station,pieces:Piece[],o:ShowOptions) {
    if(s.id!==active?.id)return;
    const current=++version,old=o.profileId===latestProfile?previous:new Set<string>(),starts=lastFaces;
    latestProfile=o.profileId;previous=new Set(pieces.map(p=>p.label+'|'+p.value));
    const machine=s.kind==='cabinet',terminal=s.kind==='terminal',usesCourts=pieces.some(p=>p.kind==='card')||pokerTitles.has(o.profileId);
    const usesTitle=machine&&(Object.hasOwn(titles.titles,o.profileId)||pokerTitles.has(o.profileId));
    let lastContact:{pos:number[];at:number;mark:number}|undefined;
    const build=(sheet?:HTMLImageElement,faces?:HTMLImageElement)=>{
      if(version!==current)return;
      clear();stage=new Group();stage.name='Committed pieces · '+s.id;stage.userData.station=s.id;stage.userData.tier=tier;
      stage.position.set(s.target[0],0,s.target[2]);scene.add(stage);
      if(machine||terminal){
        stage.rotation.y=(s.seats[index]??s.seats[0])!.yaw+Math.PI;
        const display=cabinet(stage,sheet,faces,pieces,o,starts,terminal);
        handle=display.handle;frame=display.step;lastFaces=display.finalStops;
        stopTick=o.tick+Math.max(120,Math.ceil(pieces.filter(p=>p.kind==='reel').length/3)*54+16);
      }else if(s.kind==='booth'){if(!o.boardAt)board(stage,s,pieces,o);}
      else{
        restoreIllustrations??=clearTableIllustrations(scene,s);
        if(s.id==='big-six')stage.position.set(-4.75,0,17.114);
        const view=felt(stage,s,index,pieces,o,faces,old);frame=view.step;
        if(lastContact)view.release(lastContact.pos,lastContact.at,lastContact.mark);
        release=(pos,at,mark)=>{
          if(view.release(pos,at,mark))lastContact={pos:[...pos],at,mark};
        };
        stopTick=o.tick+Math.max(156,pieces.length*2+87);
      }
      if(terminal||s.kind==='booth')ticketSlip(stage,s,pieces,o.stakeCents,o.grossCents);
      if(o.boardAt){setPublicBoard(scene,o.profileId,o.boardAt,o.tick);stopTick=Infinity;}
      physical=lightPhysicalPieces(stage,tier);
      frame?.(Math.max(o.tick,stamp),reduce);
    };
    const art=usesTitle?artSheet(o.profileId):undefined,courts=usesCourts?artSheet('court-faces'):undefined;
    if(art||courts){
      build();
      void Promise.all([art,courts]).then(([a,c])=>build(a,c)).catch(()=>build());
    }else build();
  }
  const ray=new Raycaster(),pointer=new Vector2();
  return {seat,show,preview,
    takeChip(x:number,y:number,camera:PerspectiveCamera,canvas:HTMLCanvasElement){
      if(!draft)return false;
      pointer.set(2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight);ray.setFromCamera(pointer,camera);
      const chip=ray.intersectObject(draft,true)[0]?.object;
      if(!chip)return false;
      chip.userData.take();return true;
    },
    readback(){
      if(!stage)return [];
      if(stamp-lastProbe>=15){
        observed=[];stage.traverse(node=>{if(node.userData.readback)observed.push(...node.userData.readback());});lastProbe=stamp;
      }
      return observed;
    },
    light(ranker:LightRanker,camera:Camera){for(const material of physical)material.upload(ranker,camera.matrixWorldInverse);for(const material of draftMaterials)material.upload(ranker,camera.matrixWorldInverse);},
    step(ticks:number,reduced:boolean){refreshPublicBoards(scene,ticks);const moving=stamp<=stopTick||reduced!==reduce;stamp=ticks;reduce=reduced;if(moving)frame?.(ticks,reduced);},
    contact(e:GripEvent){if((e.station===active?.id||active?.id==='craps-rail'&&e.station==='craps-stick')&&e.mark.type==='release')release?.(e.position,stamp,e.mark.time);},
    lever(x:number,y:number,camera:PerspectiveCamera,canvas:HTMLCanvasElement) {
      if(!handle)return false;
      handle.parent!.updateWorldMatrix(true,true);
      pointer.set(2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight);ray.setFromCamera(pointer,camera);
      return ray.intersectObject(handle.parent!,true).length>0;
    }};
}
