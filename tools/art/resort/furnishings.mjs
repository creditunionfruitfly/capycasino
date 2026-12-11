import { F, inscription } from './model.mjs';
import { startStation } from './stations.mjs';

export function stool(m,x,z,swatch=F.berry) {
  m.drum(x,.015,z,.31,.30,.07,.25,.24,8,F.trim);
  m.drum(x,.085,z,.085,.085,.39,.095,.095,8,F.gold);
  m.drum(x,.475,z,.26,.25,.12,.32,.30,10,swatch);
  m.drum(x,.595,z,.32,.30,.035,.285,.265,10,swatch);
}
export function chair(m,x,z,yaw) {
  m.at(x,0,z,yaw,()=>{
    stool(m,0,0);
    for(const s of [-1,1])m.rod([s*.22,.52,-.2],[s*.26,1.05,-.34],.027,F.gold,6);
    m.box(0,.94,-.32,.63,.29,.11,F.berry);
    m.box(0,1.095,-.32,.62,.025,.13,F.gold);
  });
}

export function slot(m,x,style,family='video') {
  const shade=[F.wine,F.turquoise,F.midnight,F.wood][style%4];
  let station;
  m.at(x,0,0,0,()=>{
    const terminal=family==='terminal';
    if(!terminal) station=startStation(m,'cabinet',[0,1.58,.31]);
    const seatAt=(z,swatch)=>{station.seat(0,z,Math.PI);stool(m,0,z,swatch);};
    if(terminal){
      m.drum(0,.03,0,.47,.42,.65,.30,.30,8,F.midnight);
      station=startStation(m,'terminal',[0,1.09,.045]);
      m.box(0,.74,0,1.16,.26,.72,shade);
      m.face([[-.58,.86,.41],[.58,.86,.41],[.58,1.30,-.32],[-.58,1.30,-.32]],F.gold);
      m.face([[-.52,.895,.374],[.52,.895,.374],[.52,1.28,-.27],[-.52,1.28,-.27]],F.turquoise);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++){
        const z=.28-j*.18,y=.97+j*.11;
        m.face([[-.45+i*.22,y,z],[-.28+i*.22,y,z],[-.28+i*.22,y+.063,z-.10],[-.45+i*.22,y+.063,z-.10]],(i+j)%2?F.wine:F.midnight);
      }
      seatAt(.98,'leather/357270');
      return;
    }
    // Cabinet cross-section includes the kick plate, angled deck and monitor surround.
    const profile=[[-.38,.04],[.42,.04],[.46,.86],[.63,.99],[.58,1.11],[.29,1.19],[.23,1.93],[.14,2.13],[-.39,2.13]];
    const side=(w)=>profile.map(([z,y])=>[w,y,z]);
    m.face(side(.65).reverse(),shade);m.face(side(-.65),shade);
    for(let i=0;i<profile.length;i++){
      const j=(i+1)%profile.length;
      m.face([side(-.65)[i],side(.65)[i],side(.65)[j],side(-.65)[j]],i===3?F.gold:shade);
    }
    m.box(0,.32,.444,1.13,.38,.04,F.midnight);
    for(const s of [-1,1]){
      m.rod([s*.62,1.15,.30],[s*.62,1.98,.23],.028,F.gold);
      m.rod([s*.58,1.23,.32],[s*.58,1.9,.26],.018,[F.red,F.celadon,F.bright][style%3]);
    }
    const rect=(w,low,high,z1,z2,mat)=>{
      m.face([[-w,low,z1],[w,low,z1],[w,high,z2],[-w,high,z2]],mat,[[0,0],[1,0],[1,1],[0,1]]);
    };
    rect(.54,1.21,1.94,.307,.251,F.midnight);rect(.495,1.26,1.89,.307,.26,'screen');
    if(family==='stepper'){
      for(let i=0;i<3;i++){
        const dx=(i-1)*.297;
        for(let j=0;j<5;j++){
          const h=1.31+j*.106,curve=.34+.043*Math.sin(j*Math.PI/5),next=.34+.043*Math.sin((j+1)*Math.PI/5);
          m.face([[dx-.137,h,curve],[dx+.137,h,curve],[dx+.137,h+.106,next],[dx-.137,h+.106,next]],j===0||j===4?'enamel/cbae84':'enamel/fff1c8');
        }
        inscription(m,['7','Y','7','L','2'][(i+style)%5],dx,1.575,.397,.18,style%2?F.wine:F.turquoise);
      }
      m.rod([.68,.97,.03],[.78,1.45,.08],.027,'chrome/eadacb',6);
      m.drum(.78,1.44,.08,.064,.064,.095,.068,.068,7,F.wine);
    }
    if(family==='poker'){
      m.panel(0,1.585,.321,1,.52,F.turquoise);
      for(let i=0;i<5;i++)m.panel((i-2)*.177,1.58,.332,.15,.245,'cards');
      inscription(m,'DRAW',0,1.366,.34,.085,F.bright);
    }
    if(family==='link'){
      m.box(0,2.26,.01,.96,.32,.24,F.midnight);
      m.panel(0,2.27,.137,.85,.21,F.turquoise);
      inscription(m,'LILY',0,2.27,.145,.145,F.bright);
    }
    m.box(0,2.08,.15,1.31,.22,.19,F.trim);
    m.panel(0,2.09,.249,1.17,.115,[F.red,F.celadon,F.bright][style%3]);
    m.box(0,1.106,.51,.84,.038,.16,F.midnight);
    for(let i=0;i<3;i++)m.box(-.2+i*.2,1.128,.51,.13,.026,.078,i===2?F.bright:F.celadon);
    if(family==='stepper') {
      // The lever knob projects 13 mm into the next cabinet's rectangular envelope.
      // Clip only that fringe on the lever side, behind the adjacent finish.
      const leverSign=m.matrix.elements[0]>0?1:-1;
      if(leverSign>0) station.box.max.x=Math.min(station.box.max.x,station.target[0]+.832);
      else station.box.min.x=Math.max(station.box.min.x,station.target[0]-.832);
    }
    seatAt(1.02,style%2?F.berry:'leather/357270');
  });
  return station;
}

