import { Color, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type Texture } from 'three';
import type { LightRanker } from './lights.ts';
const vertexShader = `
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform vec3 lightPosition[LIGHT_COUNT], lightColor[LIGHT_COUNT];
uniform float lightRange[LIGHT_COUNT];
varying vec3 illumination;
varying vec3 surfaceNormal, surfaceView;
varying vec2 paletteUv;
void main() {
  #include <color_vertex>
  #include <morphinstance_vertex>
  #include <morphcolor_vertex>
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  illumination = vec3(0.0);
  for (int i = 0; i < LIGHT_COUNT; i++) {
    vec3 delta = lightPosition[i] - mvPosition.xyz;
    float distance = length(delta);
    float falloff = pow(max(0.0, 1.0 - distance / max(lightRange[i], 0.001)), 2.0);
    illumination += lightColor[i] * falloff * max(0.0, dot(normalize(transformedNormal), delta / max(distance, 0.001)));
  }
  paletteUv = uv;
  surfaceNormal = normalize(transformedNormal);
  surfaceView = -mvPosition.xyz;
  #include <fog_vertex>
}`;
const fragmentShader = `
#include <common>
#include <color_pars_fragment>
#include <fog_pars_fragment>
uniform vec3 albedo, ambient, emissive;
uniform sampler2D palette;
uniform bool usePalette;
uniform float sheen;
#ifdef RESORT_ACTOR
uniform bool ultra;
#endif
varying vec3 illumination, surfaceNormal, surfaceView;
varying vec2 paletteUv;
void main() {
  vec4 diffuseColor = vec4(albedo, 1.0);
  if (usePalette) diffuseColor *= texture2D(palette, paletteUv);
  #include <color_fragment>
  vec3 n=normalize(surfaceNormal);
  float rim = pow(1.0 - clamp(abs(dot(n,normalize(surfaceView))),0.,1.), 3.0);
  gl_FragColor = vec4(diffuseColor.rgb * (ambient + illumination) + emissive + sheen * rim * albedo, diffuseColor.a);
  #ifdef RESORT_ACTOR
  // Broad bounce from the floor, a warm overhead key and a cool edge
  // keep the facets legible when the closest fixture is behind a guest.
  float key=max(0.,dot(n,normalize(vec3(-.55,.72,.55))));
  float edge=pow(1.-clamp(abs(dot(n,normalize(surfaceView))),0.,1.),1.8);
  vec3 fill=mix(vec3(.085,.035,.016),vec3(.14,.165,.205),smoothstep(-.6,.35,n.y));
  vec3 accent=mix(vec3(.12,.45,.59),vec3(1.,.6,.21),smoothstep(-.9,.35,n.y-n.x*.45));
  gl_FragColor.rgb+=diffuseColor.rgb*(fill+key*vec3(.50,.35,.16))
    +edge*accent*(.105+diffuseColor.rgb*.55);
  if(ultra)gl_FragColor.a=.57;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
export class GouraudMaterial extends ShaderMaterial {
  constructor(count: number, color: number, options: { ambient?: number; sheen?: number; emissive?: number; palette?: Texture; vertexColors?: boolean } = {}) {
    super({ vertexShader, fragmentShader, fog: true, vertexColors: options.vertexColors ?? false,
      defines: { LIGHT_COUNT: count }, uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog!),
        albedo: { value: new Color(color) }, ambient: { value: new Color(options.ambient ?? 0x555555) },
        emissive: { value: new Color(options.emissive ?? 0) }, sheen: { value: options.sheen ?? 0 },
        palette: { value: options.palette ?? null }, usePalette: { value: !!options.palette },
        lightPosition: { value: Array.from({ length: count }, () => new Vector3()) },
        lightColor: { value: Array.from({ length: count }, () => new Color(0)) },
        lightRange: { value: Array.from({ length: count }, () => 1) },
      } });
  }
  upload(ranker: LightRanker, view: import('three').Matrix4): void {
    ranker.slots.forEach((slot, i) => {
      const light = slot.light;
      this.uniforms.lightColor!.value[i].set(0);
      if (!light) return;
      this.uniforms.lightPosition!.value[i].copy(light.position).applyMatrix4(view);
      this.uniforms.lightColor!.value[i].copy(light.color).multiplyScalar(light.intensity * slot.weight);
      this.uniforms.lightRange!.value[i] = light.range;
    });
  }
}
