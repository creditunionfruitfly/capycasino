import { F, inscription } from './model.mjs';
import { plaque } from './furnishings.mjs';

const {PI,cos,sin}=Math;
const night='enamel/152e35',jade='enamel/116661',honey='neon/ffbd62',gilt='brass/ffe09b';
const sides=[-1,1];
const oval=(m,x,y,z,rx,ry,f,n=20)=>m.face(Array.from({length:n},(_,i)=>[x+rx*cos(2*PI*i/n),y+ry*sin(2*PI*i/n),z]),f);

export function portico(m,block){
  m.box(-7.8,3.45,20.43,.31,.19,8.86,F.dark);
  for(const z of [19.04,24.70]){
    m.drum(-7.8,0,z,.235,.235,.17,.194,.194,8,F.gold);
    m.drum(-7.8,.17,z,.187,.187,2.18,.14,.14,8,night);
    m.drum(-7.8,2.35,z,.22,.22,.14,.21,.21,8,F.gold);
    m.box(-7.8,2.91,z,.26,.95,.31,F.midnight);
    block(-7.8,z,.47,.47);
  }
  // A stepped enamel relief faces into the gallery from the security screen.
  for(let i=-3;i<=3;i++){
    const x=-11.22+i*.53,h=1.91-.21*Math.abs(i);
    m.panel(x,2.19,19.063,.523,h,F.gold);
    m.panel(x,2.19,19.071,.476,h-.051,night);
    m.face([[x-.19,2.19,19.08],[x,2.27-h/2,19.08],[x+.19,2.19,19.08],[x,2.11+h/2,19.08]],i%2?jade:F.trim);
  }
}

// Both windows face the central aisle. The transaction tray is across from the
// guest, the clerk to its right so their face clears the shoulder camera.
export function cage(m,block,light,id,z,w){
  const main=id==='main',half=w/2,theme=main?jade:'enamel/773449';
  m.at(-14.22,0,z,PI/2,()=>{
    m.layeredBoxes(w,[[.43,0,.86,.89,night],[.13,0,.055,.93,F.gold],[.8,0,.086,.94,F.gold],[.93,0,.16,1.04,F.ivory]]);
    m.panel(0,.48,.451,w-.24,.51,F.gold);
    m.panel(0,.48,.458,w-.30,.455,theme);
    m.box(0,1.24,-1.395,w,1.87,.065,night);
    for(const x of [-.41,1.51])m.panel(x,1.65,-1.35,.035,.92,F.gold);
    m.box(0,2.17,-.49,w,.105,1.73,F.gold);
    m.box(0,2.23,-.49,w-.09,.044,1.7,honey);
    plaque(m,main?'CASHIER':'VIP CASHIER',0,2.63,.19,w-.08);
    m.box(0,3.06,.19,w-.16,.06,.28,F.gold);
    m.box(0,3.145,.15,w*.79,.12,.23,theme);
    m.box(0,3.24,.14,w*.58,.07,.19,F.gold);
    for(const s of sides){
      const x=s*(half-.085);
      m.box(x,1.09,-.71,.155,2.16,1.19,F.dark);
      m.box(x,1.57,.06,.15,1.17,.43,theme);
      m.rod([x,1.01,.29],[x,2.14,.29],.052,gilt,8);
      m.rod([x*.91,1.01,.20],[x*.91,2.12,.20],.029,F.gold,6);
      const center=s*(half-.63);
      m.face([[center-.24,.48,.47],[center,.27,.47],[center+.24,.48,.47],[center,.69,.47]],F.gold);
      m.face([[center-.16,.48,.48],[center,.35,.48],[center+.16,.48,.48],[center,.61,.48]],night);
      if(main)for(let i=-1;i<2;i++)m.panel(1.79*s,2.63+.077*i,.32,.47-.09*Math.abs(i),.018,gilt);
    }
    // Brass grille flanks an unobstructed teller window.
    if(!main)m.at(-half,1.565,-.71,-PI/2,()=>{
      m.panel(0,0,0,1.02,.92,F.gold);m.panel(0,0,.009,.97,.87,night);
      inscription(m,'VIP',0,0,.018,.212,gilt);
      for(const s of sides)m.panel(0,.235*s,.018,.71,.02,theme);
    });
    for(let x=-half+.43;x<-.22;x+=.25)m.rod([x,1.012,.21],[x,2.125,.21],.025,F.gold,6);
    m.box(0,1.021,.311,.72,.021,.276,F.gold);
    m.box(0,1.038,.311,.63,.015,.222,night);
    for(const x of [-.92,-.73,-.54])m.drum(x,1.012,.32,.075,.075,.12-.15*(x+.92),.075,.075,8,x===-.73?F.berry:F.gold);
  });
  // Include the returns to the back wall, keeping guests out of the staff side.
  block(-14.85,z,2.30,w);
  light(-13.13,2.37,z-.41,main?0xffedb9:0xffc684,1.68,5.42);
  return {id,label:main?'Cashier Cage':'VIP Cashier',position:[-12.7,z],target:[-15.18,1.45,z]};
}