export function plaque(m,text,x,y,z,width,yaw=0) {
  m.at(x,y,z,yaw,()=>{
    m.box(0,0,0,width,.81,.16,F.gold);m.box(0,0,.088,width-.10,.70,.035,F.midnight);
    inscription(m,text,0,0,.12,Math.min(.38,(width-.5)/text.length),F.bright);
  });
}

export function chandelier(m,x,z,height,large=false) {
  const r=large?1.55:.78, depth=large?.45:.28;
  m.rod([x,height,z],[x,height+1.7,z],.035,F.gold,6);
  for(let i=0;i<3;i++){
    m.drum(x,height-i*depth,z,r*(1-i*.22),r*(1-i*.22),.09,r*(1-i*.22),r*(1-i*.22),16,F.gold);
    // The double-sided glass meets the solid brass underside at this rim.
    m.drum(x,height-i*depth-depth*.78,z,r*(.8-i*.22),r*(.8-i*.22),depth*.78,r*(.96-i*.22),r*(.96-i*.22),16,i===2?F.bright:'glass/ffe2a9',{top:i===2});
  }
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, dx=r*Math.cos(a),dz=r*Math.sin(a);
    m.rod([x+dx,height,z+dz],[x+dx*.65,height-.58,z+dz*.65],.026,F.gold);
    const cx=x+dx*.92,cz=z+dz*.92,drop=height-.38-(i%2)*.13;
    m.rod([cx,height-.04,cz],[cx,drop+.09,cz],.011,F.gold);
    m.drum(cx,drop-.16,cz,.009,.009,.14,.066,.066,5,'crystal/d9f1e5');
    m.drum(cx,drop-.02,cz,.066,.066,.11,.021,.021,5,'crystal/f9e8c8');
  }
}

