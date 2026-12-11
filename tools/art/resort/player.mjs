import { readFileSync } from 'node:fs';
import {
  AnimationClip, Bone, BufferGeometry, Color, Float32BufferAttribute, Scene,
  MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, Vector3, VectorKeyframeTrack,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeAsset } from './assets.mjs';

const load = path => JSON.parse(readFileSync(path,'utf8'));
const schema = load('art/rig/skeleton.json');
const swatches = {...load('art/palette.json').swatches, jacket:'#d9c5a2', seam:'#a18a65', lapel:'#31735f', trousers:'#34443d', ear:'#925e4b'};
const group = new Scene(), bones = [], byName = new Map();
group.name = 'Resort guest';
for (const [name,parent,offset] of schema.bones) {
  const bone = new Bone();
  bone.name = name;
  bone.position.fromArray(offset);
  (byName.get(parent) ?? group).add(bone);
  byName.set(name,bone);
  bones.push(bone);
}
group.updateMatrixWorld(true);
const arrays = {position:[],color:[],weights:[],joints:[]};
const point = (x,y,z,bind) => ({x,y,z,bind});
function triangle(a,b,c,color) {
  const tint = new Color(swatches[color]);
  for (const p of [a,b,c]) {
    arrays.position.push(p.x,p.y,p.z);
    arrays.color.push(tint.r,tint.g,tint.b);
    const joints = [0,0,0,0], weights = [0,0,0,0];
    const bind = typeof p.bind === 'string' ? [[p.bind,1]] : p.bind;
    bind.forEach(([id,influence],i) => { joints[i] = bones.indexOf(byName.get(id)); weights[i] = influence; });
    arrays.joints.push(...joints);
    arrays.weights.push(...weights);
  }
}
// Sculpt each outline with horizontal rings (height, halfwidth, halfdepth,
// fore/aft center). Weight each ring to its anatomical joint pair.
function loft(x, rings, color, bind, slices=8, squareness=1) {
  const levels = rings.map(([y,rx,rz,z,skin=bind]) =>
    Array.from({length:slices},(_,i) => {
      const angle = 2*Math.PI*(i+.5)/slices;
      const round = n => Math.sign(n)*Math.abs(n)**squareness;
      return point(x+rx*round(Math.cos(angle)),y,z+rz*round(Math.sin(angle)),skin);
    }));
  for (let j=1;j<levels.length;j++) for (let i=0;i<slices;i++) {
    const k = (i+1)%slices, lower=levels[j-1], upper=levels[j];
    triangle(lower[i],upper[i],lower[k],color);
    triangle(upper[i],upper[k],lower[k],color);
  }
  for (let i=1;i<slices-1;i++) {
    triangle(levels[0][0],levels[0][i],levels[0][i+1],color);
    const top = levels.at(-1);
    triangle(top[0],top[i+1],top[i],color);
  }
}
function jewel(x,y,z,rx,ry,rz,color,bind,slices=6) {
  loft(x,[[y-ry,rx*.38,rz*.4,z],[y-ry*.14,rx,rz,z],[y+ry*.62,rx*.82,rz*.82,z],[y+ry,rx*.32,rz*.3,z]],color,bind,slices);
}
const blend = (a,b,f=.5) => [[a,1-f],[b,f]];
loft(0,[[.42,.20,.18,-.012],[.54,.29,.225,-.015],[.70,.31,.24,0]],'trousers','hips',10);
loft(0,[[.60,.315,.255,0,'hips'],[.76,.326,.266,-.01,blend('hips','spine_01')],[.94,.31,.23,0,'spine_02'],[1.105,.314,.196,.005,'spine_03'],[1.17,.23,.157,.012,'spine_03']], 'jacket','spine_02',10);
loft(0,[[1.12,.21,.153,.03],[1.185,.19,.141,.033]],'lapel','spine_03',10);
loft(0,[[1.15,.17,.15,.047],[1.28,.185,.17,.08]],'furHoney',blend('neck','head'),10);
loft(0,[[1.208,.163,.177,.098],[1.286,.238,.214,.11],[1.405,.249,.247,.115],[1.495,.225,.217,.093],[1.548,.153,.154,.062]],'furHoney','head',10,.82);
loft(0,[[1.235,.108,.09,.306],[1.266,.168,.142,.294],[1.348,.183,.16,.298],[1.398,.14,.14,.284]],'muzzle','head',8,.60);
loft(0,[[1.218,.108,.07,.309],[1.245,.144,.103,.312],[1.261,.134,.105,.318]],'furShadow','jaw',8,.78);
jewel(0,.52,-.225,.061,.053,.087,'furShadow','tail');
function panel(vertices,color,bone,back=false) {
  const [a,b,c,d] = vertices.map(v => point(...v,bone));
  if (back) { triangle(a,c,b,color); if(d) triangle(a,d,c,color); }
  else { triangle(a,b,c,color); if(d) triangle(a,c,d,color); }
}
for (const [s,tag] of [[1,'l'],[-1,'r']]) {
  const id = joint => joint+'_'+tag;
  const ear=id('ear')+'_01', upper=id('upper_arm'), fore=id('forearm'), palm=id('palm');
  jewel(s*.17,1.545,.025,.068,.067,.041,'furShadow',ear,7);
  jewel(s*.172,1.551,.052,.043,.044,.021,'ear',ear,7);
  jewel(s*.187,1.43,.269,.038,.026,.028,'eye',id('eye'),7);
  jewel(s*.198,1.440,.289,.010,.009,.008,'cream',id('eye'),5);
  jewel(s*.094,1.36,.431,.035,.013,.014,'nose',id('nostril'));
  for (const [dx,dy] of [[0,.004],[.017,-.01],[-.015,-.012]]) {
    jewel(s*(.129+dx),1.31+dy,.414-Math.abs(dx)*.4,.006,.004,.004,'furShadow','head',4);
  }
  const sleeve = blend(upper,fore,.65);
  loft(s*.319,[[.72,.089,.105,.026,fore],[.87,.105,.122,.008,sleeve],[1.026,.119,.134,.005,upper],[1.11,.102,.119,.001,blend(id('shoulder'),upper)]],'jacket',upper);
  loft(s*.332,[[.695,.084,.098,.03],[.745,.096,.11,.028]],'lapel',fore);
  jewel(s*.347,.635,.064,.087,.096,.105,'furHoney',blend(id('wrist'),palm));
  for (let i=0;i<4;i++) jewel(s*(.285+i*.037),.568+Math.abs(1.45-i)*.008,.088,.024,.043,.043,'paw',id('finger')+'_0'+(i+1),5);
  const thigh=id('thigh'),shin=id('shin');
  loft(s*.173,[[.115,.107,.126,.005,shin],[.237,.119,.137,-.012,blend(thigh,shin,.8)],[.415,.155,.171,-.012,thigh],[.552,.132,.153,-.004,blend('hips',thigh,.7)]],'trousers',thigh);
  jewel(s*.174,.082,.077,.122,.072,.18,'paw',id('foot'),8);
  for (let i=0;i<3;i++) jewel(s*(.104+i*.071),.042,.216+(.018*(i===1)),.041,.029,.063,'nose',id('toe')+'_0'+(i+1),5);
  // Woven teal shawl lapels folded over warm linen.
  panel([[s*.17,1.16,.154],[s*.20,1.09,.174],[s*.04,.897,.245],[s*.075,1.074,.218]],'lapel','spine_03',s===1);
  panel([[s*.194,1.123,.175],[s*.216,1.09,.165],[s*.068,.954,.24]],'brass','spine_03',s===1);
}
for (const y of [.905,.824,.748]) jewel(0,y,.247,.018,.018,.016,'brass','spine_02');
panel([[-.183,.811,-.24],[.183,.811,-.24],[.146,.773,-.26],[-.146,.773,-.26]],'seam','spine_01');
jewel(-.136,.797,-.249,.012,.012,.011,'brass','spine_01');
jewel(.136,.797,-.249,.012,.012,.011,'brass','spine_01');

