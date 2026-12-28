import { PlayClock } from '../core/clock.ts';

type Canvas=CanvasRenderingContext2D;
type Paint=string|CanvasGradient;
const tau=2*Math.PI,h=720;
const {sin,cos}=Math;
const dark='#2a1c19',light='#ffe7aa',ivory='#fff3cc',copper='#ae6331';
// Each orbit has its own eccentricity, heading and tail cadence. Positions
// are in a 720-high scene, extended horizontally to fill the window.
const orbits=[
  [.176,.50,.132,218,-.78,.19,.9],
  [.181,.51,.142,217,2.13,.165,1.08],
  [.523,.47,.20,235,1.93,-.136,.72],
  [.66,.45,.19,238,4.81,.14,1.02],
  [.8,.56,.145,163,-.32,-.18,1.21],
] as const;
export function pondPose(aspect:number,ticks:number,reduced=false){
  const frame=reduced?0:Math.floor(Math.max(0,ticks)*12/PlayClock.hz);
  const t=frame/12,w=h*aspect,scale=Math.min(1,w/1150);
  const hat={x:w*.172+scale*7*sin(t*.4),y:366+4*sin(t*1.32),r:scale*149,angle:-.095+.043*sin(t*.63)};
  const fish=orbits.map(([cx,cy,rx,ry,start,speed,size],i)=>{
    const a=start+t*speed,dx=-w*rx*speed*sin(a),dy=ry*speed*cos(a);
    return {x:w*(cx+rx*cos(a)),y:h*cy+ry*sin(a),angle:Math.atan2(dy,dx),
      size:size*scale,wave:t*(3.06+i*.17)+i*1.75};
  });
  return {frame,t,w,hat,fish};
}
type Pose=ReturnType<typeof pondPose>;

function tone(g:CanvasGradient,...colors:string[]){
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
}
function fill(c:Canvas,paint:Paint){c.fillStyle=paint;c.fill();}
function edge(c:Canvas,color:string,width:number){c.strokeStyle=color;c.lineWidth=width;c.stroke();}
function oval(c:Canvas,paint:Paint,x:number,y:number,a:number,b:number){
  c.beginPath();c.ellipse(x,y,a,b,0,0,tau);fill(c,paint);
}
function line(c:Canvas,color:string,width:number,x:number,y:number,u:number,v:number){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);edge(c,color,width);
}
function arc(c:Canvas,color:string,width:number,x:number,y:number,a:number,b:number,start:number,end:number){
  c.beginPath();c.ellipse(x,y,a,b,0,start,end);edge(c,color,width);
}

