// All geometry is authored in metres. Groups bake rigid part transforms and batch by finish.
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute, Color, Matrix4, Vector3, Mesh, InstancedMesh, MeshStandardMaterial, MeshBasicMaterial } from 'three';

const finishes = new Map();
const vector = (p) => new Vector3(...p);
const swatches = new Map();
function material(id) {
  if (!finishes.has(id)) {
    const props = { vertexColors: true, color: 0xffffff };
    const unlit = ['neon', 'screen'].includes(id);
    const mat = unlit ? new MeshBasicMaterial(props) : new MeshStandardMaterial({ ...props, roughness: id === 'brass' ? .42 : .78 });
    mat.name = id;
    finishes.set(id, mat);
  }
  return finishes.get(id);
}

export class Model {
  matrix = new Matrix4();
  batches = new Map();
  section = 'Atrium';
  at(x,y,z, rotation, draw) {
    const old = this.matrix;
    this.matrix = old.clone().multiply(new Matrix4().makeTranslation(x,y,z)).multiply(new Matrix4().makeRotationY(rotation));
    draw();
    this.matrix = old;
  }
  face(points, finish, uv, smooth) {
    const [id, hex = 'ffffff'] = finish.split('/');
    const key = this.section + ' / ' + id;
    if (!this.batches.has(key)) this.batches.set(key, { p:[], n:[], c:[], uv:[], index:[], id });
    const b = this.batches.get(key);
    const pos = points.map(p => vector(p).applyMatrix4(this.matrix));
    if (this.stationBox) for (const v of pos) this.stationBox.expandByPoint(v);
    const n = pos[1].clone().sub(pos[0]).cross(pos[2].clone().sub(pos[0])).normalize();
    const repeat = id === 'carpet' ? 1.35 : ['felt','leather','brass','enamel','foliage'].includes(id) ? .55 : 1.8;
    const normal = vector(points[1]).sub(vector(points[0])).cross(vector(points[2]).sub(vector(points[0]))).normalize();
    const vertical = Math.abs(normal.y) > .65;
    const tangent = vertical ? vector([1,0,0]) : vector([0,1,0]).cross(normal).normalize();
    const offset = b.p.length / 3;
    if (!swatches.has(hex)) swatches.set(hex, new Color('#'+hex));
    const color = swatches.get(hex);
    for (let i = 0; i < points.length; i++) {
      const v = pos[i], dir = smooth ? vector(smooth[i]).transformDirection(this.matrix) : n;
      const shade = id === 'neon' || id === 'screen' ? 1 : .85 + .13 * Math.max(0,dir.y) + .02 * dir.z;
      b.p.push(v.x,v.y,v.z); b.n.push(dir.x,dir.y,dir.z);
      b.c.push(...[color.r, color.g, color.b].map(q => Math.round(Math.min(1,q*shade)*255)));
      // The woven capys stand upright when viewed from the lobby towards the pit.
      const texY = vertical ? points[i][2] * (id==='carpet' ? 1 : -1) : points[i][1];
      b.uv.push(...(uv?.[i] ?? [vector(points[i]).dot(tangent)/repeat,texY/repeat]));
    }
    const indices = this.legacyPool ? (b.legacyIndices ??= []) : b.index;
    for (let i=1;i<points.length-1;i++) indices.push(offset,offset+i,offset+i+1);
  }
  box(x,y,z,w,h,d,f) {
    const a=x-w/2,b=x+w/2,c=y-h/2,e=y+h/2,g=z-d/2,k=z+d/2;
    this.face([[a,c,k],[b,c,k],[b,e,k],[a,e,k]],f);
    this.face([[b,c,g],[a,c,g],[a,e,g],[b,e,g]],f);
    this.face([[a,c,g],[a,c,k],[a,e,k],[a,e,g]],f);
    this.face([[b,c,k],[b,c,g],[b,e,g],[b,e,k]],f);
    this.face([[a,e,k],[b,e,k],[b,e,g],[a,e,g]],f);
    this.face([[a,c,g],[b,c,g],[b,c,k],[a,c,k]],f);
  }
  // A row of equal-width boxes can be one stepped extrusion. Keep the original
  // long side faces (and their lighting samples), and tile each end exactly once.
  layeredBoxes(width,layers,leftEndBack={}) {
    const left=-width/2, right=width/2;
    const boxes=layers.map(([y,z,h,d,finish])=>({lo:y-h/2,hi:y+h/2,back:z-d/2,front:z+d/2,finish}));
    // Decimal dimensions can put two touching layers a few ulps apart.
    const heights=boxes.flatMap(({lo,hi})=>[lo,hi].map(y=>Number(y.toFixed(8))));
    const levels=[...new Set(heights)].sort((a,b)=>a-b);
    for(const {lo,hi,back,front,finish} of boxes){
      this.face([[left,lo,front],[right,lo,front],[right,hi,front],[left,hi,front]],finish);
      this.face([[right,lo,back],[left,lo,back],[left,hi,back],[right,hi,back]],finish);
    }
    // Each band has a solid cross-section, clad in the last layer's finish.
    const bands=[];
    for(let i=1;i<levels.length;i++){
      const lo=levels[i-1],hi=levels[i],mid=(lo+hi)/2;
      const active=boxes.filter(box=>box.lo<mid && mid<box.hi);
      if(!active.length)continue;
      const back=Math.min(...active.map(box=>box.back));
      const front=Math.max(...active.map(box=>box.front));
      const finish=active.at(-1).finish;
      const previous=bands.at(-1);
      if(previous && previous.hi===lo && previous.back===back && previous.front===front && previous.finish===finish){
        previous.hi=hi;
      }else{
        bands.push({lo,hi,back,front,finish});
      }
    }
    const ledge=(y,back,front,up,finish)=>{
      if(front<=back)return;
      const face=[[left,y,front],[right,y,front],[right,y,back],[left,y,back]];
      this.face(up?face:face.reverse(),finish);
    };
    for(const [i,{lo,hi,back,front,finish}] of bands.entries()){
      const exposedBack=leftEndBack[finish]??back;
      this.face([[left,lo,exposedBack],[left,lo,front],[left,hi,front],[left,hi,exposedBack]],finish);
      this.face([[right,lo,front],[right,lo,back],[right,hi,back],[right,hi,front]],finish);
      for(const [y,up,neighbor] of [[lo,false,bands[i-1]],[hi,true,bands[i+1]]]){
        if(!neighbor || y!==(up?neighbor.lo:neighbor.hi))ledge(y,back,front,up,finish);
        else {
          ledge(y,back,Math.min(front,neighbor.back),up,finish);
          ledge(y,Math.max(back,neighbor.front),front,up,finish);
        }
      }
    }
  }
  // Rings run clockwise as seen from above. Capped elliptical frusta form moldings, stools and wheels.
  drum(x,y,z,rx,rz,h,topX,topZ,count,finish,{top=true}={}) {
    const ring = (r,s,level) => Array.from({length:count},(_,i) => {
      const angle = -2*Math.PI*i/count; return [x+r*Math.cos(angle),level,z+s*Math.sin(angle)];
    });
    const low=ring(rx,rz,y), high=ring(topX,topZ,y+h);
    const period=['brass','leather','felt','enamel'].includes(finish.split('/')[0])?.55:1.8;
    let u=0;
    for(let i=0;i<count;i++){
      const j=(i+1)%count,end=u+Math.hypot(low[i][0]-low[j][0],low[i][2]-low[j][2])/period;
      this.face([low[i],low[j],high[j],high[i]],finish,[[u,0],[end,0],[end,h/period],[u,h/period]]);
      u=end;
    }
    if(top)this.face(high,finish,finish.startsWith('chips')?high.map(p=>[(p[0]-x)/(2*topX)+.5,.5-(p[2]-z)/(2*topZ)]):undefined);
    this.face(low.reverse(),finish);
  }
  // Centers follow endpoints. Square or octagonal profiles keep slender details legible.
  rod(a,b,r,finish,sides=4) {
    const start=vector(a), end=vector(b), direction=end.clone().sub(start).normalize();
    const u=direction.clone().cross(Math.abs(direction.y)>.9 ? vector([0,0,1]) : vector([0,1,0])).normalize();
    const v=direction.clone().cross(u);
    const ring=(point)=>Array.from({length:sides},(_,i)=>point.clone().addScaledVector(u,r*Math.cos(i*2*Math.PI/sides)).addScaledVector(v,r*Math.sin(i*2*Math.PI/sides)).toArray());
    const lo=ring(start),hi=ring(end);
    for(let i=0;i<sides;i++){const j=(i+1)%sides;this.face([lo[i],lo[j],hi[j],hi[i]],finish);}
  }
  panel(x,y,z,w,h,f) {
    this.face([[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],f,[[0,0],[1,0],[1,1],[0,1]]);
  }
  bake(lights,colliders) {
    // Bake warm fixture pools, screen spill and the contact penumbra into linear vertex color.
    for(const b of this.batches.values()) {
      if(['neon','screen'].includes(b.id))continue;
      for(let j=0;j<b.p.length;j+=3){
        const x=b.p[j],y=b.p[j+1],z=b.p[j+2],rgb=[.53,.51,.53];
        for(const l of lights){
          const [lx,ly,lz]=l.position,dx=lx-x,dy=ly-y,dz=lz-z,d2=dx*dx+dy*dy+dz*dz;
          if(d2>=l.range*l.range)continue;
          const d=Math.sqrt(d2)||.01;
          const incidence=Math.max(.18,(dx*b.n[j]+dy*b.n[j+1]+dz*b.n[j+2])/d);
          const energy=l.intensity*1.4*(1-d/l.range)**2*(.32+.68*incidence);
          rgb[0]+=energy*(l.color>>16)/255;rgb[1]+=energy*((l.color>>8)&255)/255;rgb[2]+=energy*(l.color&255)/255;
        }
        let occlusion=1;
        if(y<.05 && b.n[j+1]>.8){
          for(const [x1,z1,x2,z2] of colliders){
            const dx=Math.max(x1-x,0,x-x2),dz=Math.max(z1-z,0,z-z2);
            if(dx<.8 && dz<.8)occlusion=Math.min(occlusion,.70+.30*Math.min(1,Math.hypot(dx,dz)/.8));
          }
        }
        for(let c=0;c<3;c++)b.c[j+c]=Math.min(255,Math.round(b.c[j+c]*Math.min(1.65,rgb[c])*occlusion));
      }
    }
  }
  finish(root,instances) {
    for(const [name,b] of this.batches) {
      const g=new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(b.p,3));g.setAttribute('normal',new Float32BufferAttribute(b.n,3));
      g.setAttribute('uv',new Float32BufferAttribute(b.uv,2));g.setAttribute('color',new Uint8BufferAttribute(b.c,3,true));g.setIndex(b.legacyIndices ? b.index.concat(b.legacyIndices) : b.index);
      const m = instances ? new InstancedMesh(g,material(b.id),instances.length) : new Mesh(g,material(b.id));
      instances?.forEach(([x,z,yaw,y=0],i)=>m.setMatrixAt(i,new Matrix4().makeTranslation(x,y,z).multiply(new Matrix4().makeRotationY(yaw))));
      if (b.legacyIndices) m.userData.castDrawCount=b.index.length;
      m.name=name;root.add(m);
    }
  }
}

