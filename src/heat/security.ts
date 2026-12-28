import { BoxGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, WebGLRenderTarget,
  type Scene, type Texture, type WebGLRenderer } from 'three';
import { PlayClock } from '../core/clock.ts';
import type { Point } from '../floor/seat-path.ts';

export const roomLayer=1;
export const benchFront=.305;
interface Seat {position:Point;stand:number}
type Paint=CanvasRenderingContext2D;
function print(w:number,h:number,paint:(ctx:Paint)=>void) {
  const paper=document.createElement('canvas');paper.width=w;paper.height=h;
  const ctx=paper.getContext('2d')!;paint(ctx);
  const texture=new CanvasTexture(paper);texture.colorSpace=SRGBColorSpace;
  return {texture,ctx};
}
function face(map:Texture,w:number,h:number,x:number,y:number,z:number,transparent=false){
  const mesh=new Mesh(new PlaneGeometry(w,h),new MeshBasicMaterial({map,transparent,toneMapped:false}));
  mesh.position.set(x,y,z);return mesh;
}
function lettering(ctx:Paint,text:string,x:number,y:number,size:number,color:string,width?:number){
  ctx.font='bold '+size+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=color;ctx.fillText(text,x,y,width??ctx.canvas.width);
}
export function clockText(seconds:number){
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
export const clockSeconds=(remaining:number)=>Math.max(0,Math.ceil(remaining/PlayClock.hz));
function paintClock(ctx:Paint,seconds:number) {
  ctx.clearRect(0,0,384,384);ctx.save();ctx.translate(192,192);
  const circle=(r:number,c:string)=>{
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
  };
  circle(190,'#172931');circle(180,'#dbb577');circle(173,'#fff8d8');circle(161,'#113434');
  for(let i=0;i<60;i++){
    ctx.fillStyle=i%5?'#84aaa0':'#ffe9a9';ctx.fillRect(i%5?-2:-5,-152,i%5?4:10,i%5?9:22);
    ctx.rotate(Math.PI/30);
  }
  ctx.save();ctx.rotate(seconds*Math.PI/30);
  ctx.fillStyle='#ff814b';ctx.fillRect(-5,-146,10,29);ctx.restore();
  lettering(ctx,'R E M A I N I N G',0,-70,19,'#acefdd');
  lettering(ctx,clockText(seconds),0,5,81,'#fffbe1',248);
  lettering(ctx,'C A P Y',0,84,23,'#edc785');
  ctx.restore();
}

// Fixed scan lines and silver grain, drawn as one depth-independent card.
// Keeping the noise still also keeps the reduced-motion cut free of flashes.
export function securityLens(scene:Scene) {
  const {texture}=print(768,432,c=>{
    c.fillStyle='#315d612f';c.fillRect(0,0,768,432);
    c.fillStyle='#0b1b2740';
    for(let y=0;y<432;y+=3)c.fillRect(0,y,768,1);
    const shade=c.createRadialGradient(384,216,105,384,216,452);
    shade.addColorStop(0,'#d4f9ff06');shade.addColorStop(1,'#00081ad8');
    c.fillStyle=shade;c.fillRect(0,0,768,432);
    let bits=0x19cd;
    for(let i=0;i<18000;i++){
      bits=Math.imul(bits,1664525)+1013904223>>>0;
      c.fillStyle=bits&1024?'#d5ffe929':'#081f2542';
      c.fillRect(bits%768,(bits>>>16)%432,1,1);
    }
    c.strokeStyle='#dafaf1ab';c.lineWidth=2;
    for(const x of [17,751])for(const y of [16,416]){
      c.beginPath();c.moveTo(x,y+(y<200?22:-22));c.lineTo(x,y);
      c.lineTo(x+(x<300?27:-27),y);c.stroke();
    }
    // Clear the left captions and the eye in the upper right on narrow screens.
    c.fillStyle='#09211edd';c.fillRect(550,110,194,30);
    c.fillStyle='#fc8965';c.fillRect(560,120,10,10);
    lettering(c,'CAM 03    WEST HALL',655,125,15,'#edfff7',155);
  });
  const card=face(texture,1,1,0,0,0,true);
  card.renderOrder=10000;card.material.depthWrite=card.material.depthTest=false;
  scene.add(card);
  return {
    show(camera:PerspectiveCamera){
      const depth=camera.near*2,h=2*depth*Math.tan(camera.fov*Math.PI/360)/camera.zoom;
      card.position.copy(camera.position);card.quaternion.copy(camera.quaternion);
      card.translateZ(-depth);card.scale.set(h*camera.aspect,h,1);card.visible=true;
    },
    hide(){card.visible=false;},
    dispose(){scene.remove(card);card.geometry.dispose();card.material.dispose();texture.dispose();},
  };
}

// One batch for two cushion impressions and their softer shadows on the tiles.
function contacts(root:Group){
  const map=print(96,96,c=>{
    const shade=c.createRadialGradient(48,48,0,48,48,48);
    shade.addColorStop(0,'#1c100dbc');shade.addColorStop(.55,'#1c100d61');shade.addColorStop(1,'#1c100d00');
    c.fillStyle=shade;c.fillRect(0,0,96,96);
  }).texture;
  const material=new MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const shadows=new InstancedMesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),material,4);
  shadows.frustumCulled=false;root.add(shadows);
  const pose=new Object3D();
  function place(i:number,{position:[x,z],stand}:Seat){
    const weight=Math.max(.001,1-stand);
    pose.position.set(x-root.position.x,.600,benchFront-.16);
    pose.scale.set(.99*weight,1,.31*weight);pose.updateMatrix();shadows.setMatrixAt(i,pose.matrix);
    pose.position.set(x-root.position.x,.004,z-root.position.z+.14);
    pose.scale.set(.88+.24*stand,1,.48+.24*stand);pose.updateMatrix();shadows.setMatrixAt(i+2,pose.matrix);
  }
  return (visitor:Seat,officer:Seat)=>{
    place(0,visitor);place(1,officer);shadows.instanceMatrix.needsUpdate=true;
  };
}

