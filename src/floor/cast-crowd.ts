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
/** Two five-bit octahedral coordinates fit exactly in one half-float texel channel. */
function packedNormal(face:Vector3) {
  const sum=Math.abs(face.x)+Math.abs(face.y)+Math.abs(face.z);
  let x=sum?face.x/sum:0,y=sum?face.y/sum:1;
  if(face.z<0){
    const originalX=x;
    x=(1-Math.abs(y))*(x<0?-1:1);y=(1-Math.abs(originalX))*(y<0?-1:1);
  }
  return DataUtils.toHalfFloat(Math.round((x+1)*15.5)+32*Math.round((y+1)*15.5));
}
/** Bake the authored LOD2 key poses once per crowd style. The GPU samples two
 * vertex rows per instance. Distant actors never allocate a mixer or skeleton. */
export function crowdBatch(root: Object3D, clip: (action:string)=> AnimationClip, capacity: number) {
  const skin=root.getObjectByProperty('isSkinnedMesh',true) as SkinnedMesh;
  const mesh=skin.geometry, width=mesh.getAttribute('position').count;
  const mixer=new AnimationMixer(root), pixel=new Vector3();
  const posed=new Float32Array(width*3), normals=new Float32Array(width*3);
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),indices=mesh.index;
  const pixels=new Uint16Array(width*frames*loops.length*4), durations:number[]=[];
  for (const [index,name] of loops.entries()) {
    const sequence=clip(name); durations.push(sequence.duration);
    const action=mixer.clipAction(sequence).play();
    for (let frame=0;frame<frames;frame++) {
      action.time=frame/frames*sequence.duration; mixer.update(0); root.updateMatrixWorld(true);
      for (let v=0;v<width;v++) {
        skin.getVertexPosition(v,pixel).applyMatrix4(skin.matrixWorld);
        pixel.toArray(posed,v*3);
        const offset=((index*frames+frame)*width+v)*4;
        pixels[offset]=DataUtils.toHalfFloat(pixel.x); pixels[offset+1]=DataUtils.toHalfFloat(pixel.y);
        pixels[offset+2]=DataUtils.toHalfFloat(pixel.z);
      }
      normals.fill(0);
      for(let i=0;i<(indices?.count??width);i+=3){
        const v0=indices?.getX(i)??i,v1=indices?.getX(i+1)??i+1,v2=indices?.getX(i+2)??i+2;
        a.fromArray(posed,3*v0);b.fromArray(posed,3*v1).sub(a);c.fromArray(posed,3*v2).sub(a);
        b.cross(c);
        for(const v of [v0,v1,v2]){
          normals[3*v]!+=b.x;normals[3*v+1]!+=b.y;normals[3*v+2]!+=b.z;
        }
      }
      for(let v=0;v<width;v++){
        pixels[((index*frames+frame)*width+v)*4+3]=packedNormal(a.fromArray(normals,3*v));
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
  material.vertexShader=`uniform highp sampler2D castPoses;
    attribute float castFrame;
    vec3 castNormal(float packedValue) {
      int word=int(packedValue);
      vec2 f=vec2(float(word%32),float(word/32))/15.5-1.;
      vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));
      n.xy+=mix(vec2(1.),vec2(-1.),step(vec2(0.),n.xy))*max(0.,-n.z);
      return normalize(n);
    }\n`+source.vertexShader
    .replace('#include <beginnormal_vertex>',`
      int row=int(castFrame); int next=row-row%${frames}+(row+1)%${frames};
      vec4 poseA=texelFetch(castPoses,ivec2(gl_VertexID,row),0);
      vec4 poseB=texelFetch(castPoses,ivec2(gl_VertexID,next),0);
      vec3 objectNormal=normalize(mix(castNormal(poseA.w),castNormal(poseB.w),fract(castFrame)));
      #ifdef USE_TANGENT
        vec3 objectTangent=tangent.xyz;
      #endif`)
    .replace('#include <begin_vertex>','vec3 transformed=mix(poseA.xyz,poseB.xyz,fract(castFrame));');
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
