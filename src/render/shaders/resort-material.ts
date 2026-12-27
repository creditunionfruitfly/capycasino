import {
  Camera, CubeTexture, DoubleSide, ImageLoader, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, SkinnedMesh,
  Object3D, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4,
} from 'three';
import { assetUrl } from '../../core/assets.ts';
import { GouraudMaterial } from '../gouraud-material.ts';
import { LightRanker, tiers } from '../lights.ts';
import tiles from './resort-tiles.json' with { type: 'json' };

type Tier = keyof typeof tiers;
const directory = 'art/resort/';
// Static architecture carries the authored light pools and contact occlusion in
// COLOR_0. Only movers enter the ranked-light loop in GouraudMaterial.
const bakedVertex = `
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
varying vec3 illumination, surfaceNormal, surfaceView;
varying vec2 paletteUv;
varying vec3 floorPoint;
void main() {
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #ifdef USE_INSTANCING
  floorPoint = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
  #else
  floorPoint = (modelMatrix * vec4(transformed,1.)).xyz;
  #endif
  paletteUv = uv;
  surfaceNormal = normalize(transformedNormal);
  surfaceView = -mvPosition.xyz;
  illumination = vec3(0.);
  #include <fog_vertex>
}`;
const fragment = `
#include <common>
#include <color_pars_fragment>
#include <fog_pars_fragment>
#ifdef STATIC_FLOOR
varying vec3 floorPoint;
uniform vec3 hoverMin, hoverMax;
uniform vec4 hoverSeat;
#ifdef DESKTOP
uniform bool ultra;
#endif
#endif
uniform vec3 albedo, ambient, emissive;
uniform sampler2D atlas;
uniform samplerCube probe;
uniform vec2 tile;
uniform float relief, opacity, seconds;
uniform int family;
varying vec3 illumination, surfaceNormal, surfaceView;
varying vec2 paletteUv;
void main() {
  const vec2 grid = vec2(4., 5.);
  const float gutter = 1./32.;
  vec2 uv = paletteUv;
  if (family == WATER) uv += .018 * vec2(sin(seconds*.6), cos(seconds*.5));
  vec2 xy = (tile + gutter + fract(uv)*(1.-2.*gutter))/grid;
  // Explicit gradients survive tile wrapping. Bound the footprint at the
  // extruded gutter so the next atlas cell cannot bleed through distant mips.
  vec2 dx = clamp(dFdx(uv), -.03, .03)/grid, dy = clamp(dFdy(uv), -.03, .03)/grid;
  vec4 surface = textureGrad(atlas, xy, dx, dy);
  vec4 diffuseColor = vec4(albedo*surface.rgb, opacity);
  #include <color_fragment>
  vec3 N = normalize(surfaceNormal)*(gl_FrontFacing ? 1. : -1.);
  vec3 V = normalize(surfaceView);
  vec3 a = dFdx(-surfaceView), b = dFdy(-surfaceView);
  vec3 tangent = cross(b,N), bitangent = cross(N,a);
  float det = dot(a,tangent);
  vec3 gradient = sign(det)*(dFdx(surface.a)*tangent + dFdy(surface.a)*bitangent);
  vec3 bumps = normalize(max(abs(det),1.e-8)*N - relief*gradient);
  float rim = pow(1.-clamp(dot(bumps,V),0.,1.), 2.5);
  vec3 normalWorld = inverseTransformDirection(bumps,viewMatrix);
  vec3 envDir = inverseTransformDirection(reflect(-V,bumps),viewMatrix);
  // Relief modulates the baked skylight and material finish. Point lights
  // remain entirely vertex-lit, including skinned and instanced meshes.
  float sky = clamp(normalWorld.y-inverseTransformDirection(N,viewMatrix).y,-.35,.35);
  vec3 rgb = diffuseColor.rgb*(ambient*(1.+.4*sky)+illumination) + emissive;
  if (family == FELT) rgb += diffuseColor.rgb*(.26*rim+.035*surface.a);
  if (family == BRASS || family == GOLD || family == CHROME)
    rgb += textureCube(probe,envDir).rgb*mix(diffuseColor.rgb,vec3(1.),.22)*(.32+.8*rim);
  if (family == GLASS || family == CRYSTAL || family == WATER) {
    rgb += textureCube(probe,envDir).rgb*(.16+.68*rim);
    #ifdef DESKTOP
    if (family == CRYSTAL) rgb += vec3(.65,.53,.35)*smoothstep(.94,1.,surface.a)*rim;
    #endif
    diffuseColor.a *= family == WATER ? .88 : .38+.42*rim;
  }
  #ifdef DESKTOP
  if (family == BRASS || family == GOLD || family == CHROME) {
    float h=envDir.y+.09*sin(7.*envDir.x+4.*envDir.z);
    float strip=1.-smoothstep(.015,.105,abs(h-.27));
    float skyBand=smoothstep(.0,.62,h);
    rgb=rgb*(.68+.36*skyBand)+mix(diffuseColor.rgb,vec3(1.,.87,.54),.28)*(.09+.85*strip)*(.65+.60*rim);
  }
  if (family == MARBLE) rgb += textureCube(probe,envDir).rgb*(.035+.10*rim);
  #endif
  if (family == NEON) rgb = diffuseColor.rgb*(1.2+.04*sin(seconds*3.)) + vec3(.7,.58,.42)*pow(max(dot(bumps,V),0.),4.);
  if (family == SCREEN) rgb += .26*diffuseColor.rgb;
  if (family == STEAM) {
    vec2 edge = abs(2.*paletteUv-1.);
    float fade = 1.-smoothstep(.2,1.,length(edge));
    diffuseColor.a *= .33*surface.a*fade;
  }
  #ifdef STATIC_FLOOR
  if (hoverMin.y < hoverMax.y) {
    vec2 d = floorPoint.xz - hoverSeat.xy;
    vec2 local = vec2(dot(d, vec2(hoverSeat.w,-hoverSeat.z)),dot(d,hoverSeat.zw));
    bool body = all(greaterThanEqual(floorPoint,hoverMin)) && all(lessThanEqual(floorPoint,hoverMax));
    bool chair = abs(local.x) < .33 && abs(local.y) < .39 && floorPoint.y > .47 && floorPoint.y < 1.115;
    float radius = floorPoint.y < .09 ? .31 : .098;
    bool pedestal = floorPoint.y > .03 && floorPoint.y < .475 && dot(local,local) < radius*radius;
    if (body || chair || pedestal) rgb += vec3(.072,.048,.019);
  }
  #endif
  #if defined(STATIC_FLOOR) && defined(DESKTOP)
  if (ultra) {
    // Only opaque marble uses alpha as a material tag in the HDR buffer.
    if (family == MARBLE) diffuseColor.a = .25;
    if (family == NEON) rgb *= vec3(2.25,1.83,1.38);
    if (family == CRYSTAL) rgb += vec3(.9,.65,.38)*rim;
  }
  #endif
  gl_FragColor = vec4(rgb,diffuseColor.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// Side-by-side cube faces as a single request, shared across every finish.
async function loadProbe(file: string, size: number) {
  const strip = await new ImageLoader().loadAsync(assetUrl(directory+file));
  const faces = Array.from({length:6}, (_,i) => {
    const face = document.createElement('canvas');
    face.width = face.height = size;
    const ctx = face.getContext('2d');
    if (!ctx) throw new Error('Reflection canvas unavailable');
    ctx.drawImage(strip,i*size,0,size,size,0,0,size,size);
    return face;
  });
  const cube = new CubeTexture(faces);
  cube.colorSpace = SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}

export async function createResortMaterials(tier: Tier) {
  const desktop = tier === 'desktop';
  const suffix = desktop ? 'desktop' : 'phone';
  const [atlas,probe] = await Promise.all([
    new TextureLoader().loadAsync(assetUrl(directory+`surfaces-${suffix}.png`)),
    loadProbe(`reflections-${suffix}.png`,desktop ? 256 : 128),
  ]);
  atlas.flipY = false;
  if(desktop)atlas.anisotropy=4;
  atlas.colorSpace = SRGBColorSpace;
  const ultra = {value:false};
  const hoverMin = new Vector3(), hoverMax = new Vector3(), hoverSeat = new Vector4();
  const cache = new Map<string,GouraudMaterial>();
  const replaced = new Set<Material>();
  const count = tiers[tier].lights;
  // Shared by all atlas finishes, so the frame uploads each light only once.
  const lighting = new GouraudMaterial(count,0xffffff);
  function convert(source: Material, colors: boolean, moving: boolean) {
    const key = source.uuid + (colors ? ':color' : '') + (moving ? ':moving' : '');
    const existing = cache.get(key);
    if (existing) return existing;
    if (!(source instanceof MeshStandardMaterial || source instanceof MeshBasicMaterial)) return source;
    const mat = new GouraudMaterial(count,0xffffff,{ambient:moving ? 0xcfbfa9 : 0xfbf4e9,vertexColors:colors});
    mat.uniforms.albedo!.value.copy(source.color);
    if (source instanceof MeshStandardMaterial) mat.uniforms.emissive!.value.copy(source.emissive).multiplyScalar(source.emissiveIntensity);
    if (moving) {
      if(desktop){mat.defines.RESORT_ACTOR=1;mat.uniforms.ultra=ultra;}
      for (const name of ['lightPosition','lightColor','lightRange']) mat.uniforms[name] = lighting.uniforms[name]!;
    } else {
      mat.vertexShader = bakedVertex;
      mat.defines.STATIC_FLOOR = 1;
      Object.assign(mat.uniforms,{ultra,hoverMin:{value:hoverMin},hoverMax:{value:hoverMax},hoverSeat:{value:hoverSeat}});
    }
    mat.name = source.name;
    const index = tiles.indexOf(source.name);
    if (index >= 0) {
      mat.fragmentShader = fragment;
      mat.defines = {...mat.defines,...Object.fromEntries(tiles.map((name,i)=>[name.toUpperCase(),i]))};
      if (desktop) mat.defines.DESKTOP = 1;
      const glass = ['glass','crystal'].includes(source.name);
      Object.assign(mat.uniforms,{
        atlas:{value:atlas},probe:{value:probe},tile:{value:new Vector2(index%4,Math.floor(index/4))},
        family:{value:index},relief:{value:source.name==='carpet'?.004:.0025},seconds:{value:0},opacity:{value:source.opacity},
      });
      if (source.name === 'water') {
        mat.vertexShader = 'uniform float seconds;\n'+mat.vertexShader.replace('#include <project_vertex>',
          '#ifdef USE_INSTANCING\nvec3 wavePoint = (instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvec3 wavePoint = transformed;\n#endif\ntransformed.y += .016*sin(wavePoint.x*2.+seconds)*cos(wavePoint.z*1.5+seconds*.7);\n#include <project_vertex>');
      }
      mat.transparent = source.transparent || glass || ['water','steam'].includes(source.name);
      mat.depthWrite = source.depthWrite && !mat.transparent;
      mat.side = glass ? DoubleSide : source.side;
      mat.forceSinglePass = !glass;
    }
    cache.set(key,mat);
    replaced.add(source);
    return mat;
  }
  return {
    setUltra(enabled:boolean){ultra.value=enabled;},
    highlight(bounds?: number[], position?: [number,number], yaw = 0) {
      if (!bounds || !position) { hoverMax.y=hoverMin.y; return; }
      hoverMin.fromArray(bounds).addScalar(-.001); hoverMax.fromArray(bounds,3).addScalar(.001);
      hoverSeat.set(...position,Math.sin(yaw),Math.cos(yaw));
    },
    apply(root: Object3D, moving = false) {
      root.traverse(obj => {
        if (!(obj instanceof Mesh)) return;
        const colors = !!obj.geometry.getAttribute('color');
        const animated = moving || obj instanceof SkinnedMesh;
        obj.material = Array.isArray(obj.material) ? obj.material.map(m=>convert(m,colors,animated)) : convert(obj.material,colors,animated);
      });
    },
    update(ranker: LightRanker,camera: Camera,playSeconds: number,reducedMotion: boolean) {
      lighting.upload(ranker,camera.matrixWorldInverse);
      for (const mat of cache.values()) {
        if (mat.uniforms.seconds) mat.uniforms.seconds.value = reducedMotion ? 0 : playSeconds;
      }
    },
    dispose() {
      for (const mat of cache.values()) mat.dispose();
      for (const mat of replaced) mat.dispose();
      cache.clear();
      replaced.clear();
      lighting.dispose();
      atlas.dispose();
      probe.dispose();
    },
  };
}