// The booth volume is a close-up of the existing west security room. The
// separate camera layer keeps the public floor live for the monitor lenses.
function office(){
  const root=new Group();root.name='West security office';root.position.set(-12,0,14.1);
  const forms:[number,number,number,number,number,number,number][]=[];
  const box=(color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>forms.push([color,x,y,z,w,h,d]);
  const teal=0x204242,brass=0xdbaf70,ink=0x13242a,steel=0x76948d,light=0xf2fff4;
  // Porcelain wall panels, high window strips and fluorescent troffers.
  box(ink,0,1.85,-.88,11,3.7,.14);
  for(let i=-7;i<=7;i++)for(let j=0;j<6;j++){
    const y=.31+.602*j,x=.67*i;
    box(j<2?teal:(i+j)%2?0x9ab9ad:0xa2bfb4,x,y,-.79,.664,.596,.07);
  }
  for(const x of [-4.03,4.03])box(teal,x,1.89,2.03,.13,3.79,5.9);
  box(ink,0,.10,-.72,8,.20,.09);box(brass,0,1.22,-.722,8,.032,.075);
  box(steel,0,3.66,1.87,8,.12,5.6);
  for(const x of [-2.51,0,2.51]){
    box(teal,x,3.29,-.62,2.32,.29,.28);box(steel,x,3.17,-.55,2.36,.24,.34);
    box(light,x,3.12,-.38,2.14,.085,.065);box(0xe5fff6,x,3.03,-.45,2.08,.038,.19);
  }
  // A padded bench with narrow vertical channels and brass piping.
  const cushion=benchFront-.365;
  for(const x of [-1.61,0,1.61]){
    box(ink,x,.19,cushion-.08,.17,.38,.73);box(steel,x,.045,cushion-.08,.24,.09,.82);
  }
  box(teal,0,.405,cushion-.14,3.89,.18,.92);box(brass,0,.42,cushion+.326,3.87,.036,.016);
  box(0x682e33,0,.95,cushion-.50,3.83,.96,.20);box(brass,0,1.45,cushion-.50,3.88,.045,.24);
  for(let i=-8;i<=8;i++){
    const x=.22*i;
    box(i%2?0x8e3a39:0x963f3c,x,.98,cushion-.354,.208,.836,.12);
    box(0xa74c42,x,.542,cushion,.214,.111,.73);
    box(brass,x,1.327,cushion-.284,.022,.024,.014);
  }
  // Door and fluted trim on the same side as the actual lobby exit.
  box(ink,2.79,1.32,-.628,1.67,2.64,.23);box(teal,2.79,1.287,-.49,1.54,2.574,.09);
  box(brass,2.79,1.615,-.437,1.03,1.06,.035);box(0xe4d8ab,2.79,1.615,-.411,.98,1,.036);
  for(let i=0;i<7;i++)box(steel,2.79,1.215+i*.132,-.388,1.04,.038,.041);
  box(brass,2.79,.93,-.397,1.35,.084,.087);box(steel,2.79,.18,-.43,1.37,.30,.058);
  const exit=print(320,80,c=>{c.fillStyle='#155446';c.fillRect(0,0,320,80);lettering(c,'EXIT  →',160,42,56,'#fff9ce');});
  root.add(face(exit.texture,1.25,.28,2.79,2.34,-.42));

  // Monitors sit in real deep bezels above the metal filing drawers.
  for(const x of [-3.16,-1.77]){
    box(ink,x,1.937,-.59,1.34,.89,.33);box(steel,x,1.94,-.39,1.30,.83,.09);
    box(ink,x,1.946,-.332,1.25,.764,.055);
    box(0x77ffd4,x+.524,1.599,-.294,.059,.026,.017);
  }
  box(teal,-2.91,.626,-.12,1.68,1.25,.96);box(ink,-2.91,1.237,-.11,1.76,.112,1.04);
  for(let i=0;i<3;i++){
    box(steel,-2.91,.25+i*.373,.366,1.56,.342,.042);
    box(ink,-2.91,.30+i*.373,.433,.46,.05,.081);
  }
  const floor=print(768,512,c=>{
    c.fillStyle='#657f7b';c.fillRect(0,0,768,512);
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      c.fillStyle=(i+j)%2?'#849992':'#91a5a0';c.fillRect(64*i+1,64*j+1,62,62);
    }
    const pool=c.createRadialGradient(384,78,4,384,78,365);
    pool.addColorStop(0,'#122023d0');pool.addColorStop(1,'#162a3600');
    c.fillStyle=pool;c.fillRect(0,0,768,512);
    for(const x of [203,220,546,563]){c.fillStyle='#efffff38';c.fillRect(x,181,6,305);}
  });
  const tiles=face(floor.texture,8.2,5.47,0,0,1.93);tiles.rotation.x=-Math.PI/2;root.add(tiles);
  const geometry=new BoxGeometry(),normals=geometry.attributes.normal!;
  const colors:number[]=[];
  for(let i=0;i<normals.count;i++){
    const k=.82+.16*normals.getY(i)-.2*Math.abs(normals.getX(i));
    colors.push(k*.96,k,k*.98);
  }
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  const batch=new InstancedMesh(geometry,new MeshBasicMaterial({vertexColors:true}),forms.length),pose=new Object3D();
  forms.forEach(([color,x,y,z,w,h,d],i)=>{
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.updateMatrix();
    batch.setMatrixAt(i,pose.matrix);batch.setColorAt(i,new Color(color));
  });
  root.add(batch);
  const clock=print(384,384,c=>paintClock(c,0));
  root.add(face(clock.texture,1.28,1.28,0,2.28,-.535,true));
  // Folded front page. The actor's bound paper and paws hold the spread.
  const gazette=print(384,240,c=>{
    c.fillStyle='#f3ecd1';c.fillRect(0,0,384,240);
    lettering(c,'Capy Gazette',192,41,47,'#20383b');
    c.fillStyle='#60453b';c.fillRect(18,70,348,7);c.fillRect(194,75,3,154);
    c.fillStyle='#548079';c.fillRect(215,91,147,68);
    for(let i=0;i<10;i++){
      c.fillStyle='#615d50';c.fillRect(21,90+i*14,i%3?159:122,6);
      if(i>=6)c.fillRect(214,90+i*14,i%2?129:149,6);
    }
  });
  const paper=face(gazette.texture,.7,.43,.87,1.12,.865);paper.rotation.x=.22;root.add(paper);
  return {root,clock,paper,shade:contacts(root)};
}

