import { Bone, BoxGeometry, CapsuleGeometry, Color, Float32BufferAttribute, Fog, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../core/assets.ts';
import { GouraudMaterial } from '../render/gouraud-material.ts';
import { LightRanker, tiers } from '../render/lights.ts';

export function mountLightTest(canvas: HTMLCanvasElement, ready: () => void, advance: (time: number) => void) {
  const query = new URLSearchParams(location.search);
  const requested = query.get('tier');
  const tier = requested === 'desktop' || requested === 'phone' || requested === 'low' ? requested : matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop';
  const budget = tiers[tier];
  const renderer = new WebGLRenderer({ canvas, antialias: tier === 'desktop' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * budget.scale);
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const scene = new Scene();
  scene.background = new Color(0x28221a);
  scene.fog = new Fog(0x28221a, 8, 22);
  const camera = new PerspectiveCamera(55, 1, 0.05, 40);
  camera.position.set(4.6, 3.3, 6.3);
  camera.lookAt(0, 0.9, -1);
  const lights = Array.from({ length: 12 }, (_, id) => ({ id,
    position: new Vector3((id % 4 - 1.5) * 1.9, 1.7, Math.floor(id / 4) * -2 + 0.5),
    color: new Color([0xffb85c, 0x8de2b3, 0xe78f62][id % 3]!), intensity: 2, range: 4.5,
  }));
  const materials: GouraudMaterial[] = [];
  const box = (size: [number, number, number], at: [number, number, number], color: number, sheen = 0, emissive = 0) => {
    const material = new GouraudMaterial(1, color, { ambient: 0xffffff, sheen, emissive, vertexColors: true });
    materials.push(material);
    const mesh = new Mesh(new BoxGeometry(...size), material);
    mesh.position.set(...at);
    const positions = mesh.geometry.getAttribute('position'), normals = mesh.geometry.getAttribute('normal');
    const baked: number[] = [];
    for (let i = 0; i < positions.count; i++) {
      const point = new Vector3().fromBufferAttribute(positions, i).add(mesh.position);
      const normal = new Vector3().fromBufferAttribute(normals, i);
      const ambient = new Color(0x777777);
      for (const light of lights) {
        const delta = light.position.clone().sub(point);
        const falloff = Math.max(0, 1 - delta.length() / light.range) ** 2;
        ambient.add(light.color.clone().multiplyScalar(light.intensity * falloff * Math.max(0, normal.dot(delta.normalize()))));
      }
      baked.push(ambient.r, ambient.g, ambient.b);
    }
    mesh.geometry.setAttribute('color', new Float32BufferAttribute(baked, 3));
    scene.add(mesh);
    return mesh;
  };
  // Authored ambient on static blockout geometry; only the mover ranks dynamic lights.
  box([8, 0.1, 7], [0, -0.05, -1], 0x5d3024);
  box([8, 3.4, 0.1], [0, 1.7, -4.5], 0x496a46);
  box([0.1, 3.4, 7], [-4, 1.7, -1], 0x4d1d1e);
  box([1.4, 0.86, 0.6], [0, 0.43, -1.4], 0x5d3024);
  box([3.2, 0.12, 1.4], [0, 0.92, -1.4], 0x496a46, 0.35);
  box([3.3, 0.06, 0.06], [0, 1, -0.66], 0xc8a050, 0.7);
  box([2.1, 0.06, 0.08], [0, 2.5, -4.35], 0xff743d, 0, 0xff743d);
  box([0.06, 0.55, 0.08], [-1, 2.25, -4.35], 0xff743d, 0, 0xff743d);
  box([0.06, 0.55, 0.08], [1, 2.25, -4.35], 0xff743d, 0, 0xff743d);
  const moverMaterial = new GouraudMaterial(budget.lights, 0xc8a050, { ambient: 0x777777 });
  materials.push(moverMaterial);
  const dynamicMaterials = [moverMaterial];
  const capsuleGeometry = new CapsuleGeometry(0.25, 0.7, 3, 6).toNonIndexed();
  capsuleGeometry.computeVertexNormals();
  // Exercise the same morph/skinning chunks used by later character rigs on every tier.
  const count = capsuleGeometry.getAttribute('position').count;
  capsuleGeometry.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  capsuleGeometry.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: count * 4 }, (_, i) => i % 4 === 0 ? 1 : 0), 4));
  capsuleGeometry.morphAttributes.position = [capsuleGeometry.getAttribute('position').clone()];
  const mover = new SkinnedMesh(capsuleGeometry, moverMaterial);
  const bone = new Bone(); mover.add(bone); mover.bind(new Skeleton([bone]));
  scene.add(mover);
  for (const light of lights) {
    const bulb = new Mesh(new BoxGeometry(0.12, 0.12, 0.12), new MeshBasicMaterial({ color: light.color }));
    bulb.position.copy(light.position);
    scene.add(bulb);
  }
  const ranker = new LightRanker(budget.lights);
  let seconds = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  const controls = document.createElement('div');
  controls.className = 'glass';
  controls.id = 'light-controls';
  controls.style.cssText = 'bottom:auto;top:12px';
  controls.innerHTML = '<strong>Light-test room</strong><span>12 fixtures · felt · brass · neon</span> ';
  const button = document.createElement('button');
  button.textContent = 'Pause walking';
  button.setAttribute('aria-pressed', 'false');
  button.style.cssText = 'min-width:44px;min-height:44px';
  button.onclick = () => { paused = !paused; button.textContent = paused ? 'Resume walking' : 'Pause walking'; button.setAttribute('aria-pressed', String(paused)); };
  controls.append(button);
  const stamp = document.querySelector('#build-stamp');
  if (stamp) controls.append(stamp);
  document.querySelector('#hud')?.setAttribute('hidden', '');
  document.body.append(controls);
  if (query.get('lookdev') === 'capy_player_lod2') {
    try {
      void new GLTFLoader().loadAsync(assetUrl('art/capy_player_lod2.glb')).then(gltf => {
        moverMaterial.visible = false;
        mover.add(gltf.scene);
        // The capsule remains the fixed-step carrier, while the authored facets stay intact.

        gltf.scene.position.y = -0.6;
        gltf.scene.traverse(object => {
          if (!(object instanceof Mesh)) return;
          const source = Array.isArray(object.material) ? object.material[0] : object.material;
          const palette = source && 'map' in source ? source.map as import('three').Texture | undefined : undefined;
          const color = source && 'color' in source && source.color instanceof Color ? source.color.getHex() : 0xffffff;
          const material = new GouraudMaterial(budget.lights, color, { palette, vertexColors: object.geometry.hasAttribute('color') });
          object.material = material;
          materials.push(material);
          dynamicMaterials.push(material);
        });
        document.body.dataset.lookdev = 'loaded';
      }).catch(() => { document.body.dataset.lookdev = 'unavailable'; });
    } catch { document.body.dataset.lookdev = 'unavailable'; }
  }
  const resize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);
  let previous = 0;
  renderer.setAnimationLoop(time => {
    advance(time);
    const dt = Math.min(0.1, (time - previous) / 1000); previous = time;
    ranker.update(lights, mover.position, dt);
    camera.updateMatrixWorld();
    for (const material of dynamicMaterials) material.upload(ranker, camera.matrixWorldInverse);
    const start = performance.now();
    renderer.render(scene, camera);
    document.body.dataset.lightTest = JSON.stringify({ tier, gpu, lights: lights.length, slots: ranker.slots.length,
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, renderMs: performance.now() - start, x: mover.position.x,
      frameMs: dt * 1000, programs: renderer.info.programs?.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures });
    ready();
  });
  return { step(dt: number) {
    if (!paused && !reduced.matches) seconds += dt;
    mover.position.set(Math.sin(seconds * 0.7) * 2.7, 0.7, Math.cos(seconds * 0.7) * 0.8);
  } };
}
