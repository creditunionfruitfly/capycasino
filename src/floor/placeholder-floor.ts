import {
  BoxGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';

const COLORS = {
  cream: 0xf5ecda,
  felt: 0x496a46,
  brass: 0xc8a050,
  wood: 0x5d3024,
} as const;

export interface PlaceholderFloor {
  dispose(): void;
}

export function mountPlaceholderFloor(canvas: HTMLCanvasElement, onFirstFrame: () => void, advance: (time: number) => void = () => {}): PlaceholderFloor {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  scene.background = new Color(COLORS.cream);

  // Standing eye height, looking into the room.
  const camera = new PerspectiveCamera(60, 1, 0.05, 50);
  camera.position.set(0, 1.6, 3.2);
  camera.lookAt(0, 1.0, -2);

  const disposables: { dispose(): void }[] = [];
  const box = (size: [number, number, number], color: number, at: [number, number, number], emissive = 0): Mesh => {
    const geometry = new BoxGeometry(...size);
    const material = new MeshStandardMaterial({ color, roughness: 0.8, emissive, emissiveIntensity: emissive ? 0.6 : 0 });
    disposables.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...at);
    scene.add(mesh);
    return mesh;
  };

  // Room: 8 m wide, 6 m deep, 3 m high, open toward the camera.
  const floorGeometry = new PlaneGeometry(8, 6);
  const floorMaterial = new MeshStandardMaterial({ color: COLORS.wood, roughness: 0.7 });
  disposables.push(floorGeometry, floorMaterial);
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -1;
  scene.add(floor);
  box([8, 3, 0.1], COLORS.cream, [0, 1.5, -4]);
  box([0.1, 3, 6], COLORS.cream, [-4, 1.5, -1]);
  box([0.1, 3, 6], COLORS.cream, [4, 1.5, -1]);

  // A pedestal table with a brass rail along its front edge.
  box([1.4, 0.86, 0.6], COLORS.wood, [0, 0.43, -1.4]);
  box([3.2, 0.12, 1.4], COLORS.felt, [0, 0.92, -1.4]);
  box([3.2, 0.06, 0.06], COLORS.brass, [0, 0.96, -0.7]);

  scene.add(new HemisphereLight(0xffffff, COLORS.wood, 2.2));
  const sun = new DirectionalLight(0xfff1d6, 1.6);
  sun.position.set(2, 4, 1);
  scene.add(sun);

  const resize = (): void => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  let firstFrame = true;
  renderer.setAnimationLoop((time) => {
    advance(time);
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      requestAnimationFrame(() => onFirstFrame());
    }
  });

  return {
    dispose() {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', resize);
      for (const item of disposables) item.dispose();
      renderer.dispose();
    },
  };
}