export const F = { gold:'brass/edbd73', trim:'brass/b8884f', bright:'neon/ffe2a0', celadon:'neon/93ebcc', red:'neon/f78370', wall:'plaster/d1ac91', cream:'plaster/f2d6ad', midnight:'enamel/243b41', turquoise:'enamel/297a76', dark:'wood/472e32', wood:'wood/905b44', jade:'felt/348579', berry:'leather/904653', wine:'enamel/823f50', ivory:'marble/ffe3b7', black:'marble/37414a', floor:'carpet/fff2da' };

// A single-line inscription alphabet drawn on a 2 × 3 grid; each stroke has physical width.
const letters={"'":'10 11','-':'02 22',A:'03 10 23|02 22',B:'03 00 10 21 12 02|12 23 03',C:'20 10 01 02 13 23',D:'03 00 10 21 22 13 03',E:'20 00 03 23|02 12',F:'03 00 20|02 12',G:'20 10 01 02 13 23 22 12',H:'00 03|20 23|02 22',I:'00 20|10 13|03 23',J:'20 22 13 03 02',K:'00 03|20 02|11 23',L:'00 03 23',M:'03 00 11 20 23',N:'03 00 23 20',O:'10 20 23 13 03 00 10',P:'03 00 20 21 12 02',Q:'00 20 22 13 03 00|12 23',R:'03 00 20 21 12 02|12 23',S:'20 00 01 22 23 03',T:'00 20|10 13',U:'00 02 13 22 20',V:'00 13 20',W:'00 03 12 23 20',X:'00 23|20 03',Y:'00 11 20|11 13',Z:'00 20 03 23','0':'00 20 23 03 00','3':'00 20 22 02|22 23 03','4':'00 02 22|20 23','5':'20 00 01 22 23 03','7':'00 20 03','8':'00 20 23 03 00|02 22','9':'23 20 00 02 22','1':'01 10 13|03 23','2':'00 20 21 03 23','6':'20 00 03 23 22 02'};
export function inscription(m,text,x,y,z,height,finish=F.gold) {
  const unit=height/3, span=(text.length*3.05-1.05)*unit;
  [...text].forEach((ch,i)=>{for(const stroke of (letters[ch]??'').split('|')){
    const pts=stroke.split(' ').filter(Boolean).map(k=>[x-span/2+(i*3.05+Number(k[0]))*unit,y+(1.5-Number(k[1]))*unit,z]);
    for(let j=1;j<pts.length;j++)m.rod(pts[j-1],pts[j],unit*.185,finish,4);
  }});
}