// Painted, backlit landscape behind the spring. Layer the shore, foothills and
// moon on the wall itself to leave the entire circumference of the bath free.
function moonGarden(m){
  m.at(-4.26,0,-30.45,-PI/2,()=>{
    m.box(0,2.28,0,5.98,4.04,.112,F.gold);
    m.panel(0,2.28,.063,5.86,3.92,night);
    const point=(x,y,d)=>[x,y,d];
    for(const [r,z,f] of [[1.35,.08,F.trim],[1.31,.09,'enamel/c2593f'],[1.15,.10,honey]]){
      oval(m,.28,2.73,z,r,r,f,40);
    }
    for(const [row,f] of ['enamel/7ab6aa',jade,night].entries()){
      const profile=[[-2.93,1.95],[-2.56,2.36],[-2.34,2.28],[-1,2.91],[-.67,2.47],[.1,1.96],[.84,2.44],[1.55,2.11],[2.18,2.6],[2.93,2.11]];
      const level=(i,foot=false)=>{
        const [x,y]=profile[row%2?profile.length-1-i:i];
        return point(row%2?-x:x,foot?.41:y-row*(.51+.17*cos(i*1.1)),.115+.01*row);
      };
      for(let i=0;i<profile.length-1;i++)m.face([level(i,true),level(i+1,true),level(i+1),level(i)],f);
    }
    for(let i=0;i<8;i++)m.panel(.28+.14*sin(i*1.7),1.21-i*.09,.155,1.14-.115*i,.031,i%3?F.gold:honey);
  });
}

export function salonGarden(m,light,block){
  // The entrance looks towards the back of the private machine.
  m.panel(-6.55,1.15,-11.747,1.17,1.79,F.gold);
  m.panel(-6.55,1.15,-11.74,1.10,1.72,night);
  inscription(m,'VIP',-6.55,1.6,-11.72,.246,F.bright);
  for(let i=-3;i<=3;i++)m.rod([-6.55,.51,-11.72],[-6.55+i*.146,1.35-.085*Math.abs(i),-11.72],.024,i%2?F.gold:jade);
  m.box(-10,5.74,-30,12,.16,8,night);
  m.box(-10,5.07,-25.9,12,1.36,.28,F.dark);
  m.box(-10,4.39,-25.9,12,.10,.31,F.gold);
  m.box(-10,4.32,-25.9,12,.045,.27,honey);
  for(const x of [-15.47,-10.15,-4.5]){
    m.box(x,5.55,-30,.21,.21,8,F.trim);
    m.box(x,5.43,-30,.09,.04,8,honey);
  }
  moonGarden(m);
  block(-4.32,-30.45,.24,5.98);
  plaque(m,'PRIVATE SPRING',-8,3.74,-33.22,4.95);
  for(const x of [-10,-6])m.rod([x,4.1,-33.22],[x,5.67,-33.22],.027,F.gold);
  // A cut-stone collar protects the carpet at the threshold.
  for(let i=0;i<48;i++){
    const at=(n,r)=>[-7.4+(2.14+r)*cos(n*PI/24),.011,-30.7-(1.92+r)*sin(n*PI/24)];
    m.face([at(i,.05),at(i,.39),at(i+1,.39),at(i+1,.05)],i%2?jade:night);
    m.face([at(i,.39),at(i,.44),at(i+1,.44),at(i+1,.39)],F.gold);
  }
  for(const [x,z,w,d] of [[-13.15,-30.2,5.7,.1],[-10.25,-28.1,.1,4.3],[-7.1,-26,6.2,.1]])m.box(x,.006,z,w,.012,d,F.gold);
  light(-12.5,3.34,-22.1,0xffc681,1.44,6.6);
  light(-6.2,2.41,-24.5,0xffcc9a,1.23,5.1);
  light(-12.6,3.36,-27.65,0xffba77,1.59,6.7);
  light(-6.42,3.11,-30.55,0xffbb6e,1.28,6.7);
}

