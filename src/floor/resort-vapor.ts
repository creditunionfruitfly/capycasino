import { Camera, Color, InstancedMesh, Matrix4, Object3D, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { tiers } from '../render/lights.ts';
import type { SpringLayout } from './resort-springs.ts';

// One batch of translucent ribbons. Each vertex faces the lens while world-space
// anchors bind the steam to the water and the slimmer smoke to actual lit ends.
export function resortVapor(layout: SpringLayout, tier: keyof typeof tiers) {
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
      varying float smoke, phase, ring;
      uniform float seconds;
      void main() {
        vec4 origin = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        smoke = instanceColor.r;
        ring = instanceColor.b;
        float height = instanceMatrix[1][1];
        phase = instanceColor.g*6.283;
        card = uv;
        float t = uv.y;
        float wav = sin(t*8. - seconds*.85 + phase) + .35*sin(t*15. - seconds*1.2 + phase);
        if (ring>0.) {
          origin.xy += height*vec2(position.x,position.y*.72);
        } else {
          origin.x += height*(position.x * mix(.70,.22,smoke)*(0.4+t) + t*(.075*wav+.12));
          origin.y += height*t;
        }
        tint = mix(vec3(.84,.93,.89),vec3(.80,.77,.74),smoke);
        gl_Position = projectionMatrix * origin;
      }`,
    fragmentShader:`
      varying vec2 card;
      varying vec3 tint;
      varying float smoke, phase, ring;
      uniform float seconds;
      void main() {
        float center = 2.*card.x-1.;
        float roundness = 1.-smoothstep(.03,1.,abs(center));
        float ends = smoothstep(0.,.16,card.y)*(1.-smoothstep(.42,1.,card.y));
        float roll = .65+.35*sin(card.y*13.-seconds+phase+center*2.);
        float alpha = roundness*ends*roll*mix(.29,.49,smoke);
        if (ring>0.) alpha=ring*.40*(1.-smoothstep(.04,.17,abs(length(2.*card-1.)-.68)));
        gl_FragColor = vec4(tint,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const batch = new InstancedMesh(new PlaneGeometry(1,1,1,10),haze,steam.length+ash.length+8);
  batch.name = 'Steam and cigar smoke';
  batch.frustumCulled=false;
  batch.renderOrder=2;
  const matrix=new Matrix4(), color=new Color(), point=new Vector3();
  // A saved room can render a CCTV pass before the first floor update.
  // Declare the shader's per-instance data up front, but draw no ribbons
  // until the lens and the actual sources have been positioned.
  batch.setColorAt(0,color);
  batch.count=0;
  batch.visible=false;
  const rings: {at: number; origin: Vector3; forward: Vector3}[]=[];
  const activeMouths=new Set<Object3D>(), drift=new Vector3();
  const stats={steam:0,ashtrays:0,cigars:0,rings:0};
  return {
    batch,stats,
    update(camera: Camera, seconds: number, reduced: boolean, cigarTips: readonly Object3D[] = [], mouths: readonly Object3D[] = []) {
      let count=0;
      function add(origin: Vector3, height: number, smoke: boolean, seed: number, ring=0) {
        if (origin.distanceToSquared(camera.position)>18**2 || count>=batch.instanceMatrix.count) return;
        matrix.makeScale(1,height,1).setPosition(origin);
        batch.setMatrixAt(count,matrix);
        batch.setColorAt(count,color.setRGB(Number(smoke),(seed*.618034)%1,ring));
        count++;
      }
      steam.forEach((origin,i) => add(origin,.68+.18*(i%3),false,i));
      stats.steam=count;
      ash.forEach((origin,i) => add(origin,.70,true,i+1));
      stats.ashtrays=count-stats.steam;
      cigarTips.forEach((tip,i) => add(tip.getWorldPosition(point),.48,true,i+3));
      stats.cigars=count-stats.steam-stats.ashtrays;
      if (!reduced) {
        // Latch the contact edge. A ring detaches and drifts from the mouth pose at exhale.
        for (const mouth of mouths) if (!activeMouths.has(mouth)) {
          rings.push({at:seconds,origin:mouth.getWorldPosition(new Vector3()),forward:mouth.getWorldDirection(new Vector3())});
        }
        for (let i=rings.length-1;i>=0;i--) {
          const ring=rings[i]!, age=(seconds-ring.at)/1.35;
          if (age>=1) { rings.splice(i,1); continue; }
          drift.copy(ring.origin).addScaledVector(ring.forward,.04+age*.32);
          drift.y+=age*.15;
          add(drift,.08+age*.20,true,i,1-age);
        }
      } else rings.length=0;
      activeMouths.clear();
      for (const mouth of mouths) activeMouths.add(mouth);
      stats.rings=count-stats.steam-stats.ashtrays-stats.cigars;
      batch.count=count;
      batch.visible=count>0;
      batch.instanceMatrix.needsUpdate=true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate=true;
      haze.uniforms.seconds!.value=reduced ? 0 : seconds;
    },
  };
}
