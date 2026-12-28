import { AnimationMixer, Color, Quaternion, Vector3, type Object3D, type PerspectiveCamera,
  type Scene, type WebGLRenderer } from 'three';
import { PlayClock } from '../core/clock.ts';
import type { Walker } from '../floor/navigation.ts';
import type { CastDirection, CastMark, mountStaff } from '../floor/resort-staff.ts';
import type { Point } from '../floor/seat-path.ts';
import type { LightRanker, RankedLight } from '../render/lights.ts';
import { along, between, blocking, bossAt, distance, facing, guards, progress,
  type HeatCue, type SceneSettings } from './blocking.ts';
import { benchFront, roomLayer, securityLens, securityRoom } from './security.ts';

export type { HeatCue, SceneSettings } from './blocking.ts';
type Staff=Awaited<ReturnType<typeof mountStaff>>;
const point=([x,z]:Point,y:number)=>new Vector3(x,y,z);
const halfTurn=Math.PI/2;
const ease=(t:number)=>t*t*(3-2*t);

/** bench-sit and seated-idle pull the hip 6 cm back from the root. Put the
 * pivot just beyond the front piping so bent knees clear it. Move the hips
 * forward before lowering the feet or turning toward the door. */
export function benchPose(seconds:number,release:boolean,reduced:boolean) {
  const duration=.68;
  const leave=release?(reduced?1:ease(progress(seconds/duration))):0;
  const settle=release||reduced?0:.18*(1-ease(progress(seconds/.63)));
  function pose(stand:number,x:number,dx:number,yaw:number,turn:number,lift:number) {
    const slide=ease(progress(stand/.72)),pivot=ease(progress((stand-.34)/.66));
    const position:Point=[-12+x+dx*stand,14.1+benchFront+.055+.36*slide];
    const height=lift*(1-stand)+.08*Math.sin(Math.PI*stand);
    return {position,height,yaw:yaw+turn*pivot,stand};
  }
  return {
    visitor:pose(leave+settle,-.76,.36,.22,1.05,.342),
    officer:pose(leave,.87,.2,0,1.98,.333),
    upright:leave===1,
    after:Math.max(0,seconds-duration),
  };
}

/** Only changes presentation. The world, hand, guest coordinates and clock
 * belong to the floor. The renderer restores the normal bindings after draw. */