// The high relief is in the optional desktop batches. All lettering, rails,
// windows, room divisions and the mountain scene remain on the base floor.
function windowGilt(m,w,cameo){
  const half=w/2,c=w>4?.74:.66,k=w>4?1:.79;
  // A stamped crest framed by the stepped rays of the brass grille.
  for(let i=-6;i<=6;i++){
    const h=.17+.4*(1-Math.abs(i)/7);
    m.box(i*.154,3.21+h/2,.115,.142,h,.15,i%2?F.trim:jade);
    m.box(i*.154,3.21+h/2,.208,.031,h,.025,i%3?gilt:honey);
  }
  m.at(0,3.44,.24,0,()=>cameo(m,.50));
  for(const s of sides){
    m.box(c+k*.925*s,1.29,.31,.11*k,.56,.055,F.trim);
    m.box(c+k*.861*s,1.294,.31,.028*k,.554,.031,honey);
    for(const i of [0,1,2]){
      const x=s*(half-.15-i*.057),height=1.14-.083*i;
      m.rod([x,1.016,.392],[x,1.016+height,.392],.027,i===1?honey:gilt,6);
    }
    for(let i=0;i<4;i++){
      const x=s*(half-.99-.091*i);
      m.panel(x,.48,.474,.032,.36-.05*i,gilt);
    }
  }
  // Tiny brass safe-deposit doors behind the closed half of the cage.
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const dw=(half-.55)/4,x=-half+.1+dw*(i+.5),y=1.18+j*.30;
    m.panel(x,y,-1.346,dw-.024,.282,F.trim);
    m.panel(x,y,-1.336,dw-.05,.253,night);
    m.panel(x,y,-1.316,.066,.037,gilt);
  }
  for(let i=0;i<20;i++){
    const arch=(j,r)=>[c+k*r*cos(j*PI/20),1.57+.515*r*sin(j*PI/20),.31];
    m.face([arch(i,.87),arch(i,.98),arch(i+1,.98),arch(i+1,.87)],i%2?F.trim:gilt);
    m.rod(arch(i,.861),arch(i+1,.861),.016,honey);
  }
  // Seal, nib, and a little clip board on the open side of the tray.
  m.box(.94,1.022,.212,.413,.018,.366,night);
  m.box(.94,1.036,.221,.337,.01,.309,'enamel/f6dbb1');
  for(let i=0;i<4;i++)m.box(.94,1.044,.166+.036*i,.246,.005,.008,night);
  m.box(.94,1.046,.071,.183,.011,.052,F.gold);
  m.rod([1.18,1.035,.11],[1.34,1.035,.39],.014,gilt,8);
}

// Concentric hanging shades drape the quiet end of the salon in amber light.
function lantern(m,x,z,y,ceiling){
  m.at(x,y,z,0,()=>{
    m.rod([0,.54,0],[0,ceiling-y,0],.029,F.gold);
    m.drum(0,.16,0,.23,.23,.46,.18,.18,12,honey);
    for(const [r,h] of [[.15,.06],[.36,.17],[.35,.58],[.22,.67]])m.drum(0,h,0,r,r,.038,r+.024,r+.024,12,gilt);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      const at=(r,h)=>[r*cos(a),h,r*sin(a)];
      m.rod(at(.18,.08),at(.37,.19),.014,F.gold);
      m.rod(at(.37,.19),at(.34,.61),.016,i%2?jade:F.gold);
      m.rod(at(.34,.61),at(.16,.69),.016,F.gold);
    }
  });
}

function tiles(m,x,z,rx,rz,n){
  const p=(i,r,y=.017)=>[x+(rx+r)*cos(i*2*PI/n),y,z-(rz+r)*sin(i*2*PI/n)];
  for(let i=0;i<n;i++){
    m.face([p(i,0),p(i,.13),p(i+1,.13),p(i+1,0)],i%2?jade:night);
    m.face([p(i,.13),p(i,.17),p(i+1,.17),p(i+1,.13)],F.gold);
    m.face([p(i,.065,.021),p(i+.5,.117,.021),p(i+1,.065,.021),p(i+.5,.013,.021)],gilt);
  }
}