function screen(root:Group,x:number,at:[number,number,number],aim:[number,number,number]){
  const lens=new PerspectiveCamera(51,16/9,.1,29);
  lens.position.set(...at);lens.lookAt(...aim);lens.updateMatrixWorld();
  const target=new WebGLRenderTarget(224,126);
  root.add(face(target.texture,1.173,.66,x,1.96,-.294));
  return {lens,target};
}

export function securityRoom(scene:Scene,renderer:WebGLRenderer) {
  const {root,clock,paper,shade}=office();
  const feeds=[screen(root,-3.16,[-1,3.64,12.61],[-4.2,1.08,9.17]),
    screen(root,-1.77,[.32,3.27,20.78],[-4.32,1.34,16.81])];
  root.traverse(o=>o.layers.set(roomLayer));scene.add(root);
  let last=-1,next=0,seconds=-1,due=false;
  const stats={feedFrames:0,feedCalls:0,feedTriangles:0,secondsLeft:0};
  return {stats,
    prepare(ticks:number,remaining:number,reduced:boolean,releasing:boolean,visitor:Seat,officer:Seat) {
      const left=clockSeconds(remaining);
      if(left!==seconds){paintClock(clock.ctx,left);clock.texture.needsUpdate=true;seconds=left;}
      paper.visible=!releasing;
      paper.rotation.y=reduced?0:.038*Math.sin(ticks*.053);
      shade(visitor,officer);
      stats.secondsLeft=left;stats.feedCalls=stats.feedTriangles=0;
      // Stagger actual floor views so only one camera can issue extra draws.
      due=stats.feedFrames<2 || ticks<last || ticks-last>=(reduced?15:4);
      if(due){next=1-next;last=ticks;}
      return feeds[next]!.lens;
    },
    renderFeed(){
      if(!due)return;
      due=false;
      const previous=renderer.getRenderTarget(),{target,lens}=feeds[next]!,info=renderer.info;
      const calls=info.autoReset?0:info.render.calls,triangles=info.autoReset?0:info.render.triangles;
      try{
        renderer.setRenderTarget(target);renderer.render(scene,lens);
        stats.feedCalls=info.render.calls-calls;stats.feedTriangles=info.render.triangles-triangles;stats.feedFrames++;
      } finally {renderer.setRenderTarget(previous);}
    },
    dispose(){
      scene.remove(root);
      for(const feed of feeds)feed.target.dispose();
      root.traverse(o=>{
        if(o instanceof Mesh){
          o.geometry.dispose();
          if(o.material.map instanceof CanvasTexture)o.material.map.dispose();
          o.material.dispose();
          if(o instanceof InstancedMesh)o.dispose();
        }
      });
    },
  };
}
