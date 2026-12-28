import { PlayClock } from '../core/clock.ts';

type Canvas=CanvasRenderingContext2D;
type Tones=readonly [shadow:string,mid:string,light:string];
const ink='#261824',cream='#fff1cc',gold='#efb951';
const brass:Tones=['#91572f',gold,'#fff2a4'];
const wine:Tones=['#601d32','#b33244','#f07761'];
const jade:Tones=['#09393a','#197568','#64c9a1'];
const honey:Tones=['#88432a','#c78043','#f5bb6e'];
const looks={
  // Fur, dinner jacket, silk, crown tilt, shoulder width, brow.
  player:[honey,['#a47759','#ead2a1','#fff6d7'],jade,0,.98,1],
  mudslide:[['#79422f','#ae7250','#e7a772'],['#0a342e','#176353','#429778'],brass,-.08,1.07,-1],
  pinstripe:[honey,['#251c39','#453865','#7c6499'],wine,.11,.96,5],
  knuckles:[['#532b27','#89442b','#c97a42'],['#1e1923','#423341','#725464'],brass,-.04,1.12,8],
  lefty:[['#a85f33','#e79c4a','#ffcf7b'],['#4e192e','#8d223f','#c44d51'],brass,.13,.94,3],
  accountant:[honey,['#172630','#354758','#5d7787'],jade,-.03,.97,2],
} as const;
export type PortraitActor=keyof typeof looks;
export type PortraitAction='idle'|'think'|'bet'|'bluff'|'fold'|'hit'|'knockout'|'victory'|'tell';
const size=256;
const loop=(a:PortraitAction)=>a==='idle'||a==='think'||a==='tell';
export function portraitFrame(action:PortraitAction,ticks:number,reduced=false){
  if(reduced)return action==='idle'?0:action==='fold'||action==='knockout'?11:6;
  const frame=Math.floor(Math.max(0,ticks)*12/PlayClock.hz);
  return loop(action)?frame%24:Math.min(11,frame);
}
const ease=(f:number)=>{const t=Math.max(0,Math.min(1,f));return t*t*(3-2*t);};