// Fixed grain and broken rays of reflected light. This plate only needs to
// be repainted when the window changes size.
function water(c:Canvas,w:number){
  let seed=519;
  function grain(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  c.fillStyle=tone(c.createLinearGradient(0,0,0,h),'#774d30','#a67946','#6d4a35','#483528');
  c.fillRect(0,0,w,h);
  c.fillStyle=tone(c.createRadialGradient(w*.25,117,1,w*.25,117,h*.8),'#ffe6a48f','#f7c77a32','#d8b37000');
  c.fillRect(0,0,w,h);
  for(let i=0;i<14;i++){
    const x=w*(grain()-.03);
    c.beginPath();c.moveTo(x,0);c.lineTo(x+w*.09,0);c.lineTo(x-w*.08,h);c.lineTo(x-w*.1,h);
    fill(c,i%2?'#fad28f0b':'#300f110b');
  }
  for(let i=0;i<2000;i++){
    const x=w*grain(),y=h*grain(),d=grain()**4*54+2;
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+d*.46,y+grain()*5-2,x+d,y+grain()*3);
    edge(c,i%3?'#ffecba20':'#220d1531',.6+grain()*2);
  }
  for(let i=0;i<260;i++){
    const y=grain()*h;
    const x=w*(.18+.08*cos(y*.009))+(grain()-.5)*(122+y*.35);
    oval(c,'#fff1be54',x,y,grain()**2*15+2,grain()*1.7+.4);
  }
  for(let i=0;i<14500;i++){
    c.fillStyle=i%2?'#32201528':'#ffe8ae2c';c.fillRect(w*grain(),h*grain(),1.35,1.1);
  }
}
function bead(c:Canvas,x:number,y:number,r:number){
  oval(c,'#1f1712bb',x,y+r*.42,r*1.25,r);
  oval(c,'#ecce87ba',x,y,r,r*.95);
  oval(c,ivory,x-r*.36,y-r*.45,r*.4,r*.28);
}
function pad(c:Canvas,x:number,y:number,r:number,angle:number){
  c.save();c.translate(x,y);c.scale(r/64,r/87);c.rotate(angle);
  function leaf(){
    c.beginPath();c.moveTo(0,0);c.arc(0,0,64,.27,tau-.23);c.closePath();
  }
  c.save();c.translate(sin(angle)*9,cos(angle)*9);leaf();fill(c,'#3115118b');c.restore();
  leaf();fill(c,tone(c.createRadialGradient(-8,-8,5,0,0,64),'#473826','#75613c','#96804a'));
  edge(c,'#d8b56c',1.7);
  for(let i=0;i<13;i++){
    const a=.34+i*.463;
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(37*cos(a+.16),37*sin(a+.16),62*cos(a),62*sin(a));
    edge(c,'#ead18854',1.6);
    line(c,'#332a1c73',1,33*cos(a+.07),33*sin(a+.07),57*cos(a-.13),57*sin(a-.13));
  }
  arc(c,'#ead18c',1.5,0,0,60,60,.38,1.43);
  bead(c,-25,13,5);bead(c,-35,21,2.3);bead(c,12,-38,3.2);c.restore();
}
function lotus(c:Canvas,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r/60,r/78);oval(c,'#3819118f',3,12,59,50);
  for(let tier=0;tier<3;tier++){
    const count=12-tier*2,len=62-tier*13;
    const tint=tone(c.createLinearGradient(0,0,0,-len),'#a95928',tier?'#fff0b6':'#ebbc7a','#fff9df');
    for(let i=0;i<count;i++){
      c.rotate(tau/count);c.beginPath();c.moveTo(0,0);
      c.bezierCurveTo(-18,-11,-19,-len*.62,0,-len);
      c.bezierCurveTo(20,-len*.61,15,-6,0,0);
      fill(c,tint);edge(c,'#91542e95',1.65);
      line(c,'#cc7f4059',1.3,0,0,0,-len*.8);
    }
    c.rotate(.27);
  }
  oval(c,copper,0,0,15,14);
  for(let i=0;i<15;i++){
    c.rotate(tau/15);oval(c,'#ffce6b',0,-14,2,4);
  }
  oval(c,light,0,0,8,7);c.restore();
}
function bank(c:Canvas,w:number){
  // Keep open water in the left third where the bowler will drift.
  const s=Math.min(1,w/1070);
  for(const [x,y,r,a] of [
    [.008,29,108,.35],[.106,36,65,2.2],[.185,-8,64,1.7],[.04,134,57,-.5],
    [-.032,230,74,1.1],[-.034,500,83,5.8],[.018,601,53,-.55],[.005,701,115,3.5],
    [.12,679,78,3.9],[.217,739,85,-.35],[.301,671,55,5.2],[.51,741,116,-1.3],
    [.952,59,100,1.5],[.852,1,75,.46],[.991,173,84,3.55],[1.015,272,47,4.78],
    [.836,697,113,-1.04],[.947,632,75,2.75],[.995,715,86,-1.6],[1,514,54,.45],
  ] as const)pad(c,w*x,y,r*s,a);
  for(const [x,y,r] of [[.079,76,70],[.036,165,29],[.087,642,67],[.278,696,38],
    [.93,87,57],[.893,686,75],[.967,612,38]] as const)lotus(c,w*x,y,r*s);
  c.save();c.scale(w,h);
  c.fillStyle=tone(c.createRadialGradient(.5,.5,.34,.5,.5,.727),'#29110b00','#28151328','#1d0e0cca');
  c.fillRect(0,0,1,1);c.restore();
}

