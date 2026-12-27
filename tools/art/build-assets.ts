// M0 procedural blockout. Later Blender exports use this palette and bone map.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const output = 'public/assets/art';
mkdirSync(output, { recursive: true });
const palette = JSON.parse(readFileSync('art/palette.json', 'utf8')) as { swatches: Record<string, string> };
const skeleton = JSON.parse(readFileSync('art/rig/skeleton.json', 'utf8')) as { bones: [string, string | null, number[]][] };
const seen = new Set<string>();
for (const [name, parent, position] of skeleton.bones) {
  if (seen.has(name) || (parent !== null && !seen.has(parent)) || position.length !== 3) {
    throw new Error(`Invalid shared skeleton bone: ${name}`);
  }
  seen.add(name);
}
if (seen.size < 45 || seen.size > 55) throw new Error(`Expected about 50 shared bones, found ${seen.size}`);
const names = Object.keys(palette.swatches);
const color = (name: string): Color => new Color(palette.swatches[name]);
const root = new Group();
root.name = 'capy_player_lod2';
let triangles = 0;

function part(name: string, geometry: SphereGeometry | CylinderGeometry, swatch: string, x: number, y: number, z: number, sx: number, sy: number, sz: number): void {
  geometry.deleteAttribute('uv');
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: color(swatch), flatShading: true, roughness: 1 }));
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  triangles += geometry.index ? geometry.index.count / 3 : (geometry.attributes.position?.count ?? 0) / 3;
  root.add(mesh);
}
const ball = (): SphereGeometry => new SphereGeometry(1, 5, 3);
const tube = (): CylinderGeometry => new CylinderGeometry(1, 1, 1, 7, 1);
part('barrel', ball(), 'furHoney', 0, 0.79, 0, 0.33, 0.47, 0.27);
part('chest', ball(), 'furLight', 0, 1.07, 0.045, 0.28, 0.25, 0.25);
part('head', ball(), 'furHoney', 0, 1.38, 0.07, 0.29, 0.24, 0.24);
part('muzzle', ball(), 'muzzle', 0, 1.31, 0.29, 0.19, 0.14, 0.19);
part('nose', ball(), 'nose', 0, 1.36, 0.46, 0.12, 0.075, 0.055);
for (const side of [-1, 1]) {
  const tag = side < 0 ? 'r' : 'l';
  part(`ear_${tag}`, ball(), 'furShadow', side * 0.21, 1.59, -0.005, 0.08, 0.105, 0.07);
  part(`eye_${tag}`, ball(), 'eye', side * 0.21, 1.45, 0.25, 0.035, 0.04, 0.025);
  part(`arm_${tag}`, tube(), 'furHoney', side * 0.35, 0.91, 0.01, 0.105, 0.4, 0.11);
  part(`paw_${tag}`, ball(), 'paw', side * 0.35, 0.67, 0.075, 0.105, 0.09, 0.12);
  part(`leg_${tag}`, tube(), 'furShadow', side * 0.17, 0.32, 0, 0.14, 0.43, 0.14);
  part(`foot_${tag}`, ball(), 'paw', side * 0.17, 0.09, 0.13, 0.145, 0.08, 0.19);
}
part('tail_stub', ball(), 'furShadow', 0, 0.55, -0.27, 0.08, 0.07, 0.08);
if (triangles > 400) throw new Error(`Low phone blockout exceeds 400 triangles: ${triangles}`);

// Node's Blob works for GLTFExporter; bridge its browser FileReader call.
class NodeFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then((buffer) => { this.result = buffer; this.onloadend?.(); });
  }
}
Object.assign(globalThis, { FileReader: NodeFileReader });
const glb = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true });
if (!(glb instanceof ArrayBuffer)) throw new Error('Expected binary glTF');
const asset = 'capy_player_lod2.glb';
writeFileSync(join(output, asset), Buffer.from(glb));

// A 16 by 16 grid of 16 by 16 solid tiles gives one shared 256 px atlas.
const pixels = Buffer.alloc(256 * (1 + 256 * 4));
for (let y = 0; y < 256; y++) {
  for (let x = 0; x < 256; x++) {
    const hex = palette.swatches[names[Math.floor(y / 16) * 16 + Math.floor(x / 16)] ?? 'plum'] ?? '#261c2b';
    const i = y * (1 + 256 * 4) + 1 + x * 4;
    pixels[i] = parseInt(hex.slice(1, 3), 16);
    pixels[i + 1] = parseInt(hex.slice(3, 5), 16);
    pixels[i + 2] = parseInt(hex.slice(5, 7), 16);
    pixels[i + 3] = 255;
  }
}
const crc = (bytes: Buffer): number => {
  let c = 0xffffffff;
  for (const byte of bytes) { c ^= byte; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); }
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer): Buffer => {
  const payload = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc(payload));
  return Buffer.concat([length, payload, checksum]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(256, 0); header.writeUInt32BE(256, 4); header[8] = 8; header[9] = 6;
writeFileSync(join(output, 'palette.png'), Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
]));

for (const name of [asset, 'palette.png']) {
  writeFileSync(join(output, `${name}.prov.yaml`), [
    'source: art/palette.json and art/concepts/capy-dealer-concept.jpg',
    'tool: tools/art/build-assets.ts',
    name === asset ? "date: '2026-12-10'" : "date: '2026-12-11'",
    'license: original',
    'author_role: artist',
    name === asset ? `notes: Procedural M0 blockout; ${triangles} triangles in capy placeholder.` : 'notes: Shared nearest-sampled character and resort swatches, including slate suit cloth.',
    '',
  ].join('\n'));
}
console.log(`Built ${asset} (${triangles} triangles, ${(glb.byteLength / 1024).toFixed(1)} KiB) and 256x256 palette atlas.`);

await import('./resort/build-floor.mjs' as string);
await import('./build-resort-materials.mjs' as string);

execFileSync('python3', ['-B', 'tools/art/cast/build.py', ...(process.env.CAST_REPERTOIRE ? [process.env.CAST_REPERTOIRE] : [])], { stdio: 'inherit' });
await import('./labor/build.mjs' as string);
