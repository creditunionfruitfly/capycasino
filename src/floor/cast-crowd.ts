import { AnimationMixer, DataTexture, DataUtils, HalfFloatType, InstancedBufferAttribute, InstancedMesh,
  ShaderMaterial, Object3D, RGBAFormat, SkinnedMesh, Vector3, type AnimationClip } from 'three';
import type { CastPose } from './staff-schedule.ts';

const loops = ['walk','idle','cheer','groan','lever-pull','seated-idle','yuzu-soak','chat'];
const frames=8;
const loopIndex = (action:string) => {
  if (/walk|glide|patrol|swagger|amble|strut/.test(action)) return 0;
  if (/soak|float/.test(action)) return 6;
  if (/booth|read-paper|count-bills/.test(action)) return 5;
  return Math.max(1,loops.indexOf(action));
};
/** Bake the authored LOD2 key poses once per crowd style. The GPU samples two
 * vertex rows per instance. Distant actors never allocate a mixer or skeleton. */
export function crowdBatch(root: Object3D, clip: (action:string)=> AnimationClip, capacity: number) {
  const skin=root.getObjectByProperty('isSkinnedMesh',true) as SkinnedMesh;
  const mesh=skin.geometry, width=mesh.getAttribute('position').count;
  const mixer=new AnimationMixer(root), pixel=new Vector3();
  const pixels=new Uint16Array(width*frames*loops.length*4), durations:number[]=[];
  for (const [index,name] of loops.entries()) {
    const sequence=clip(name); durations.push(sequence.duration);
    const action=mixer.clipAction(sequence).play();
    for (let frame=0;frame<frames;frame++) {
      action.time=frame/frames*sequence.duration; mixer.update(0); root.updateMatrixWorld(true);
      for (let v=0;v<width;v++) {
        skin.getVertexPosition(v,pixel).applyMatrix4(skin.matrixWorld);
        const offset=((index*frames+frame)*width+v)*4;
        pixels[offset]=DataUtils.toHalfFloat(pixel.x); pixels[offset+1]=DataUtils.toHalfFloat(pixel.y);
        pixels[offset+2]=DataUtils.toHalfFloat(pixel.z);
      }
    }
    action.stop();
  }
  mixer.uncacheRoot(root);
  const vat=new DataTexture(pixels,width,frames*loops.length,RGBAFormat,HalfFloatType); vat.needsUpdate=true;
  const geometry=mesh.clone(); geometry.morphAttributes={};
  const row=new InstancedBufferAttribute(new Float32Array(capacity),1);
  geometry.setAttribute('castFrame',row);
  const source=skin.material as ShaderMaterial, material=source.clone();
  material.uniforms={...source.uniforms,castPoses:{value:vat}};
  material.vertexShader='uniform highp sampler2D castPoses;\nattribute float castFrame;\n'+source.vertexShader.replace('#include <begin_vertex>',
    `int row=int(castFrame); int next=row-row%${frames}+(row+1)%${frames};
     vec3 transformed=mix(texelFetch(castPoses,ivec2(gl_VertexID,row),0).xyz,
       texelFetch(castPoses,ivec2(gl_VertexID,next),0).xyz,fract(castFrame));`);
  const group=new InstancedMesh(geometry,material,capacity), transform=new Object3D();
  group.count=0; group.frustumCulled=false;
  return {group, add(pose:CastPose,scale:number) {
    const i=group.count++, id=loopIndex(pose.action);
    const sample=Math.floor(pose.time*15)/15;
    row.setX(i,id*frames+(sample%durations[id]!)/durations[id]!*frames);
    transform.position.set(pose.position[0],pose.height,pose.position[1]); transform.rotation.y=pose.yaw;
    transform.scale.setScalar(scale); transform.updateMatrix(); group.setMatrixAt(i,transform.matrix);
  }, flush() {row.needsUpdate=true; group.instanceMatrix.needsUpdate=true;}};
}
