import { InstancedMesh, Matrix4, MultiplyBlending, PlaneGeometry, ShaderMaterial, type Vector3 } from 'three';
import type { CastPose } from './staff-schedule.ts';
import type { Station } from './resort-seating.ts';

// One draw replaces the lone player decal. Keep it out of the pick scene
// and below the transparent fixtures. Multiplication preserves HDR tags.
export function contactShadows(stations:Station[],desktop:boolean) {
  const seats=desktop?stations.filter(s=>s.kind==='table'||s.kind==='cabinet'||s.kind==='terminal').flatMap(s=>s.seats):[];
  const mesh=new InstancedMesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),new ShaderMaterial({
    transparent:true,premultipliedAlpha:true,depthWrite:false,blending:MultiplyBlending,
    vertexShader:`
      varying vec2 local;
      void main(){
        local=2.*uv-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      void main(){
        float r=dot(local,local);
        float shade=.40*(1.-smoothstep(.0,1.,r))+.30*(1.-smoothstep(.0,.29,r));
        gl_FragColor=vec4(vec3(1.)-vec3(.98,1.,1.)*shade,1.);
        #include <colorspace_fragment>
      }`,
  }),seats.length+96);
  mesh.frustumCulled=false;
  mesh.renderOrder=-1;
  mesh.count=0;
  const pose=new Matrix4();
  function add(x:number,z:number,w:number,d:number,yaw:number){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    pose.set(w*c,0,d*s,x, 0,1,0,.029, -w*s,0,d*c,z, 0,0,0,1);
    mesh.setMatrixAt(mesh.count++,pose);
  }
  for(const seat of seats)add(...seat.position,1.23,1.02,seat.yaw);
  return {mesh,visible:true,update(player:Vector3,yaw:number,others:CastPose[]=[]){
    mesh.count=seats.length;
    if(this.visible)add(player.x,player.z,1.48,1.14,yaw);
    for(const p of others){
      const [x,z]=p.position;
      if(mesh.count>=mesh.instanceMatrix.count)break;
      if(p.height<-.08 || p.height>.12 || (x-player.x)**2+(z-player.z)**2>196)continue;
      add(x,z,1.38,1.04,p.yaw);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }};
}