export function heatScene(scene:Scene,renderer:WebGLRenderer,camera:PerspectiveCamera,player:Object3D,
  walker:Walker,staff:Staff|undefined,tier:'desktop'|'phone'|'low',settings:SceneSettings,ranker?:LightRanker) {
  const stage=blocking(walker.layout),mixer=new AnimationMixer(player);
  const marks=new Map<string,CastMark>(),direction:CastDirection={marks};
  const stats={
    phase:'ambient' as HeatCue['phase'],actor:'',action:'',playerAction:'',guards:0,ring:[] as number[],
    feedFrames:0,feedCalls:0,feedTriangles:0,secondsLeft:0,watching:false,
    actors:[] as {id:string;position:Point;action:string;yaw:number}[],
  };
  const slot=ranker?.slots.at(-1);
  const key:RankedLight={id:-1,position:new Vector3(),color:new Color(),range:4.8,intensity:1.48};
  let previousLight:RankedLight|undefined,weight=0;
  const lensFrom=new Vector3(),lensAngle=new Quaternion(),guestFrom=new Vector3(),guestAngle=player.rotation.clone();
  let mask=1,guestVisible=false,captured=false;
  const guestLayers=new Map<Object3D,number>();
  let room:ReturnType<typeof securityRoom>|undefined,film:ReturnType<typeof securityLens>|undefined;
  let circle:ReturnType<typeof stage.formation>|undefined,portrait:ReturnType<typeof stage.approach>|undefined;
  let lastPhase:HeatCue['phase']='ambient',lastActor='',lastElapsed=-1;

  function light(at:Point,white=false){
    if(!slot)return;
    key.position.set(at[0],white?2.98:2.33,at[1]);key.color.setHex(white?0xd9fcff:0xffcf98);
    key.intensity=white?2.35:1.18;slot.light=key;slot.weight=1;
  }
  function capture(){
    if(slot){previousLight=slot.light;weight=slot.weight;}
    lensFrom.copy(camera.position);lensAngle.copy(camera.quaternion);mask=camera.layers.mask;
    // The floor writes yaw alone. A round trip through a quaternion can turn
    // (0, π, 0) into (π, 0, π), reversing the next yaw-only assignment.
    guestFrom.copy(player.position);guestAngle.copy(player.rotation);guestVisible=player.visible;
    captured=true;
  }
  function restore(){
    if(!captured)return;
    captured=false;
    mixer.stopAllAction();
    film?.hide();staff?.direct();
    for(const [node,layer] of guestLayers)node.layers.mask=layer;
    guestLayers.clear();
    player.visible=guestVisible;player.position.copy(guestFrom);player.rotation.copy(guestAngle);
    camera.position.copy(lensFrom);camera.quaternion.copy(lensAngle);camera.layers.mask=mask;
    camera.updateMatrixWorld();
    if(slot){slot.light=previousLight;slot.weight=weight;}
  }
  function guest(at:Point,yaw:number,clip:string,time:number,y=0) {
    stats.playerAction=clip;
    player.visible=true;player.position.set(at[0],y,at[1]);player.rotation.set(0,yaw,0);
    if(staff){
      const action=mixer.clipAction(staff.playerClip(clip));
      action.play();action.time=time%action.getClip().duration;mixer.update(0);
    }
    player.updateMatrixWorld(true);
  }
  function cast(id:string,position:Point,yaw:number,action:string,time:number,extra:Partial<CastMark>={}){
    marks.set(id,{position,yaw,action,time,...extra});
  }

  function frame(cue:HeatCue|undefined,ticks:number,reduced:boolean) {
    restore();marks.clear();staff?.direct();
    direction.feed=undefined;direction.exclusive=false;direction.clear=undefined;
    const phase=cue?.phase??'ambient',elapsed=cue?.elapsed??0,seconds=elapsed/PlayClock.hz;
    const waiting=phase==='room'||phase==='release';
    if(!waiting && room){room.dispose();room=undefined;}
    if(phase!=='escort' && film){film.dispose();film=undefined;}
    const boss=cue?.speaker==='mrs-tusk'||cue?.speaker==='mr-marlowe'?cue.speaker:bossAt(ticks);
    const actor=waiting?'officer-doze':phase==='host'?'primrose':boss;
    const changed=phase!==lastPhase||actor!==lastActor||elapsed<lastElapsed;
    lastPhase=phase;lastActor=actor;lastElapsed=elapsed;
    stats.phase=phase;stats.action=stats.actor=stats.playerAction='';stats.ring=[];stats.actors=[];
    stats.guards=stats.feedCalls=stats.feedTriangles=stats.feedFrames=stats.secondsLeft=0;
    stats.watching=!!cue && cue.heat>=settings.noticed;
    if(!cue || phase==='ambient'&&!stats.watching){stage.reset();return;}
    const origin:Point=[walker.x,walker.z],eyes=point(origin,1.45);
    const count=Math.max(settings.minGuards,Math.min(settings.maxGuards,cue.guards??settings.minGuards));
    if(phase!=='ambient'){capture();stage.reset();}
    if(phase==='ambient'){
      const watch=stage.follow(boss,ticks,origin,walker.facing,!!cue.seated);
      const yaw=watch.walking?watch.yaw:watch.yaw+.23;
      cast(boss,watch.at,yaw,watch.walking?'patrol':'stare',ticks/PlayClock.hz,{gaze:eyes});
    }else if(phase==='surround'){
      if(changed||!circle)circle=stage.formation(origin,walker.facing,count,settings.ringMetres);
      const {center,places,yaw,camera:at}=circle;
      const t=reduced?1:progress(elapsed/(cue.duration||settings.surroundTicks));
      const moved=center===walker.layout.spawn?center:between(origin,center,ease(progress(t*3.8)));
      guest(moved,yaw,'paws-up',Math.min(1.21,2.35*t));
      const target=point(moved,1.43);
      direction.clear=[...center,2.6];
      const depth=distance(at,center);
      camera.position.copy(point(at,depth<3?4.35:3.56));
      camera.lookAt(point(along(center,yaw,Math.max(0,3.55-depth)*.48),tier==='desktop'?.5:.32));
      light(along(center,yaw,-.64));
      places.forEach(({from,to},i)=>{
        const arrival=progress((t-(i?0:.11))/(i?.49:.48));
        const position=between(from,to,arrival),walking=arrival<1&&distance(from,to)>.1;
        const action=i?(walking?'in-step-walk':'step-into-ring'):(walking?'patrol':'beckon');
        const time=walking?distance(from,position)/(i?.75:.58):
          i?Math.min(.98,Math.max(0,(t-.49)*6)):Math.min(1.44,Math.max(0,(t-.59)*5.6));
        cast(i?guards[i-1]!:boss,position,facing(position,center),action,time,{gaze:target});
        if(i)stats.ring.push(distance(position,moved));
      });
      stats.guards=stats.ring.length;
    }else if(phase==='escort'){
      const f=reduced?.56:progress(elapsed/(cue.duration||settings.escortTicks));
      const at:Point=[-7.92-3.35*f,17.38];
      guest(at,-halfTurn,'escorted-walk',f*5);
      direction.clear=[-9.6,17.38,3.8];
      // The paired guards walk abreast. Sample the moving shoulder on the
      // player's skeleton, rather than aiming a generic reach at the torso.
      guards.slice(0,count).forEach((id,i)=>{
        const side=i%2?-1:1,near=i<2;
        const position:Point=[at[0]+(near?.17:1.20),at[1]+side*(near?.813:.51)];
        const point=new Vector3(at[0],1.13,at[1]+side*.27);
        player.getObjectByName(side>0?'shoulder_l':'shoulder_r')?.getWorldPosition(point);
        cast(id,position,-halfTurn,near?'shoulder-escort':'in-step-walk',f*3.35/.75,
          near?{grip:{point,hand:side>0?'r':'l'}}:{});
      });
      cast(boss,[-6.74,18.5],-1.96,'arms-crossed',1.81,{gaze:point(at,1.4)});
      stats.guards=count;
      camera.position.set(-13.22,3.62,14.88);camera.lookAt(-9.86,.28,17.43);
      light([at[0]-.9,16.21]);
      film??=securityLens(scene);film.show(camera);
    }else if(waiting){
      room??=securityRoom(scene,renderer);
      const release=phase==='release';
      const {visitor,officer,upright,after}=benchPose(seconds,release,reduced);
      direction.feed=room.prepare(ticks,release?0:cue.remaining??0,reduced,release,visitor,officer);
      direction.exclusive=true;
      camera.layers.set(roomLayer);
      player.traverse(o=>{guestLayers.set(o,o.layers.mask);o.layers.set(roomLayer);});
      guest(visitor.position,visitor.yaw,upright?'stretch':'bench-sit',
        upright?Math.min(3.72,reduced?3.72:after*2.18):3.85*(1-visitor.stand),visitor.height);
      const pointAt=reduced?1:progress(after*PlayClock.hz/(cue.duration||settings.releaseTicks));
      const doze=!release&&!reduced&&seconds%19>=15;
      cast(actor,officer.position,officer.yaw,
        upright?'door-point':release?'stand-from-stool':doze?'nod-off':'read-paper',
        upright?Math.min(1.34,pointAt*3.3):release?3.85*officer.stand:reduced?1.89:ticks/PlayClock.hz,
        {layer:roomLayer,height:officer.height,gaze:upright?new Vector3(-9.2,1.66,13.65):undefined});
      camera.position.set(-12,1.72,18.54+Math.max(0,1.58-camera.aspect)*3.1);
      camera.lookAt(-12,.72,13.62);
      light([-12.88,15.78],true);
    }else{
      // A fixed guest-eye reverse shot also works at a stool or crowded table.
      if(changed||!portrait)portrait=stage.approach(origin,walker.facing,!!cue.seated);
      const {start,mark}=portrait;
      const arrival=reduced?1:progress(elapsed/Math.min(61,(cue.duration||120)*.52));
      const position=between(start,mark,arrival),walking=arrival<1&&distance(start,mark)>.15;
      if(actor===boss)stage.hold(actor,ticks,position);
      const yaw=facing(position,origin);
      const action=phase==='host'?'guide-guest':phase==='watch'?'earpiece-touch':phase==='notice'?'stare':'arms-crossed';
      const time=action==='stare'?seconds:Math.min(action==='earpiece-touch'?1.25:1.69,.26+Math.max(0,seconds-1.38));
      cast(actor,position,yaw+.17,walking?(phase==='host'?'walk':'patrol'):action,
        walking?distance(start,position)/.68:reduced?1.23:time,{gaze:eyes});
      direction.clear=[...position,1.68];
      player.visible=false;
      const lens=along(mark,facing(mark,origin),1.82);
      camera.position.copy(point(lens,1.53));camera.lookAt(point(mark,tier==='desktop'?1.13:1.02));
      light(along(position,yaw,1.12));
    }
    stats.actor=actor;stats.action=marks.get(actor)?.action??'';
    stats.actors=Array.from(marks,([id,{position,action,yaw}])=>({id,position,action,yaw}));
    staff?.direct(direction);
  }
  return {frame,restore,stats,live(){
    if(room){room.renderFeed();Object.assign(stats,room.stats);}
  }};
}