// All coordinates are original, in a right-facing 256-square cel. Three
// flat facets per material keep the silhouettes readable at thumbnail size.
export function paintPortrait(c:Canvas,id:PortraitActor,action:PortraitAction,f:number){
  const [fur,coat,silk,tilt,width,brow]=looks[id];
  const [shade,base,lit]=fur,[night,suit,satin]=coat;
  const player=id==='player',pin=id==='pinstripe',knuckles=id==='knuckles',lefty=id==='lefty';
  const mud=id==='mudslide',books=id==='accountant';
  const tell=action==='tell',rest=action==='idle'||tell,think=action==='think';
  const cycle=f*Math.PI/12,breath=loop(action)?Math.sin(cycle):0;
  const lift=ease(f/5),accent=lift*(1-ease((f-9)/6));
  const signal=tell?.4+.6*accent:0,beat=tell?Math.sin(f*Math.PI/2)*signal:0;
  const fold=action==='fold'?ease(f/8):0,slump=action==='knockout'?ease(f/10):0;
  const hit=action==='hit'?ease(f/3)*(1-ease((f-5)/6)):0;
  const win=action==='victory'?lift:0,bet=action==='bet'?lift:0,bluff=action==='bluff'?lift:0;
  const study=think?.86+.14*breath:0;
  const dip=35*slump+11*fold-7*win+2*breath;
  const twitch=lefty?beat:0;
  function path(a:number[]){
    c.beginPath();c.moveTo(a[0]!,a[1]!);
    for(let i=2;i<a.length;i+=2)c.lineTo(a[i]!,a[i+1]!);
  }
  function p(color:string,...a:number[]){path(a);c.closePath();c.fillStyle=color;c.fill();}
  function l(color:string,w:number,...a:number[]){path(a);c.lineWidth=w;c.strokeStyle=color;c.stroke();}
  function o(color:string,x:number,y:number,rx:number,ry=rx,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  function spark(x:number,y:number,r:number){
    p(cream,x-r,y,x-2,y-2,x,y-r*1.35,x+2,y-2,x+r,y,x+2,y+2,x,y+r*1.35,x-2,y+2);
  }
  function chip(x:number,y:number,r:number,tone:Tones){
    o(ink,x,y+2,r+2);o(tone[0],x,y,r);o(tone[1],x,y-2,r);
    for(let i=0;i<8;i++){
      const a=Math.PI*i/4;
      l(cream,r*.18,x+r*.72*Math.cos(a),y-2+r*.72*Math.sin(a),x+r*.94*Math.cos(a),y-2+r*.94*Math.sin(a));
    }
    o(tone[0],x,y-2,r*.61);o(tone[2],x,y-2,r*.46);o(tone[1],x,y-2,r*.33);
  }
  function backs(x:number,y:number,angle:number){
    // Never read the hand. Both sides always show the same embossed backs.
    for(const side of [-1,1]){
      c.save();c.translate(x+6*side,y);c.rotate(angle+side*.17);
      p(ink,-16,-25,16,-25,16,21,-16,21);
      p(cream,-14,-23,14,-23,14,20,-14,20);
      p(wine[0],-11,-20,11,-20,11,17,-11,17);
      p(wine[1],0,-19,11,-2,0,16,-11,-2);
      p(gold,0,-13,7,-2,0,9,-7,-2);
      p(wine[0],0,-8,4,-2,0,4,-4,-2);
      c.restore();
    }
  }

  c.save();c.lineCap='round';c.lineJoin='round';
  if(!player){c.translate(size,0);c.scale(-1,1);}
  o('#24142573',123,236,103,14);
  // Tailoring. Pinstripe's lines break at the seams and change direction
  // on the lapel. Two lit edges and an asymmetric pocket pick out the silk.
  c.save();c.translate(119,dip*.38);c.scale(width,1);c.translate(-119,0);
  p(ink,28,224,34,174,47,155,86,134,162,132,202,156,218,219,199,239,49,239);
  p(night,32,223,38,175,50,157,86,136,163,136,198,157,213,218,198,236,50,236);
  p(suit,51,158,88,141,146,147,195,157,204,211,180,234,75,234,52,217);
  p(satin,39,178,49,157,88,139,72,161,58,169);
  if(pin)for(let i=0;i<12;i++){
    const x=54+i*12;l('#b0a1b7',1.5,x,160,x+5,228);
  }
  p('#b39b88',92,140,169,139,136,217);
  p(cream,100,145,164,143,136,206);
  p(night,76,146,122,209,65,174,83,169,62,165);
  p(satin,78,142,128,210,74,176,91,170,68,163);
  p(suit,171,144,142,211,187,175,174,170,193,164);
  l(satin,4,174,149,189,163,171,169,184,176,148,207);
  const tie=pin?11*(1-signal):0;
  p(silk[0],126,161,140,161,145+tie,193,136+tie,204,122+tie,193);
  p(silk[1],128,163,136,163,141+tie,192,135+tie,200,125+tie,192);
  l(silk[2],3,129,168,128+tie,190);
  l(gold,4,125+tie,182,141+tie,180);
  p(silk[1],119,152,145,152,137,168,128,168);
  p(silk[2],119,152,145,152,125,158);
  for(const y of [216,230]){o(brass[0],135,y+1,5);o(gold,135,y,4);o(cream,134,y-1,1.5);}
  p(player?jade[1]:cream,67,190,78,177,82,184,92,178,101,190);
  l(night,5,66,192,103,190);
  c.restore();
  // Head pivots independently of the broad shoulders. The capybara's long,
  // squared snout projects well beyond the cheek on the three-quarter side.
  c.save();c.translate(121-15*hit+7*bluff+6*study,dip+141);
  c.rotate(.10*study+.13*slump+.06*fold-.07*hit-.035*win);c.translate(-121,-141);
  o(ink,162,39,16,18);o(lit,162,38,13,15);o(shade,162,36,8,10);
  p(ink,51,77,66,51,105,27,146,28,176,45,193,74,194,113,175,143,143,156,89,150,61,127,49,101);
  p(shade,55,77,69,53,104,30,144,31,174,47,189,74,190,113,173,141,142,153,90,146,64,125,53,100);
  p(base,63,74,87,44,137,33,173,49,188,76,182,106,138,137,95,134,68,115);
  p(lit,72,71,95,46,127,35,158,44,173,65,137,73,113,62);
  p(lit,71,99,85,82,99,104,110,119,87,115);
  p(shade,63,103,79,112,85,125,67,118);
  l(lit,4,60,94,67,104);l(lit,3,78,121,85,128);
  if(player){
    // A swept forelock with a pale glint, clear of both high ears.
    p(shade,74,55,81,30,95,35,102,13,113,27,139,18,150,37,170,53,120,45,93,62);
    p(base,76,53,83,35,96,40,104,20,111,34,137,23,149,40,120,44,95,57);
    p(lit,90,48,108,38,105,25,114,36,134,29,119,44,107,44);
  }else{
    c.save();c.translate(119,56+18*slump);c.rotate(tilt+.11*slump-.10*hit);
    const crown=knuckles?55:47;
    p(ink,-64,-1,-crown,-40,-24,-46,0,-40,28,-46,crown,-39,61,-1);
    p(suit,-59,-3,-crown+3,-37,-25,-43,0,-37,26,-43,crown-2,-36,57,-3);
    p(satin,-crown+3,-37,-25,-43,0,-37,26,-43,8,-28,-23,-31,-38,-18);
    p(night,25,-42,crown-2,-36,57,-3,29,-1,18,-24);
    p(silk[1],-59,-19,5,-13,55,-20,58,-4,5,2,-61,-6);
    l(silk[2],3,-58,-19,5,-13,53,-20);
    if(lefty){p(cream,-44,-15,-59,-34,-53,-42,-45,-36);l(gold,2,-44,-13,-53,-37);}
    o(gold,-36,-10,6);o(cream,-38,-12,2);
    p(ink,-87,-9,-63,-9,12,-2,71,-12,91,-9,84,2,36,12,-17,11,-75,4);
    p(satin,-84,-7,-63,-7,10,1,74,-10,88,-7,65,-1,25,6,-51,2);
    p(suit,-64,-2,27,6,77,-4,41,8,-20,8);
    c.restore();
  }
  const flick=loop(action)&&f>5&&f<9?4:0;
  c.save();c.translate(62,65-flick);c.rotate(-.42-flick*.04);
  o(ink,0,0,17,19);o(lit,0,0,14,16);o(shade,1,2,10,12);
  p('#d77c58',-7,3,-2,-6,6,-5,4,3,-1,9);c.restore();
  const sleepy=slump>.55||hit>.65||win>.6||fold>.7||(loop(action)&&f===20);
  for(const [x,y,k] of [[107,86,1],[173,82,-1]] as const){
    const squint=brow+bluff*4+study*2;
    const r=k===1?9:7;
    if(sleepy)l(ink,5,x-r,y+1,x,y+(win?-3:4),x+r,y);
    else {
      o(shade,x,y+1,r+3,r+3);o(ink,x+1,y,r,r+1);
      o(cream,x+4,y-3,3.3);o('#a46d44',x+1,y+5,2);
    }
    l(shade,7,x-12*k,y-13-squint*.55,x+9*k,y-14+squint*.55);
    l(ink,3,x-11*k,y-14-squint*.55,x+8*k,y-15+squint*.55);
  }
  if(books){
    l(gold,3,71,72,88,85,126,86,159,84,193,82);
    for(const [x,y,w] of [[107,87,20],[175,84,16]] as const){
      o('#77d6c24a',x,y,w,16);c.strokeStyle=gold;c.lineWidth=3;c.stroke();
      l(cream,3,x-w+3,y-3,x-w+9,y-11);
    }
  }
  const noseY=loop(action)&&f===12?-2:0;
  c.translate(0,noseY);
  p(ink,100,119,115,103,140,97,180,94,201,106,203,125,193,142,163,152,129,149,106,137);
  p('#925435',104,119,118,105,145,99,177,97,198,108,199,125,190,140,163,149,130,146,109,135);
  p('#d1935c',105,118,124,104,178,97,195,107,191,130,164,141,126,137,111,130);
  p('#ffcf93',109,117,127,103,178,97,190,104,163,106,141,114,129,128);
  for(const x of [151,183]){
    o('#533124',x,110,8,6,-.26);o(ink,x+2,111,5,4);o('#ffcf93',x-3,108,2);
  }
  for(const [x,y] of [[126,120],[118,125],[132,128],[194,115],[193,123]] as const)o(shade,x,y,1.9);
  l(ink,3,164,116,165,128);
  const corner=win*7+bluff*5-hit*4-slump*5;
  l(ink,3.5,145,130-corner,154,132,165,128,175,131,184,128-corner);
  l(cream,3,115,126,92,123);l(cream,2,114,132,96,135);
  c.restore();
  // Sleeves bend at the elbow. Move props independently of the wrists to
  // give the chip push and the timing of each tell their own silhouettes.
  const crack=knuckles?signal:0,sip=mud?signal:0,tug=pin?signal:0,tap=books?signal:0;
  const a=83+47*study+32*tug+25*crack+39*tap-24*bluff-19*hit-22*win-12*twitch;
  const b=218+13*slump-64*study-48*tug-41*crack-38*tap-38*bluff-49*hit-119*win-24*signal*Number(lefty);
  const x=174+27*bet-28*crack+5*sip+23*hit-8*tap-9*fold;
  const y=215+15*slump-54*sip-39*crack-14*bet-33*hit-18*bluff-10*tap;
  function sleeve(side:number,px:number,py:number){
    const sx=121+side*65*width,sy=177+dip*.38;
    const ex=121+side*77*width,ey=211+dip*.28-18*(win+hit);
    const w=knuckles?42:35;
    l(ink,w+7,sx,sy,ex,ey,px,py);
    l(night,w,sx,sy,ex,ey,px,py);
    l(suit,w-5,sx-2,sy-2,ex-3,ey-4,px-2,py-3);
    l(satin,7,sx-11,sy-6,ex-13,ey-8);
    if(pin)for(const d of [-7,5])l('#ceafce',1.6,sx+d,sy-15,ex+d,ey,px,py+d);
    const angle=Math.atan2(py-ey,px-ex);
    c.save();c.translate(px,py);c.rotate(angle);
    p(cream,-28,-17,-9,-18,-9,18,-27,16);
    l(lefty?gold:satin,4,-27,-17,-26,16);
    o(brass[0],-19,6,5);o(gold,-19,5,4);o(cream,-20,4,1.5);
    c.restore();
  }
  function paw(px:number,py:number,k:number){
    c.save();c.translate(px,py);c.scale(k,1);
    o(ink,-2,2,21,19);o(shade,-3,1,18,16);o(base,-3,-2,17,13);
    for(let i=0;i<4;i++){
      const mx=-13+i*8,my=-6+Math.abs(i-1.5)*3;
      o(shade,mx,my,5.5,10);o(base,mx,my-2,5.5,9);o(lit,mx-1,my-7,4,3);
      o(ink,mx,my+4,2.7,2.3);
    }
    c.restore();
  }
  sleeve(1,x,y);sleeve(-1,a,b);
  if(mud&&rest){
    c.save();c.translate(x+1,y-16);c.rotate(-.24*sip);
    p(ink,-24,-23,23,-23,17,23,-17,23);
    p('#84bbbf',-21,-20,20,-20,14,20,-14,20);
    p('#86422c',-18,-8,18,-8,14,14,-14,14);
    p(gold,-18,-8,18,-8,15,3,-17,6);
    p(cream,-13,-8,-4,-16,4,-9,-4,-2);l(cream,3,-21,-20,20,-20);
    l(cream,3,15,-14,12,9);
    o(gold,18,-20,10);o('#eeba63',18,-20,7);l(cream,2,14,-25,22,-16);
    c.restore();
  }else if(books&&rest){
    c.save();c.translate(x-18,y-12);c.rotate(-.1);
    p(ink,-26,-38,26,-38,26,35,-26,35);
    p(satin,-22,-34,22,-34,22,31,-22,31);
    p(jade[0],-19,-30,19,-30,19,-14,-19,-14);
    l(jade[2],3,-2,-25,13,-25,13,-19,-2,-19,-2,-25);
    for(let i=0;i<9;i++){
      const u=(i%3)*13-13,v=Math.floor(i/3)*12-4;
      l(i===8?gold:cream,6,u-2,v,u+2,v);
    }
    c.restore();
  }else if(action==='fold'){
    backs(162+52*fold,197+25*fold,.19+fold*1.2);
  }else if(action==='bet'||action==='bluff'){
    for(let i=0;i<3;i++)chip(x+16,y-5-i*7,16,i===1?brass:wine);
  }else if(player&&rest)chip(x-6,y-17,18,jade);
  else if(think)backs(x-3,y-25,-.13);
  if(action==='bluff')backs(a+1,b-25,-.13);
  paw(x+(books&&rest?11:0),y,1);paw(a,b+(books?beat*5:0),-1);
  if(books&&tap)l(lit,10,a+5,b-4,a+21,b+8+beat*6);
  if(signal>.38){
    if(knuckles)for(const dx of [-1,1])l(cream,4,127+dx*28,168,127+dx*39,158);
    if(lefty){l(gold,4,24,169+10*twitch,33,155+10*twitch);l(cream,3,35,172,44,160);}
    if(pin)spark(141,185-8*beat,8);
    if(mud)spark(x+26,y-36,8);
    if(books)l(jade[2],4,x-2,y-58,x+6,y-66);
  }
  if(win){
    chip(a,b-26,18,brass);spark(a-25,b-41,win*9);spark(a+19,b-44,win*7);
  }
  if(hit)for(const [u,v] of [[42,67],[30,85],[47,99]] as const){
    const tx=u-10*hit;p('#a2e9e3',tx,v,tx-6,v-10*hit,tx+1,v-13*hit,tx+4,v-9*hit);
  }
  c.restore();
}

// A four-column strip belongs to the visible portrait only. Paint each cel
// on demand and reuse it until the role or clip changes. No hidden decks,
// gameplay state or clocks are consulted by the artist.
export function portrait(canvas:HTMLCanvasElement){
  canvas.width=canvas.height=size;
  const view=canvas.getContext('2d')!;
  const sheet=canvas.ownerDocument.createElement('canvas');
  sheet.width=4*size;sheet.height=6*size;
  const c=sheet.getContext('2d')!,ready=new Set<number>();
  let actor:PortraitActor|undefined,action:PortraitAction|undefined,last=-1;
  return (id:PortraitActor,clip:PortraitAction,elapsedTicks:number,reduced=false)=>{
    const f=portraitFrame(clip,elapsedTicks,reduced);
    if(id!==actor||clip!==action){actor=id;action=clip;last=-1;ready.clear();}
    if(f===last)return;
    const x=(f%4)*size,y=Math.floor(f/4)*size;
    if(!ready.has(f)){
      c.save();c.translate(x,y);c.beginPath();c.rect(0,0,size,size);c.clip();
      c.clearRect(0,0,size,size);paintPortrait(c,id,clip,f);c.restore();ready.add(f);
    }
    view.clearRect(0,0,size,size);view.drawImage(sheet,x,y,size,size,0,0,size,size);last=f;
  };
}