export function palm(m,x,z,height=2.9) {
  m.drum(x,0,z,.37,.37,.67,.53,.53,10,F.turquoise);
  m.drum(x,.62,z,.54,.54,.07,.55,.55,10,F.gold);
  m.rod([x,.6,z],[x+.09,height,z],.09,F.wood,7);
  for(let j=0;j<10;j++){
    const a=j*2.4,l=1.06+(j%3)*.16;
    const p=(r,y,s=0)=>[x+.09+r*Math.cos(a)-s*Math.sin(a),height+y,z+r*Math.sin(a)+s*Math.cos(a)];
    const o=p(0,0),tip=p(l,-.59+j%3*.12),spine=p(l*.52,.28),left=p(l*.51,.18,.19),right=p(l*.51,.18,-.19);
    for(const tri of [[o,left,spine],[spine,left,tip],[o,spine,right],[spine,tip,right]]){
      m.face(tri,j%2?'foliage/78a883':'foliage/418972');m.face([...tri].reverse(),'foliage/537c64');
    }
  }
}

function card(m,x,z,y,angle=0) {
  m.at(x,y,z,angle,()=>m.face([[-.064,0,.092],[.064,0,.092],[.064,0,-.092],[-.064,0,-.092]],'cards',[[0,0],[1,0],[1,1],[0,1]]));
}
function wheel(m,x,z) {
  m.drum(x,1.035,z,.68,.68,.13,.77,.77,32,F.wood);

  for(let i=0;i<37;i++){
    const p=(r,j,h)=>[x+r*Math.sin(j*2*Math.PI/37),h,z+r*Math.cos(j*2*Math.PI/37)];
    m.face([p(.76,i,1.164),p(.76,i+1,1.164),p(.71,i+1,1.215),p(.71,i,1.215)],F.gold);
    m.face([p(.71,i,1.215),p(.71,i+1,1.215),p(.675,i+1,1.215),p(.675,i,1.215)],F.gold);
    m.face([p(.675,i,1.215),p(.675,i+1,1.215),p(.44,i+1,1.18),p(.44,i,1.18)],i===0?F.turquoise:i%2?F.wine:F.midnight);
  }
  m.drum(x,1.175,z,.435,.435,.12,.13,.13,24,F.wood);
  m.drum(x,1.29,z,.12,.12,.21,.055,.055,12,'gold/f6ce7e');
  m.rod([x-.19,1.46,z],[x+.19,1.46,z],.024,F.gold,8);
  // Sculpted capybara finial, including blunt projecting muzzle and round ears.
  m.drum(x,1.5,z,.11,.076,.063,.102,.069,9,'gold/fdd78f');
  m.drum(x+.055,1.561,z,.067,.055,.057,.058,.049,8,'gold/ffdf96');
  m.box(x+.118,1.575,z,.064,.035,.060,'gold/f6ce7e');
  for(const side of [-1,1])m.drum(x+.035,1.613,z+side*.034,.015,.013,.022,.013,.011,6,'gold/f6ce7e');
}
function betGrid(m,x,z,width,depth,rows,cols) {
  for(let i=0;i<=rows;i++)m.box(x,1.052,z-depth/2+i*depth/rows,width,.008,.012,F.ivory);
  for(let i=0;i<=cols;i++)m.box(x-width/2+i*width/cols,1.052,z,.012,.008,depth,F.ivory);
}
export function table(m,x,z,type,variant=0,yaw=0) {
  let station;
  m.at(x,0,z,yaw,()=>{
    if(type!=='craps') station=startStation(m,'table',[0,1.05,0]);
    const long=['roulette','craps','baccarat','poker'].includes(type),width=long?4:2.9;
    const felt=variant%3===1?'felt/466d91':variant%3===2?'felt/965065':F.jade;
    for(const s of [-1,1]) {
      m.drum(s*width*.3,.04,0,.37,.37,.09,.34,.34,8,F.gold);
      m.drum(s*width*.3,.13,0,.23,.23,.75,.16,.16,8,F.dark);
    }
    m.drum(0,.84,0,width/2,1.05,.13,width/2+.05,1.1,16,F.dark);
    m.drum(0,.97,0,width/2+.05,1.1,.045,width/2,1.05,16,F.gold);
    m.drum(0,1.015,0,width/2,1.05,.028,width/2-.09,.96,16,felt);
    if(type==='roulette'){
      wheel(m,-1.05,0);betGrid(m,.66,0,1.82,1.02,3,12);
      for(let j=0;j<12;j++) for(let k=0;k<3;k++)m.box(-.17+j*.152,1.05,-.34+k*.34,.134,.005,.306,(j+k)%2?F.wine:F.midnight);
    } else if(type==='craps'||type==='sic bo'){
      betGrid(m,0,0,width*.65,1,3,6);
      if(type==='craps')for(const s of [-1,1])m.box(0,1.15,s*.85,width*.68,.19,.10,F.berry);
      for(let i=0;i<3;i++){m.box(-.32+i*.29,1.13,.04,.155,.155,.155,'glass/f6b458');m.box(-.32+i*.29,1.21,.04,.034,.009,.034,F.midnight);}
    } else {
      for(let i=0;i<5;i++){
        const a=(i-2)*.49,px=width*.36*Math.sin(a),pz=.69*Math.cos(a);
        m.drum(px,1.044,pz,.12,.083,.005,.12,.083,10,F.trim);
        m.drum(px,1.05,pz,.108,.071,.004,.108,.071,10,felt);card(m,px,pz-.22,1.056,a*.38);
      }
      m.box(0,1.067,-.52,.7,.047,.255,F.dark);
      for(let i=0;i<5;i++)m.drum(-.244+i*.121,1.09,-.52,.05,.05,.045+(i%3)*.017,.05,.05,8,['chips/efb987','chips/7b9ca7','chips/b95e66'][i%3]);
      if(type==='baccarat'){
        m.rod([1.25,1,-.55],[1.25,1.95,-.55],.045,F.gold,6);
        m.box(1.25,1.85,-.55,.78,.43,.08,F.wood);m.panel(1.25,1.85,-.50,.68,.35,F.midnight);
        for(let i=0;i<6;i++)m.box(1+i*.095,1.88-(i%3)*.06,-.49,.067,.05,.012,i%2?F.red:F.celadon);
      }
    }
    const seatAt=(sx,sz,angle)=>{station?.seat(sx,sz,angle);chair(m,sx,sz,angle);};
    for(const i of [-1,0,1])seatAt(i*width*.35,1.34-.24*Math.abs(i),Math.PI+i*.32);
    if(type==='poker')for(const i of [-1,0,1])seatAt(i*width*.35,-1.34+.24*Math.abs(i),-i*.32);
  });
  return station;
}

export function moneyWheel(m,x,z) {
  m.at(x,0,z,0,()=>{
    m.drum(0,.02,0,1.35,.65,.15,1.2,.56,12,F.black);
    for(const s of [-1,1])m.rod([s*.82,.14,0],[s*.12,2.45,0],.11,F.gold,6);
    const p=(r,i,depth)=>[r*Math.sin(i*Math.PI/27),2.28+r*Math.cos(i*Math.PI/27),depth];
    for(let i=0;i<54;i++){
      const mat=[F.wine,F.midnight,F.turquoise,F.wood][i%4];
      m.face([p(.24,i,.2),p(.24,i+1,.2),p(1.38,i+1,.2),p(1.38,i,.2)],mat);
      m.rod(p(.51,i,.215),p(1.38,i,.215),.013,F.gold);
      m.rod(p(1.4,i,.2),p(1.4,i+1,.2),.036,F.gold);
      if(i%3===0)m.rod(p(1.24,i+.5,.22),p(1.34,i+.5,.22),.034,F.bright);
    }
    m.box(0,2.28,.22,.36,.36,.14,F.gold);m.box(0,3.73,.19,.19,.18,.13,F.red);
  });
}