// The tail beats behind the spine, with a smaller counterturn at the head.
// Clipping the copper patches and scale rows to this outline keeps them on
// the fish through the entire swim.
function koi(c:Canvas,fish:Pose['fish'][number],index:number){
  const {x,y,angle,size,wave}=fish;
  c.save();c.translate(x,y);c.rotate(angle+.05*sin(wave));c.scale(size,size);
  const rear=12*sin(wave-.65),mid=4*sin(wave),tail=23*sin(wave-1.53);
  function spine(){
    c.beginPath();c.moveTo(60,0);
    c.bezierCurveTo(58,-24,16,-31,-20,mid-22);
    c.bezierCurveTo(-41,mid-15,-63,rear-8,-77,rear-6);
    c.lineTo(-77,rear+6);
    c.bezierCurveTo(-63,rear+8,-41,mid+15,-20,mid+22);
    c.bezierCurveTo(16,31,58,24,60,0);
  }
  c.save();c.translate(5,13);spine();fill(c,'#24151359');c.restore();
  for(const side of [-1,1]){
    c.save();c.scale(1,side);
    c.beginPath();c.moveTo(-69,rear*side-5);
    c.bezierCurveTo(-90,rear*side+5,-97,tail*side+30,-131,tail*side+28);
    c.quadraticCurveTo(-116,tail*side+9,-111,tail*side-2);c.lineTo(-70,rear*side-6);
    fill(c,'#f4dba5bd');edge(c,'#fff1cb8c',2);
    for(let i=0;i<5;i++)line(c,'#74432f55',1.2,-76,rear*side,-112-i*3,tail*side+3+i*5);
    const beat=sin(wave+side*.4);
    c.beginPath();c.moveTo(29,17);c.quadraticCurveTo(22,42+beat*4,-8,43+beat*6);
    c.lineTo(0,17);fill(c,'#ffe3a4b0');edge(c,'#fff4dd9c',1.5);
    for(let i=0;i<4;i++)line(c,'#91472669',1,21,18,1+i*4,39-i*2+beat*4);
    c.restore();
  }
  const pale=index%2===0;
  spine();fill(c,tone(c.createLinearGradient(0,-26,0,27),
    ...(pale?['#bd864a','#fff3cc','#f6d498','#b48450']:['#712e1d','#f69c48','#cd642b','#76351d'])));
  c.save();c.clip();
  const mark=pale?'#b95525':'#ffdd99';
  oval(c,mark,26,-11,20,17);
  oval(c,mark,15,1,14,12);
  oval(c,mark,-17,mid+14,14,14);
  oval(c,mark,-32,mid+8,13,10);
  oval(c,index%3?'#633722':mark,-55,rear-8,11,16);
  if(pale)oval(c,'#633722',-4,mid-13,11,9);
  for(let i=0;i<8;i++)for(let j=-2;j<=2;j++){
    arc(c,'#89583760',1,-47+i*9,j*9+mid+2*(i%2),5,5,1.8,4.4);
  }
  c.beginPath();c.moveTo(15,0);c.quadraticCurveTo(-10,mid-10,-42,rear*.6);c.lineTo(-15,mid+4);
  fill(c,'#ffe7ad88');
  line(c,'#fff0cebf',2,-35,mid,-2,-4);
  c.restore();
  for(const side of [-1,1]){
    oval(c,dark,44,side*13,4,3.6);oval(c,ivory,45,side*13-1,1.3,1.2);
    c.beginPath();c.moveTo(56,side*7);c.quadraticCurveTo(65,side*13,56,side*23);
    edge(c,'#ebc381',1.4);
  }
  line(c,'#d8a265',2,56,-4,56,4);c.restore();
}

function wake(c:Canvas,x:number,y:number,r:number,t:number){
  for(let n=0;n<3;n++){
    const phase=(t*.36+n/3)%1;
    const radius=(1+phase*.62)*r;
    c.save();c.globalAlpha=.68*(1-phase);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.22+.15*cos(t+i);
      arc(c,'#40261e',2.6,x,y+3,radius,radius*.339,a,a+1.32);
      arc(c,'#ffe7b2',2,x,y,radius,radius*.339,a,a+1.27);
    }
    c.restore();
  }
}