export function concourseGilt(m,cashiers,cameo){
  for(const {id,position:[,z]} of cashiers)m.at(-14.22,0,z,PI/2,()=>windowGilt(m,id==='main'?4.7:3.5,cameo));
  for(const s of sides){
    const z=21.87+s*2.61;
    for(const d of sides)m.rod([-7.8+.185*d,.15,z+.22*s],[-7.8+.14*d,2.36,z+.22*s],.017,gilt,8);
    m.box(-9.42,.015,z,8.36,.01,.12,night);
    for(let i=0;i<20;i++){
      const x=-13.43+i*.408;
      m.face([[x-.14,.024,z],[x,.024,z+.051],[x+.14,.024,z],[x,.024,z-.051]],gilt);
    }
    // Keep these voussoirs on the soffit, above even the tall guests.
    for(let i=0;i<16;i++){
      const p=(j,h,d)=>[-7.8+d,2.38+h+.94*cos(j*PI/32),21.87+s*(1.34+1.49*sin(j*PI/32))];
      for(const d of sides){
        m.rod(p(i,.024,.19*d),p(i+1,.024,.19*d),.034,gilt);
        m.rod(p(i,.12,.19*d),p(i+1,.12,.19*d),.016,honey);
      }
      const poly=[p(i,0,-.19),p(i,0,.19),p(i+1,0,.19),p(i+1,0,-.19)];
      m.face(s>0?poly:poly.reverse(),i%2?F.trim:jade);
    }
  }
  // Keep lamp drops away from the sight lines to the window and the posted games.
  for(const [x,z,y,top] of [[-11.2,20.16,3.53,7],[-11.2,23.58,3.53,7],[-6.08,-24.46,2.85,8.01],
    [-12.5,-22.1,3.31,6.8],[-12.6,-27.65,3.31,5.65],[-5.04,-32.46,2.35,5.65],[-5.04,-28.44,2.35,5.65]])lantern(m,x,z,y,top);
  tiles(m,-6.1,-24.48,1.42,.84,40);
  tiles(m,-7.4,-30.7,2.24,2.02,64);
  // Faceted rays and fine reeds catch the orange rim of the moon.
  m.at(-4.26,0,-30.45,-PI/2,()=>{
    for(const [x,y,r] of [[-2.43,3.58,.12],[-2.03,3.22,.052],[-1.74,3.81,.073],[2.36,3.7,.092],[2.64,3.13,.054]])
      m.face([[x-r,y,.078],[x,y-r*1.52,.078],[x+r,y,.078],[x,y+r*1.52,.078]],gilt);
    for(let i=0;i<32;i++){
      const t=i*PI/32;
      const ray=(r,a)=>[.28+r*cos(a),2.73+r*sin(a),.079];
      m.face([ray(1.37,t),ray(i%2?1.45:1.52,t+.049),ray(1.37,t+.098)],F.gold);
    }
    for(const s of sides)for(let i=0;i<11;i++){
      const x=s*(2.77-.079*i),h=.86+.86*(1+sin(i*1.63+s))/2;
      const d=.165+i*.003,tip=[x-s*.11,h,d];
      m.rod([x,.40,d],tip,.009,gilt);
      const leaf=[[x-s*.065,h-.28,d],[x+.075*s,h+.091,d],[x-s*.073,h-.125,d]];
      m.face(s>0?leaf:leaf.reverse(),i%2?jade:F.trim);
    }
  });
  // Hinged, gem-set panels bridge the roof change at the private spring.
  for(let i=-6;i<=6;i++)for(const s of sides){
    const x=-10+.88*i;
    m.at(x,5.04,-25.9+s*.16,s>0?0:PI,()=>{
      m.panel(0,0,0,.836,1.12,night);
      m.face([[-.4,0,.02],[0,-.53,.02],[.4,0,.02],[0,.53,.02]],F.gold);
      m.face([[-.35,0,.03],[0,-.45,.03],[.35,0,.03],[0,.45,.03]],i%2?jade:'enamel/773449');
      m.face([[-.07,0,.04],[0,-.31,.04],[.07,0,.04],[0,.31,.04]],gilt);
    });
  }
}
