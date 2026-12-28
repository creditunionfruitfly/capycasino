import { AnimationMixer, Frustum, Group, Matrix4, Mesh, Object3D, PerspectiveCamera, Scene, Sphere, Vector3,
  AnimationClip, type AnimationAction } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import roster from '../../data/resort-staff.json' with { type:'json' };
import { assetUrl } from '../core/assets.ts';
import { createResortMaterials } from '../render/shaders/resort-material.ts';
import type {CastPose} from './staff-schedule.ts';
import { staffSchedule } from './staff-schedule.ts';
import { castRehearsal } from './cast-rehearsal.ts';
import { crowdBatch } from './cast-crowd.ts';
import { poseRig } from './cast-pose.ts';
import { cueProps, type CueMark, type GripEvent } from './cast-props.ts';
import { acceptsCue, sampleCue, type CastCue } from './cast-cues.ts';
import type { Layout } from './navigation.ts';
import type { Station } from './resort-seating.ts';

interface Manifest {
  motion:string; bird:string;
  appearances:Record<string,{role:string;lods:string[];scale:number}>;
  clips:Record<string,{name:string; duration:number; authoredSpeed?:number; events?:CueMark[]}>;
}
// A shot may direct an existing resident. The schedule still advances and
// remains the sole source of identity, wardrobe, shifts and station posts.
export interface CastMark extends Pick<CastPose,'position'|'action'|'time'|'yaw'> {
  height?:number; gaze?:Vector3; grip?:{point:Vector3;hand:'l'|'r'}; layer?:number; weight?:number;
}
export interface CastDirection {
  marks:Map<string,CastMark>;
  feed?:PerspectiveCamera;
  exclusive?:boolean;
  clear?:[number,number,number];
}
export async function mountStaff(scene:Scene,tier:'desktop'|'phone'|'low',layout:Layout&{stations:Station[];ticketDesks?:Record<string,{pad:number[];slot:number[]}>},
  materials:Awaited<ReturnType<typeof createResortMaterials>>,rehearse:boolean) {
  const loader=new GLTFLoader(), url=(file:string)=>assetUrl('art/cast/'+file);
  const manifest:Manifest=await fetch(url('manifest.json')).then(r=>{if(!r.ok) throw Error('Missing cast manifest');return r.json();});
  const [motion,bird]=await Promise.all([loader.loadAsync(url(manifest.motion)),loader.loadAsync(url(manifest.bird))]);
  materials.apply(bird.scene,true);
  const templates=new Map<string,GLTF>([[manifest.bird,bird]]), loading=new Set<string>(), retryAfter=new Map<string,number>();
  const byName=new Map([...motion.animations,...bird.animations].map(c=>[c.name,c]));
  const roleOf=(appearance:string)=>appearance==='bird'?'bird':manifest.appearances[appearance]!.role;
  function motionFor(role:string,action:string) {
    if(role==='bird') return byName.get('bird.garden.action.'+action)!;
    const def=manifest.clips[role+'/'+action]??manifest.clips['shared/'+action];
    return byName.get(def!.name)!;
  }
  const seated=new AnimationClip('cast.seated.lower',-1,motionFor('shared','seated-idle').tracks.filter(t=>/^(hips|thigh_|shin_|foot_)/.test(t.name)));
  // Hold the authored upper-body gesture over the guard's matching gait.
  const stride=motionFor('guard','in-step-walk'),reach=motionFor('guard','shoulder-escort');
  const escort=new AnimationClip('cast.escort',stride.duration,[
    ...stride.tracks.filter(t=>/^(hips|thigh_|shin_|foot_)/.test(t.name)),
    ...reach.tracks.map(track=>{
      // Keep the middle key pose. IK follows the near shoulder through each step.
      const held=track.times.find(t=>t>=reach.duration*.47)??0;
      return track.clone().trim(held,held).shift(-held);
    }),
  ]);
  const library=new Map<string,Promise<GLTF>>();
  function load(file:string) {
    let promise=library.get(file);
    if (!promise) {
      promise=loader.loadAsync(url(file)).then(model=>{materials.apply(model.scene,true);templates.set(file,model);return model;});
      library.set(file,promise);
      void promise.catch(()=>{library.delete(file);});
    }
    return promise;
  }
  const container=new Group(); container.name='Resort cast'; scene.add(container);
  const batches=new Map<string,ReturnType<typeof crowdBatch>>();
  // The long shot uses six silhouettes. Crossing the near radius replaces the
  // corresponding instance with the individual outfit and all facial shapes.
  const silhouettes={dealer:'clover',guard:'brick',crowd:'regulars',server:'spritz',whale:'admiral-reed',boss:'mrs-tusk'};
  for (const file of Object.values(silhouettes)) {
    const model=await load(manifest.appearances[file]!.lods[2]!);
    const template=clone(model.scene);
    const batch=crowdBatch(template,action=>motionFor(['walk','idle','seated-idle'].includes(action)?'shared':'crowd',action),100);
    batches.set(file,batch); container.add(batch.group);
  }
  for(const station of layout.stations){
    const post=roster.stations.find(s=>s.id===station.id && s.duty==='table');
    if(post)station.dealer=[post.position[0]!,post.position[1]!];
  }
  const rehearsal=rehearse?castRehearsal(roster,layout.stations,roleOf):undefined;
  const rings:Object3D[]=[],tips:Object3D[]=[], frustum=new Frustum(), matrix=new Matrix4(), sphere=new Sphere(new Vector3(),1.25);
  const nearLimit={desktop:15,phone:9,low:5}[tier], farLimit={desktop:150,phone:80,low:40}[tier];
  const lightAt=rehearse?new Vector3():undefined;
  const point=new Vector3(), target=new Vector3(), props=cueProps(container);
  const stats={near:0,far:0,postCount:0,visibleActor:'',action:'',clip:'',events:0,workMs:0,characterDraws:0,characterTriangles:0};
  function count(mesh:Mesh) {
    mesh.onAfterRender=(_r,_s,_c,geometry,_m,group)=>{
      stats.characterDraws++;
      const instances='isInstancedMesh' in mesh?(mesh as import('three').InstancedMesh).count:1;
      stats.characterTriangles+=instances*(group?.count??geometry.index?.count??geometry.getAttribute('position').count)/3;
    };
  }
  container.traverse(obj=>{if(obj instanceof Mesh)count(obj);});
  function rig(file:string) {
    const root=clone(templates.get(file)!.scene), mixer=new AnimationMixer(root);
    root.traverse(obj=>{if(obj instanceof Mesh) count(obj);});container.add(root);
    return {file,root,mixer,seat:file===manifest.bird?undefined:mixer.clipAction(seated),pose:poseRig(root),mouth:root.getObjectByName('smoke_mouth'),action:undefined as AnimationAction|undefined,tip:root.getObjectByName('cigar_tip'),
      gripL:root.getObjectByName('grip_l'),gripR:root.getObjectByName('grip_r')};
  }
  const near=new Map<string,ReturnType<typeof rig>>();
  function release(id:string) {
    const r=near.get(id)!;
    r.mixer.stopAllAction();r.mixer.uncacheRoot(r.root);
    r.root.traverse(obj=>{if('isSkinnedMesh' in obj)(obj as import('three').SkinnedMesh).skeleton.dispose();});
    container.remove(r.root);near.delete(id);
  }
  let schedule:ReturnType<typeof staffSchedule>, seed:string|undefined;
  const cues=new Map<string,CastCue>();
  const listeners=new Set<(event:GripEvent)=>void>(), seen=new Map<string,{action:string;time:number;playback?:number|CastCue}>();
  function present(cue:CastCue) {
    const post=roster.stations.find(s=>s.id===cue.station);
    if(!post || !acceptsCue(cue,post)) return false;
    cues.set(cue.station,cue);return true;
  }
  let activeGameStation:string|undefined,direction:CastDirection|undefined;
  const state={poses:[] as CastPose[],setGameStation(id?:string){activeGameStation=id==='craps-rail'?'craps-stick':id;},present,stats,lightAt,cigarTips:tips,smokeRings:rings,
    direct(next?:CastDirection){direction=next;},
    get direction(){return direction;},
    playerClip(action:string){return motionFor('player',action);},
    onContact(listener:(e:GripEvent)=>void){listeners.add(listener);return ()=>listeners.delete(listener);},
    update(runSeed:string,ticks:number,camera:PerspectiveCamera,reduced:boolean,diagnostics:boolean,guests:CastPose[] = []) {
      const frameStart=diagnostics?performance.now():0;
      if(seed!==runSeed){seed=runSeed;schedule=staffSchedule(roster,seed,layout);cues.clear();seen.clear();retryAfter.clear();}
      const tick=rehearsal?.tick(ticks)??ticks, poses=schedule(tick);
      if(!rehearsal)poses.push(...guests);
      const shot=rehearsal?undefined:direction;
      state.poses=poses;
      for(const p of poses) {
        const mark=shot?.marks.get(p.actor);
        if(mark){
          p.position=mark.position;p.yaw=mark.yaw;p.height=mark.height??0;
          p.action=mark.action;p.time=mark.time;
        }
        const cue=p.station && cues.get(p.station);
        if(!cue || cue.tick>tick || (cue.actor && cue.actor!==p.actor)) continue;
        const post=roster.stations.find(s=>s.id===cue.station)!;
        if(!sampleCue(cue,post,p,tick,motionFor(roleOf(p.appearance),cue.action).duration))cues.delete(cue.station);
      }
      const selected=rehearsal?.frame(poses,tick,schedule,camera,(p,a)=>{
        const role=roleOf(p.appearance),duration=motionFor(role,a).duration;
        const mark=manifest.clips[role+'/'+a]?.events?.find(m=>m.type==='contact');
        return {duration,contact:mark?.time??duration*.5,hand:mark?.hand??'r'};
      });
      if(selected && lightAt){const focus=poses.find(p=>p.actor===selected)!;lightAt.set(focus.position[0],1.1,focus.position[1]);}
      const lens=shot?.feed??camera;
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
      const visible=poses.filter(p=>{
        if(shot?.marks.has(p.actor))return true;
        if(shot?.exclusive&&!shot.feed)return false;
        if(shot?.clear && (p.position[0]-shot.clear[0])**2+(p.position[1]-shot.clear[1])**2<shot.clear[2]**2)return false;
        sphere.center.set(p.position[0],p.height+.85,p.position[1]);
        return frustum.intersectsSphere(sphere);
      }).map(p=>({p,d:shot?.marks.has(p.actor)?0:(p.position[0]-lens.position.x)**2+(p.position[1]-lens.position.z)**2}))
        .sort((a,b)=>a.d-b.d);
      tips.length=rings.length=0;stats.near=stats.far=stats.characterDraws=stats.characterTriangles=0;
      stats.postCount=roster.stations.length;
      const keep=new Set<string>();props.hide();
      for(const b of batches.values()) b.group.count=0;
      let requested=0;
      for(const {p,d} of visible) {
        const role=roleOf(p.appearance), def=manifest.appearances[p.appearance], scale=def?.scale??1;
        // A 224-pixel surveillance feed uses the live crowd batches, not a
        // fresh set of individual rig mixers each time the camera switches.
        const monitor=shot?.feed&&!shot.marks.has(p.actor);
        if(!monitor && (d<=12**2 || p.actor===selected) && requested<nearLimit) {
          requested++;
          const lod=tier==='desktop' && d<6**2 ? 0 : 1;
          const file=role==='bird'?manifest.bird:def!.lods[lod]!;
          if(!templates.has(file) && !loading.has(file) && tick>=(retryAfter.get(file)??0)) {
            loading.add(file);void load(file).catch(()=>retryAfter.set(file,tick+300)).finally(()=>loading.delete(file));
          }
          if(templates.has(file)) {
            if(near.has(p.actor) && near.get(p.actor)!.file!==file) release(p.actor);
            if(!near.has(p.actor)) near.set(p.actor,rig(file));
            const direction=shot?.marks.get(p.actor);
            const r=near.get(p.actor)!, clip=role==='guard'&&direction?.grip?escort:motionFor(role,p.action);
            const layer=direction?.layer??0;
            if(r.root.layers.mask!==(1<<layer))r.root.traverse(o=>o.layers.set(layer));
            keep.add(p.actor); stats.near++;
            r.root.position.set(p.position[0],p.height,p.position[1]);r.root.rotation.y=p.yaw;r.root.scale.setScalar(scale);
            // Undo the last look or hand contact before binding the next clip.
            r.pose.reset();
            if(r.action?.getClip()!==clip){r.action?.stop();r.action=r.mixer.clipAction(clip).play();}
            const seatedAtWork=role==='whale' || (role==='big-cheese' && p.action!=='swagger') ||
              (role==='timeout-guard' && p.action!=='door-point') || (p.actor==='rehearsal-guest' || p.actor.startsWith('gambler-')) && p.appearance==='regulars';
            if(seatedAtWork && !/walk|strut|trot|stand|swagger|booth-sit|sit-on-stool/.test(p.action)){r.seat?.play();if(r.seat)r.seat.time=p.time%seated.duration;}
            else r.seat?.stop();
            const time=p.time%clip.duration, explicit=p.actor===selected || (!!p.station && cues.has(p.station));
            const meta=manifest.clips[role+'/'+p.action], marks=meta?.events??[];
            const clock=reduced && !explicit && !direction && !meta?.authoredSpeed && marks.length===0 ? time*.4 : time;
            r.action.weight=direction?.weight??1;r.action.time=clock;r.mixer.update(0);
            const fixed=layout.stations.find(s=>s.id===(p.fixture??p.station));
            const chosen=p.station?cues.get(p.station)?.target:undefined;
            const stick=p.station?.startsWith('craps-'),side=marks[0]?.hand==='l'?.24:-.24;
            const reach=p.fixture ? .55 : .41;
            target.set(p.position[0]+reach*Math.sin(p.yaw)+side*Math.cos(p.yaw),stick?1.32:p.fixture?1.15:1.16,
              p.position[1]+reach*Math.cos(p.yaw)-side*Math.sin(p.yaw));
            if(p.station==='big-six' && p.action==='wheel-spin')target.set(-3.66,1.46,17.10);
            const desk=p.station?layout.ticketDesks?.[p.station]:undefined;
            if(desk && p.action==='ticket-write'){target.fromArray(desk.pad);target.y+=.07;}
            if(desk && p.action==='ticket-pass')target.fromArray(desk.slot);
            if(chosen)target.fromArray(chosen);
            const contact=(explicit||p.action==='prepare') && ((p.station && role==='dealer') || p.fixture) ? {marks,point:target}:undefined;
            r.pose.update(p,tick,clock,reduced,contact,direction);
            if(r.tip) tips.push(r.tip);
            const puff=marks.find(m=>m.type==='contact');
            if(r.mouth && p.action==='smoke-ring' && puff && time>=puff.time && time<puff.time+.35) rings.push(r.mouth);
            if(explicit) {
              const playback=p.actor===selected?rehearsal?.playback:p.station?cues.get(p.station):undefined;
              const grip=marks[0]?.hand==='l'?r.gripL:r.gripR;
              if(grip && marks.length) {
                const previous=seen.get(p.actor);
                for(const mark of marks) if(mark.time<=time && (previous?.action!==p.action || previous.playback!==playback || previous.time>time || previous.time<mark.time)) {
                  const event={actor:p.actor,station:p.station,action:p.action,mark,position:grip.getWorldPosition(point).toArray()};
                  stats.events++;for(const listener of listeners) listener(event);
                  if(diagnostics && p.actor===selected)rehearsal?.record(mark);
                }
                if(!chosen && desk && p.action.startsWith('ticket-'))target.fromArray(p.action==='ticket-pass'?desk.slot:desk.pad);
                else if(!chosen){target.addScaledVector(point.set(Math.sin(p.yaw),0,Math.cos(p.yaw)),.48);target.y=1.057;}
                if(p.station!==activeGameStation || !activeGameStation)props.show(p.action,time,marks,grip,()=>{
                  r.action!.time=marks.find(m=>m.type==='release')!.time;r.mixer.update(0);grip.getWorldPosition(point);
                  r.action!.time=time;r.mixer.update(0);return point;
                },target,p.yaw);
              }
              const hit=marks.find(m=>m.type==='contact');
              if(hit && (!activeGameStation || p.station!==activeGameStation))props.spin(p.action,time,marks.find(m=>m.type==='release' && p.action==='ball-launch')?.time??hit.time,fixed?.target);
              seen.set(p.actor,{action:p.action,time,playback});
              if(p.actor===selected){stats.visibleActor=p.actor;stats.action=p.action;stats.clip=clip.name;}
            }
            continue;
          }
        }
        // Never substitute a pit boss silhouette in an enforcer close-up.
        if(role==='bird'||stats.far>=farLimit||role==='enforcer'&&shot?.marks.has(p.actor)) continue;
        const style=role==='dealer'?silhouettes.dealer:role==='guard'?silhouettes.guard:role==='server'?silhouettes.server:
          role==='crowd'?silhouettes.crowd:['whale','big-cheese'].includes(role)?silhouettes.whale:silhouettes.boss;
        batches.get(style)!.add(p,scale);stats.far++;
      }
      for(const id of near.keys()) if(!keep.has(id)) release(id);
      for(const batch of batches.values()){batch.group.visible=batch.group.count>0;batch.flush();}
      if(diagnostics) stats.workMs=performance.now()-frameStart;
      if(diagnostics) document.body.dataset.castStats=JSON.stringify({...stats,replayMarks:rehearsal?.marks,tick,posts:poses.filter(p=>p.station).map(p=>[p.station,p.actor]),
        selected:poses.find(p=>p.actor===selected)});
    },
  };
  return state;
}