function bowler(c:Canvas,{x,y,r,angle}:Pose['hat']){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(r/150,r/150);
  // A broken reflection where satin and brass meet the water.
  const pool=tone(c.createLinearGradient(0,0,0,113),'#230e0bdc','#3a22179c','#27100900');
  oval(c,pool,4,53,121,62);
  for(let i=0;i<8;i++){
    const j=34+8*i;
    line(c,'#e7b97c5e',3,-85+32*sin(i),j,36+49*cos(i),j-3);
  }
  oval(c,'#241211b5',0,10,152,45);
  oval(c,dark,0,3,148,46);
  oval(c,tone(c.createLinearGradient(0,-44,0,49),'#c38f55','#685040','#2c211c','#180f0e'),0,-3,148,44);
  arc(c,'#cea465',3,0,-2,145,42,.15,3.2);
  arc(c,ivory,3,0,1,148,46,.62,1.74);
  // Domed felt crown, rolled edge, a pleated grosgrain band and bow.
  c.beginPath();c.moveTo(-106,0);c.bezierCurveTo(-103,-76,-85,-120,1,-121);
  c.bezierCurveTo(85,-122,102,-76,106,0);c.quadraticCurveTo(4,45,-106,0);
  fill(c,tone(c.createLinearGradient(-102,-85,91,-27),'#281d18','#6d5141','#36251f','#1e1512','#36251e'));
  edge(c,'#201412',4);
  c.beginPath();c.moveTo(-93,-61);c.bezierCurveTo(-73,-114,-25,-118,23,-115);
  edge(c,'#dbb685',3.4);
  c.beginPath();c.moveTo(-80,-57);c.quadraticCurveTo(-62,-102,-22,-105);
  edge(c,'#fcd58821',7);
  for(let i=0;i<11;i++)arc(c,'#eed3a21a',1.3,-2,-42,99-i*2,75-i*2,3.25,4.38);
  c.beginPath();c.moveTo(-104,-33);c.quadraticCurveTo(0,7,104,-33);
  c.lineTo(106,-2);c.quadraticCurveTo(0,38,-106,-2);c.closePath();
  fill(c,tone(c.createLinearGradient(-110,0,105,0),'#49231c','#a4522c','#603221','#401d18'));
  edge(c,dark,2.7);
  c.beginPath();c.moveTo(-103,-29);c.quadraticCurveTo(0,10,103,-29);edge(c,'#db9850',2);
  for(const side of [-1,1]){
    c.beginPath();c.moveTo(46,-1);c.lineTo(46+side*27,-18);c.lineTo(46+side*24,8);c.closePath();
    fill(c,'#824129');edge(c,dark,3);
  }
  oval(c,dark,45,-5,14,14);oval(c,copper,45,-6,12,12);oval(c,'#efbb65',44,-7,10,10);
  arc(c,ivory,2.5,44,-7,8,8,3.1,4.9);
  oval(c,'#b27936',51,-17,8,3);bead(c,-122,7,5);bead(c,-118,18,2);
  bead(c,96,15,3.2);
  c.restore();
}

// Lay reflections across the fish to keep them just below the surface.
function glints(c:Canvas,w:number,t:number){
  for(let i=0;i<45;i++){
    const x=w*(.5+.47*sin(i*27.9))+9*sin(i+t*.61),y=365+305*cos(i*25.7)+3*sin(i+t);
    const d=7+6*sin(i*.46+t);
    line(c,'#ffe0a952',1.7,x-d,y,x+d,y-1);
    line(c,'#ffe4b699',2.2,x+5,y+4,x+5+d*.36,y+3);
  }
}

/** The Gazette owns its transition and typesetting. This full-bleed picture
 * runs on the supplied play ticks and leaves the middle and right free. */
export function pond(canvas:HTMLCanvasElement){
  const c=canvas.getContext('2d',{alpha:false})!,doc=canvas.ownerDocument;
  const waterline=doc.createElement('canvas'),leaves=doc.createElement('canvas');
  let last=-1;
  return (elapsedTicks:number,reduced=false)=>{
    const x=canvas.clientWidth,y=canvas.clientHeight;
    if(!x||!y)return;
    const dpr=Math.min(doc.defaultView?.devicePixelRatio??1,1.5,1600/x,960/y);
    const width=Math.max(1,Math.round(x*dpr)),height=Math.max(1,Math.round(y*dpr));
    const {frame,t,w,hat,fish}=pondPose(width/height,elapsedTicks,reduced);
    const resized=width!==canvas.width||height!==canvas.height;
    if(!resized&&frame===last)return;
    const scale=height/h;
    if(resized||last<0){
      for(const layer of [canvas,waterline,leaves]){layer.width=width;layer.height=height;}
      const base=waterline.getContext('2d')!,pads=leaves.getContext('2d')!;
      base.scale(scale,scale);pads.scale(scale,scale);
      water(base,w);bank(pads,w);
    }
    c.drawImage(waterline,0,0);
    c.save();c.scale(scale,scale);c.lineCap='round';
    fish.forEach((f,i)=>koi(c,f,i));
    glints(c,w,t);
    wake(c,w*.075,175,25,t+.71);wake(c,w*.82,543,46,t+.09);
    wake(c,hat.x,hat.y+6,hat.r,t);
    bowler(c,hat);c.restore();
    c.drawImage(leaves,0,0);
    last=frame;
  };
}
