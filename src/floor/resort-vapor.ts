import { Camera, Color, InstancedMesh, Matrix4, Mesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { tiers } from '../render/lights.ts';
import type { SpringLayout } from './resort-springs.ts';

// One batch of translucent ribbons. Each vertex faces the lens while world-space
// anchors bind the steam to the water and the slimmer smoke to actual lit ends.
export function resortVapor(layout: SpringLayout, tier: keyof typeof tiers, floor: Object3D) {
  floor.traverse(obj => {
    if (obj instanceof Mesh && obj.material.name === 'steam') obj.visible = false;
  });
  const steam = (layout.springs ?? []).flatMap(({center:[x,y,z],radii:[rx,rz]}) =>
    Array.from({length:tier === 'desktop' ? 6 : tier === 'phone' ? 4 : 2},(_,i) => {
      const angle = (i+.5)*2.4;
      return new Vector3(x+Math.sin(angle)*rx*.58,y+.02,z+Math.cos(angle)*rz*.56);
    }));
  const ash = layout.ashtrays?.map(p => new Vector3(...p)) ?? [];
  const haze = new ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{seconds:{value:0}},
    vertexShader:`
      varying vec2 card;
      varying vec3 tint;
      varying float smoke, phase;
      uniform float seconds;
      void main() {
        vec4 origin = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        smoke = instanceColor.r;
        float height = instanceMatrix[1][1];
        phase = instanceColor.g*6.283;
        card = uv;
        float t = uv.y;
        float wav = sin(t*8. - seconds*.85 + phase) + .35*sin(t*15. - seconds*1.2 + phase);
        origin.x += height*(position.x * mix(.70,.22,smoke)*(0.4+t) + t*(.075*wav+.12));
        origin.y += height*t;
        tint = mix(vec3(.84,.93,.89),vec3(.80,.77,.74),smoke);
        gl_Position = projectionMatrix * origin;
      }`,
    fragmentShader:`
      varying vec2 card;
      varying vec3 tint;
      varying float smoke, phase;
      uniform float seconds;
      void main() {
        float center = 2.*card.x-1.;
        float roundness = 1.-smoothstep(.03,1.,abs(center));
        float ends = smoothstep(0.,.16,card.y)*(1.-smoothstep(.42,1.,card.y));
        float roll = .65+.35*sin(card.y*13.-seconds+phase+center*2.);
        gl_FragColor = vec4(tint,roundness*ends*roll*mix(.29,.49,smoke));
        #include <colorspace_fragment>
      }`,
  });
  const batch = new InstancedMesh(new PlaneGeometry(1,1,1,10),haze,steam.length+ash.length+8);
  batch.name = 'Steam and cigar smoke';
  batch.frustumCulled=false;
  batch.renderOrder=2;
  const matrix=new Matrix4(), color=new Color(), point=new Vector3();
  return {
    batch,
    update(camera: Camera, seconds: number, reduced: boolean, cigarTips: readonly Object3D[] = []) {
      let count=0;
      function add(origin: Vector3, height: number, smoke: boolean, seed: number) {
        if (origin.distanceToSquared(camera.position)>18**2 || count>=batch.instanceMatrix.count) return;
        matrix.makeScale(1,height,1).setPosition(origin);
        batch.setMatrixAt(count,matrix);
        batch.setColorAt(count,color.setRGB(Number(smoke),(seed*.618034)%1,0));
        count++;
      }
      steam.forEach((origin,i) => add(origin,.68+.18*(i%3),false,i));
      ash.forEach((origin,i) => add(origin,.70,true,i+1));
      cigarTips.forEach((tip,i) => add(tip.getWorldPosition(point),.48,true,i+3));
      batch.count=count;
      batch.visible=count>0;
      batch.instanceMatrix.needsUpdate=true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate=true;
      haze.uniforms.seconds!.value=reduced ? 0 : seconds;
    },
  };
}
