import { Color, Quaternion, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import { PlayClock } from '../core/clock.ts';
import type { Walker } from '../floor/navigation.ts';
import type { CastDirection, CastMark, mountStaff } from '../floor/resort-staff.ts';
import type { Point } from '../floor/seat-path.ts';
import { along, between, distance, facing, progress } from '../heat/blocking.ts';
import type { LightRanker, RankedLight } from '../render/lights.ts';
import { collectionMarks, type Chair } from './collection-blocking.ts';
import { handoff, sealedNote } from './envelope.ts';
import { quietArea } from './quiet-area.ts';

const tells={
  mudslide:['drink-sip',1.433],pinstripe:['tie-straighten',1.067],knuckles:['knuckle-crack',1.133],
  lefty:['sleeve-twitch',.7],accountant:['calculator-tap',1.233],
} as const;
type Enforcer=keyof typeof tells;
type Staff=Pick<Awaited<ReturnType<typeof mountStaff>>,'direction'|'direct'|'poses'>;
export interface DebtCue {
  phase:'waiting'|'approach'|'fight'|'resolution'|'envelope';
  actor?:Enforcer;elapsed:number;won?:boolean;seat?:Chair;
}

function gesture(id:Enforcer,cue:DebtCue,metres:number,reduced:boolean):{
  action:string;time:number;travel:number;weight?:number;
}{
  const ticks=Math.max(cue.elapsed,0),walk=metres/.78*PlayClock.hz;
  if(cue.phase==='resolution'){
    const t=reduced?1:progress(ticks/32);
    return {action:cue.won?'sulk':'gloat',time:t*(cue.won?1.6:1.333),travel:1};
  }
  if(!reduced&&cue.phase==='approach'){
    if(ticks<walk)return {action:'swagger',time:ticks/PlayClock.hz,travel:ticks/walk};
    if(ticks<walk+21){
      const hold=ticks-walk;
      return {action:'path-block',time:.66+hold*.045,travel:1,weight:progress(Math.min(hold,21-hold)/5)};
    }
  }
  const [action,hold]=tells[id];
  const t=reduced||cue.phase==='fight'?1:progress((ticks-walk-21)/26);
  return {action,time:hold*t,travel:1};
}

/** Run after Heat's frame and before the staff update. Reuse the resident
 * in the active cast, even though the resort clock pauses for a collection. */
export function debtScene(scene:Scene,camera:PerspectiveCamera,player:Object3D,walker:Walker,
  staff:Staff|undefined,tier:'desktop'|'phone'|'low',ranker?:LightRanker){
  const marks=collectionMarks(walker.layout);
  const position=new Vector3(),rotation=player.rotation.clone(),lens=new Vector3(),angle=new Quaternion();
  const forward=new Vector3(),key:RankedLight={id:-2,position:new Vector3(),range:4.4,color:new Color(0xffd8a0),intensity:1.45};
  const slot=ranker?.slots.at(-1);
  let oldLight:RankedLight|undefined,oldWeight=0,visible=false;
  let directed=false,captured=false,previous:CastDirection|undefined,offset:PerspectiveCamera['view']=null;
  let actor:Enforcer|undefined,waiting:Point|undefined,plan:ReturnType<typeof marks.duel>;
  let note:ReturnType<typeof sealedNote>|undefined;
  const stats={phase:'' as DebtCue['phase']|'',actor:'',action:'',position:undefined as Point|undefined,
    guest:undefined as Point|undefined,eye:undefined as Point|undefined,travel:0};
  function direct(id:string,mark:CastMark,clear?:CastDirection['clear']){
    previous=staff?.direction;directed=true;
    // A watcher may remain on duty while a hand is still in progress.
    const cast=new Map<string,CastMark>(clear?undefined:previous?.marks);
    cast.set(id,mark);staff?.direct({marks:cast,clear});
    stats.actor=id;stats.action=mark.action;stats.position=mark.position;
  }
  function capture(){
    captured=true;position.copy(player.position);rotation.copy(player.rotation);visible=player.visible;
    lens.copy(camera.position);angle.copy(camera.quaternion);
    offset=camera.view?.enabled?{...camera.view}:null;
    if(offset)camera.clearViewOffset();
    if(slot){oldLight=slot.light;oldWeight=slot.weight;slot.light=key;slot.weight=1;}
  }
  function restore(){
    if(directed)staff?.direct(previous);
    directed=false;
    if(!captured)return;
    captured=false;
    if(note)note.visible=false;
    player.visible=visible;player.position.copy(position);player.rotation.copy(rotation);
    camera.position.copy(lens);camera.quaternion.copy(angle);
    if(offset)camera.setViewOffset(offset.fullWidth,offset.fullHeight,offset.offsetX,offset.offsetY,offset.width,offset.height);
    camera.updateMatrixWorld();
    if(slot){slot.light=oldLight;slot.weight=oldWeight;}
  }
  function envelope(cue:DebtCue,reduced:boolean){
    const id='the-big-cheese',resident=staff?.poses.find(p=>p.actor===id);
    if(!resident||resident.action==='swagger')return;
    const vip=resident.position[0]<-8;
    const {actor:at,paper:[x,z],y,time}=handoff(vip,cue.elapsed,reduced);
    capture();player.visible=false;
    if(!note){note=sealedNote();scene.add(note);}
    note.visible=true;note.position.set(x,y,z);
    note.rotation.set(0,Math.PI/2,Math.max(0,1.31-time)*.48);
    note.scale.setScalar(vip?.094:.134);
    const grip=time<1.88?{hand:'l' as const,point:new Vector3(x-.045,y+.036,z)}:undefined;
    direct(id,{position:at,yaw:Math.PI/2,action:'envelope-slide',height:resident.height,time,grip},[...at,2.15]);
    camera.position.set(at[0]+2.14,1.38,at[1]+(vip?-.18:.6));
    camera.lookAt(at[0]+.31,.79,at[1]-(vip?.18:.03));
    key.position.set(at[0]+1.21,2.17,at[1]+.41);
  }
  function frame(cue:DebtCue|undefined,reduced:boolean){
    restore();
    stats.phase=cue?.phase??'';stats.actor=stats.action='';stats.travel=0;
    stats.position=stats.guest=stats.eye=undefined;
    if(note&&cue?.phase!=='envelope'){
      scene.remove(note);note.geometry.dispose();note.material.dispose();note=undefined;
    }
    if(!cue||cue.actor!==actor){actor=cue?.actor;plan=undefined;waiting=undefined;}
    if(!cue||!staff||staff.direction?.exclusive||staff.direction?.clear)return;
    if(cue.phase==='envelope'){envelope(cue,reduced);return;}
    const at:Point=[walker.x,walker.z];
    if(!actor||quietArea(...at))return;
    if(cue.phase==='waiting'){
      plan=undefined;
      camera.getWorldDirection(forward);forward.y=0;forward.normalize();
      waiting=marks.wait(at,walker.facing,{eye:[camera.position.x,camera.position.z],
        direction:[forward.x,forward.z],halfWidth:camera.aspect*Math.tan(camera.fov*Math.PI/360)/camera.zoom},cue.seat);
      if(waiting)direct(actor,{position:waiting,yaw:facing(waiting,at),action:'pillar-lean',
        time:reduced?2.2:cue.elapsed/PlayClock.hz,gaze:new Vector3(at[0],1.43,at[1])});
      return;
    }
    plan??=marks.duel(at,walker.facing,waiting);
    if(!plan)return;
    const {from,to,eye,guest,aim,heading}=plan;
    const {action,time,travel,weight}=gesture(actor,cue,distance(from,to),reduced);
    const mark=between(from,to,travel);
    capture();player.visible=true;player.position.set(guest[0],0,guest[1]);player.rotation.set(0,heading,0);
    camera.position.set(eye[0],1.66,eye[1]);camera.lookAt(aim[0],tier==='desktop'?1.035:.94,aim[1]);
    key.position.set(guest[0],2.29,guest[1]);
    // Keep fitted contact gestures (the tumbler and calculator) intact.
    const gaze=action==='swagger'||action==='path-block'?new Vector3(guest[0],1.41,guest[1]):undefined;
    direct(actor,{position:mark,yaw:facing(mark,guest),action,time,gaze,weight},[...along(guest,heading,.82),2.31]);
    stats.eye=eye;stats.guest=guest;stats.travel=travel;
  }
  return {frame,restore,stats};
}
