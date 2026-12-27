import { Object3D, Quaternion, Vector3, type SkinnedMesh } from 'three';
import type { CastPose } from './staff-schedule.ts';
import type { CueMark } from './cast-props.ts';

const a=new Vector3(),b=new Vector3(),end=new Vector3(),axis=new Vector3(),bend=new Vector3(),goal=new Vector3();
const u=new Vector3(),v=new Vector3(),rotation=new Quaternion(),parentWorld=new Quaternion(), inverse=new Quaternion();
function aim(joint:Object3D,child:Object3D,desired:Vector3) {
  joint.getWorldPosition(a);child.getWorldPosition(b);
  u.subVectors(b,a).normalize();v.subVectors(desired,a).normalize();
  rotation.setFromUnitVectors(u,v);joint.parent!.getWorldQuaternion(parentWorld);
  rotation.premultiply(inverse.copy(parentWorld).invert()).multiply(parentWorld);
  joint.quaternion.premultiply(rotation);joint.updateWorldMatrix(false,true);
}
// Analytic two-link reach. Project the authored elbow/knee onto the bend
// plane so the IK correction preserves which side the joint folds toward.
function solve(joint:Object3D,middle:Object3D,tip:Object3D,target:Vector3,weight:number) {
  joint.getWorldPosition(a);middle.getWorldPosition(b);tip.getWorldPosition(end);
  goal.copy(end).lerp(target,weight);axis.subVectors(goal,a);
  const upper=a.distanceTo(b),lower=b.distanceTo(end);
  const length=Math.max(.0001,Math.min(upper+lower-.0001,Math.max(Math.abs(upper-lower)+.0001,axis.length())));
  axis.normalize();bend.subVectors(b,a);bend.addScaledVector(axis,-bend.dot(axis));
  if(bend.lengthSq()<.00001) bend.set(0,0,1).addScaledVector(axis,-axis.z);
  bend.normalize();
  const along=(upper*upper-lower*lower+length*length)/(2*length);
  const elbow=v.copy(a).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
  end.copy(elbow);aim(joint,middle,end);aim(middle,tip,goal);
}
export function poseRig(root:Object3D) {
  const nodes=new Map<string,Object3D>();root.traverse(o=>nodes.set(o.name,o));
  const skin=root.getObjectByProperty('isSkinnedMesh',true) as SkinnedMesh;
  const ears=['ear_l_01','ear_r_01','cheek_l','cheek_r'].flatMap(n=>nodes.get(n)??[]);
  const base=ears.map(b=>b.quaternion.clone()), up=new Vector3(0,0,1), dest=new Vector3();
  const adjustments=new Map<Object3D,Quaternion>();
  let angle=0,velocity=0,gazeYaw=0,gazePitch=0,lastTick=-1;
  return {
    reset(){for(const [bone,q] of adjustments) bone.quaternion.copy(q);adjustments.clear();},
    update(p:CastPose,tick:number,seconds:number,reduced:boolean,contact?:{marks:CueMark[];point:Vector3},
      direction?:{gaze?:Vector3;grip?:{point:Vector3;hand:'l'|'r'}}) {
      const remember=(...bones:Object3D[])=>{for(const bone of bones) if(!adjustments.has(bone)) adjustments.set(bone,bone.quaternion.clone());};
      const gait=/walk|glide|swagger|patrol|amble|strut/.test(p.action), dt=Math.min(.1,Math.max(0,tick-lastTick)/30);
      // Critically damp ear response to the gait and an occasional quiet ear flick.
      const force=reduced?0:(gait?.055*Math.sin(seconds*8):.09*Math.max(0,Math.cos(seconds*.9))**18);
      if(lastTick<0 || tick-lastTick>4){angle=force;velocity=0;}
      else {
        const error=angle-force,decay=Math.exp(-13*dt),slope=velocity+13*error;
        angle=force+(error+slope*dt)*decay;velocity=(velocity-13*slope*dt)*decay;
      }
      lastTick=tick;
      ears.forEach((bone,i)=>{remember(bone);bone.quaternion.copy(base[i]!).multiply(rotation.setFromAxisAngle(up,angle*(i%2?1:-1)*(i<2?1:.26)));});
      const morphs=skin?.morphTargetInfluences, names=skin?.morphTargetDictionary;
      if(morphs && names) {
        if(names.blink!==undefined) morphs[names.blink]=Math.max(0,1-Math.abs((seconds%4.8)-.13)/.13);
        if(names.eyes_half_closed!==undefined) morphs[names.eyes_half_closed]=p.action==='yuzu-soak'?.65:0;
      }
      if(gait) for(const side of ['l','r']){
        const hip=nodes.get('thigh_'+side), knee=nodes.get('shin_'+side), foot=nodes.get('foot_'+side);
        if(!hip||!knee||!foot) continue;
        foot.getWorldPosition(dest);const sole=p.height+.025;
        if(dest.y<sole+.025){remember(hip,knee);dest.y=sole;solve(hip,knee,foot,dest,1);}
      }
      const head=nodes.get('head'),focus=direction?.gaze??contact?.point;
      if(head && focus && (!reduced || direction?.gaze)) {
        head.getWorldPosition(a);
        const dx=focus.x-a.x,dz=focus.z-a.z;
        const facing=Math.atan2(dx,dz)-p.yaw,blend=reduced?1:1-Math.exp(-10*dt);
        gazeYaw+=(Math.max(-.34,Math.min(.34,Math.atan2(Math.sin(facing),Math.cos(facing))))-gazeYaw)*blend;
        gazePitch+=(Math.min(.22,Math.max(-.1,(a.y-focus.y)*.55))-gazePitch)*blend;
        remember(head);head.rotateY(gazeYaw);head.rotateX(gazePitch);
      } else {gazePitch=gazeYaw=0;}
      if(direction?.grip) {
        const {hand,point}=direction.grip;
        const shoulder=nodes.get('upper_arm_'+hand),elbow=nodes.get('forearm_'+hand),grip=nodes.get('grip_'+hand);
        if(shoulder&&elbow&&grip){remember(shoulder,elbow);solve(shoulder,elbow,grip,point,1);}
      }
      if(contact) {
        const hit=contact.marks.find(m=>m.type==='contact');if(!hit)return;
        const weight=Math.max(0,1-Math.abs(seconds-hit.time)/.36);
        if(!weight)return;
        for(const side of hit.hand==='both'?['l','r']:[hit.hand]){
          const shoulder=nodes.get('upper_arm_'+side), elbow=nodes.get('forearm_'+side), grip=nodes.get('grip_'+side);
          if(!shoulder||!elbow||!grip)continue;
          remember(shoulder,elbow);dest.copy(contact.point);if(hit.hand==='both') dest.x+=side==='l'?.11:-.11;
          solve(shoulder,elbow,grip,dest,weight);
        }
      }
    },
  };
}