const geometry=new BufferGeometry();
for (const [name,attribute,size] of [['position','position',3],['color','color',3],['skinWeight','weights',4]]) {
  geometry.setAttribute(name,new Float32BufferAttribute(arrays[attribute],size));
}
geometry.setAttribute('skinIndex',new Uint16BufferAttribute(arrays.joints,4));
geometry.computeVertexNormals();
const surface=new MeshStandardMaterial({vertexColors:true,roughness:1});
surface.name='player';
const mesh=new SkinnedMesh(geometry,surface);
mesh.name='Guest in linen jacket';
group.add(mesh);
mesh.bind(new Skeleton(bones));
function rotation(name,axis,values,times) {
  const q = new Quaternion(), basis = new Vector3(...axis);
  return new QuaternionKeyframeTrack(name+'.quaternion',times,values.flatMap(angle => q.setFromAxisAngle(basis,angle).toArray()));
}
const step=[0,.25,.5,.75,1], cycle=[];
for (const [s,tag] of [[1,'l'],[-1,'r']]) {
  const turn = (id,values) => rotation(id+'_'+tag,[1,0,0],values,step);
  cycle.push(turn('thigh',[-.43,0,.43,0,-.43].map(n=>n*s)));
  cycle.push(turn('shin',(s===1?[.09,.06,.17,.7,.09]:[.17,.7,.09,.06,.17])));
  cycle.push(turn('foot',[.20,0,-.19,0,.20].map(n=>n*s)));
  cycle.push(turn('shoulder',[.31,0,-.31,0,.31].map(n=>n*s)));
}
cycle.push(rotation('spine_02',[0,1,0],[.07,0,-.07,0,.07],step));
cycle.push(new VectorKeyframeTrack('hips.position',step,step.flatMap((_,i)=>[0,.57+(i%2)*.022,0])));
const walk=new AnimationClip('capy.player.locomotion.walk',1,cycle);
const idle=new AnimationClip('capy.player.shared.idle',4,[
  rotation('spine_02',[1,0,0],[0,.028,0],[0,2,4]),
  rotation('head',[0,1,0],[-.032,.037,-.032],[0,2.3,4]),
  rotation('ear_l_01',[0,0,1],[0,0,-.24,0,0],[0,2.3,2.4,2.65,4]),
  ...['l','r'].map(s=>new VectorKeyframeTrack('eye_'+s+'.scale',[0,2.7,2.78,2.90,4],[1,1,1,1,1,1,1,.12,1,1,1,1,1,1,1])),
]);
// The short legs tuck under the console as the pelvis lifts onto the 63 cm cushion.
// The last frame holds contact; the runtime can reverse the same weight transfer to stand.
const sitTimes=[0,4/30,10/30,15/30,18/30];
const bend=(name,angles)=>rotation(name,[1,0,0],angles,sitTimes);
const sitTracks=[
  new VectorKeyframeTrack('hips.position',sitTimes,[
    0,.57,0, 0,.545,.035, 0,.845,.063, 0,.79,.035, 0,.779,.035,
  ]),
  bend('spine_01',[0,.14,.21,.12,.085]),
  bend('neck',[0,-.06,-.12,-.08,-.055]),
];
for(const [side,tag] of [[1,'l'],[-1,'r']]) {
  const thigh='thigh_'+tag;
  // Allow the upper leg to roll in its socket as bent thighs take the weight.
  sitTracks.push(new VectorKeyframeTrack(thigh+'.position',sitTimes,[
    .18*side,-.13,0, .18*side,-.13,.014, .18*side,-.065,.06,
    .18*side,.005,.083, .18*side,.008,.085,
  ]), bend(thigh,[0,-.34,-1.17,-1.63,-1.65]),
  bend('shin_'+tag,[0,.62,1.42,1.36,1.31]),
  bend('foot_'+tag,[0,-.16,-.22,.15,.18]),
  bend('shoulder_'+tag,[0,-.19,-.50,-.34,-.30]),
  bend('forearm_'+tag,[0,-.12,-.46,-.86,-.93]));
}
const sit=new AnimationClip('capy.player.shared.sit',.6,sitTracks);
Object.assign(globalThis,{ FileReader: class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(buffer=>{ this.result=buffer; this.onloadend?.(); }); }
}});
const exporter=new GLTFExporter();
exporter.register(writer => ({name:'Original authoring metadata',afterParse() {
  const exportedWalk = writer.json.animations.find(clip=>clip.name===walk.name);
  exportedWalk.extras = {authoredSpeed:1.6};
}}));
const data=await exporter.parseAsync(group,{binary:true,animations:[idle,walk,sit],trs:true});
writeAsset('player.glb',Buffer.from(data),'art/rig/skeleton.json and art/palette.json; original sculpt, locomotion and seated keyframes','tools/art/resort/player.mjs');
console.log(`Player: ${arrays.position.length/9} flat triangles, ${bones.length} joints, ${data.byteLength} bytes`);
