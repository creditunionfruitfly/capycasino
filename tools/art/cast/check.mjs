import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AnimationMixer, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const {validateBytes} = await import(process.argv[2] ?? 'gltf-validator');
const dir = 'public/assets/art/cast';
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const manifest = json(join(dir,'manifest.json'));
const specs = json(process.argv[3] ?? 'data/cast-repertoire.json');
const skeleton = json('art/rig/skeleton.json');
const raw = name => readFileSync(join(dir,name));
const decode = bytes => JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
const loader = new GLTFLoader();
const load = name => {
  const bytes=raw(name);
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
};
const files = readdirSync(dir).filter(file => file.endsWith('.glb'));
for (const name of files) {
  const issues = (await validateBytes(raw(name))).issues;
  assert.equal(issues.numErrors + issues.numWarnings,0,name+' '+JSON.stringify(issues.messages.filter(m=>m.severity<2).slice(0,3)));
}
for (const member of json('data/cast.json').cast) assert.ok(manifest.appearances[member.id],member.id);
const bows = new Set();
for (const [id,appearance] of Object.entries(manifest.appearances)) {
  assert.equal(appearance.lods.length,3);
  assert.ok(appearance.scale>0);
  if(id.startsWith('relief-')) bows.add(appearance.lods[0]);
  appearance.lods.forEach((path,lod) => {
    const art=decode(raw(path));
    const mesh=art.meshes[0];
    assert.deepEqual(art.skins[0].joints.map(n=>art.nodes[n].name), skeleton.bones.map(b=>b[0]));
    assert.deepEqual(mesh.extras.targetNames,skeleton.faceBlendshapes);
    assert.equal(mesh.primitives.length,1);
    const surface=mesh.primitives[0];
    assert.equal(surface.indices,undefined);
    assert.equal(art.accessors[surface.attributes.POSITION].count/3,appearance.triangles[lod]);
    assert.ok(appearance.triangles[lod] <= [2500,1200,400][lod],path);
    assert.ok(surface.targets.every(t=>art.accessors[t.POSITION].sparse.count>0));
    for(const name of ['grip_l','grip_r'])assert.ok(art.nodes.some(n=>n.name===name),name);
  });
}
assert.equal(bows.size,8);
const motion=await load(manifest.motion);
for(const [role,names] of Object.entries(specs.roles)){
  if(role==='bird')continue;
  for(const action of names){
    const clip=manifest.clips[role+'/'+action];
    assert.ok(clip,role+'/'+action);
    const index=motion.animations.find(c=>c.name===clip.name);
    assert.ok(index?.tracks.length>1,clip.name);
    assert.ok(Math.abs(index.duration-clip.duration)<.001);
    for(const event of clip.events??[])assert.ok(event.time>=0 && event.time<=clip.duration);
    if(clip.name.includes('.locomotion.'))assert.ok(clip.authoredSpeed>0);
  }
}
for(const {role,actions} of Object.values(specs.games)){
  for(const action of actions)assert.ok(manifest.clips[role+'/'+action].events?.find(e=>e.type==='contact'),action);
}
const bird=await load(manifest.bird);
assert.deepEqual(bird.animations.map(a=>a.name.split('.').at(-1)),specs.roles.bird);
for(const [id,role] of [['the-baroness','whale'],['admiral-reed','whale'],['the-big-cheese','big-cheese']]){
  const asset=await load(manifest.appearances[id].lods[1]);
  const tip=asset.scene.getObjectByName('cigar_tip'), lip=asset.scene.getObjectByName('smoke_mouth');
  assert.equal(tip.parent.name,'palm_r');
  const clip=manifest.clips[role+'/cigar-puff'];
  const mixer=new AnimationMixer(asset.scene);
  mixer.clipAction(motion.animations.find(c=>c.name===clip.name)).play();
  mixer.setTime(clip.events.find(e=>e.type==='contact').time);
  asset.scene.updateMatrixWorld(true);
  const mouth=lip.getWorldPosition(new Vector3());
  const inner=tip.parent.localToWorld(new Vector3(id==='the-baroness'?.061:.074,-.041,.056));
  assert.ok(inner.distanceTo(mouth)<.025,id+' mouth contact '+inner.distanceTo(mouth));
}
console.log(files.length+' Khronos-valid GLBs, zero errors or warnings. Checked shared joints, LOD ceilings, eight morphs, staff presets, repertoire, contact timing and cigar-to-lip distance.');
