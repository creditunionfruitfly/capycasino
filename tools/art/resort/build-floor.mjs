import { mkdirSync, writeFileSync } from 'node:fs';
import { Group } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Model, F, inscription } from './model.mjs';
import { stool, slot, plaque, chandelier, palm, table, moneyWheel } from './furnishings.mjs';

import { springs, makeSpringTile, buildCastEnvironment } from './cast-environment.mjs';
import { startStation, placeStation, setExits } from './stations.mjs';
import { cage, portico, salonGarden } from './west-concourse.mjs';
import { buildFiligree } from './filigree.mjs';

const output='public/assets/art/resort', root=new Group(), m=new Model();
const layout={spawn:[0,22],bounds:[-50,-34,50,26],colliders:[],lights:[],zones:[],stations:[]};
const castModel=new Model();
const sconces=[];
const block=(x,z,w,d)=>layout.colliders.push([x-w/2,z-d/2,x+w/2,z+d/2].map(v=>+v.toFixed(3)));
const light=(x,y,z,color,intensity,range)=>layout.lights.push({position:[x,y,z],color,intensity,range});
const zone=(name,x,z)=>layout.zones.push({name,x,z});
const lamp=(x,z,h,big=false,color=0xffcb87)=>{chandelier(m,x,z,h,big);light(x,h-.8,z,color,2,10);};
const plant=(x,z,h)=>{palm(m,x,z,h);block(x,z,.83,.83);};
function gaming(x,z,type,v=0,label=type[0].toUpperCase()+type.slice(1),id='table-'+x+'_'+z) {
  const station=table(m,x,z,type,v);
  if(station) layout.stations.push(placeStation(station,label,id));
  const long=['poker','roulette','craps','baccarat'].includes(type);
  block(x,z,long?4.15:3.1,3.25);
}
function surface(x1,z1,x2,z2,y,finish,step=1.35){
  for(let x=x1;x<x2;x+=step)for(let z=z1;z<z2;z+=step){
    const r=Math.min(x2,x+step),b=Math.min(z2,z+step);
    m.legacyPool=makeSpringTile(castModel,x,z,r,b,y,finish);
    m.face([[x,y,b],[r,y,b],[r,y,z],[x,y,z]],finish);
    m.legacyPool=false;
  }
}
function wall(x,z,width,height,yaw=0,leftEndBack,faces=[0,Math.PI]){
  m.at(x,0,z,yaw,()=>{
    m.layeredBoxes(width,[
      [height/2,0,height,.26,F.wall], [.48,0,.96,.30,F.dark], [.95,0,.075,.36,F.gold],
      [.115,0,.23,.39,F.black], [height-.12,0,.24,.38,F.cream], [height-.21,0,.05,.43,F.trim]
    ],leftEndBack);
    // Hotel wainscoting, terraced mirror recesses and paired alabaster sconces on both wall faces.
    const panels=Math.max(1,Math.round(width/3.5)), spacing=width/panels;
    for(let i=0;i<panels;i++){
      const cx=-width/2+(i+.5)*spacing,pw=spacing*.74,ph=height-1.52,cy=1.19+ph/2;
      for(const face of faces)m.at(cx,cy,0,face,()=>{
        m.box(0,0,.142,pw,ph,.041,F.trim);
        m.box(0,0,.170,pw-.075,ph-.09,.038,i%3===0?'enamel/416262':'plaster/c19e86');
        m.box(0,0,.192,pw*.85,ph*.84,.025,F.trim);
        m.box(0,0,.208,pw*.85-.043,ph*.84-.065,.021,i%3===0?'enamel/335859':'plaster/c19e86');
        if(i%2===0){
          if(pw>1.68)sconces.push([m.matrix.elements[12],m.matrix.elements[14],yaw+face,cy]);
          m.box(0,-.11,.24,.20,.47,.15,F.gold);
          m.drum(0,-.06,.35,.1,.1,.36,.18,.17,6,'neon/ffdda2');
          for(const side of [-1,1])m.rod([0,-.35,.23],[side*pw*.29,.22,.23],.021,F.gold);
        }
      });
    }
    for(let i=-width/2+1.25;i<width/2-.35;i+=2.5)m.box(i,.50,0,.045,.72,.33,F.trim);
  });
  block(x,z,yaw?.4:width,yaw?width:.4);
}
function pier(x,z,height=6.2){
  m.drum(x,0,z,.52,.52,.19,.52,.52,8,F.black);
  m.drum(x,.19,z,.49,.49,.63,.41,.41,8,F.ivory);
  m.drum(x,.82,z,.44,.44,.08,.43,.43,8,F.gold);
  m.drum(x,.9,z,.355,.355,height-1.43,.32,.32,8,F.wall);
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,dx=Math.cos(angle),dz=Math.sin(angle);
    m.rod([x+.345*dx,.94,z+.345*dz],[x+.314*dx,height-.52,z+.314*dz],.021,F.trim);
  }
  for(let k=0;k<3;k++)m.box(x,height-.46+k*.16,z,.72+k*.19,.16,.72+k*.19,k===1?F.gold:F.ivory);
  block(x,z,1.03,1.03);
}
function fan(x,y,z,r,yaw=0){
  m.at(x,y,z,yaw,()=>{
    for(let i=0;i<12;i++){
      const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
      const p=(t,s,d)=>[s*Math.cos(t),s*Math.sin(t),d];
      m.face([[0,0,.001],p(a,r,0),p(b,r,0)],i%2?F.turquoise:F.midnight);
      m.rod([0,0,.03],p(a,r,.03),.025,F.gold);m.rod(p(a,r,.03),p(b,r,.03),.036,F.trim);
    }
  });
}
function counter(x,z,w,theme=F.dark){
  m.box(x,.52,z,w,1.04,.84,theme);m.box(x,1.055,z,w+.1,.12,.99,F.ivory);
  m.box(x,.14,z,w+.04,.13,.89,F.gold);block(x,z,w+.1,.99);
}
function booth(x,z,w,yaw=0,game){
  m.at(x,0,z,yaw,()=>{
    const station=game && startStation(m,'booth',[0,0,0]);
    m.layeredBoxes(w,[[.23,0,.46,.82,F.dark],[.51,0,.16,.84,F.berry],[.90,-.35,.76,.16,F.berry]]);
    for(let i=-w/2+.15;i<w/2;i+=.33)m.box(i,.92,-.25,.025,.58,.018,F.trim);
    m.box(0,1.31,-.35,w,.04,.18,F.gold);
    if(station){
      station.target=game.target;
      for(const i of [-1,0,1])station.seat(i*w*.30,.06,0);
      layout.stations.push(placeStation(station,game.label,game.id));
    }
  });block(x,z,yaw?.86:w,yaw?w:.86);
}

// The paired galleries keep 3,536m² of 5,296m² including the new 96m² salon annex.
m.section='Nave';
surface(-16,-26,16,14,0,F.floor);surface(-16,14,16,26,0,F.ivory);
surface(-4,-26,4,-10,.008,F.black);surface(4,-26,16,-10,.008,'stone/b4c7b8');
for(let x=-15;x<=15;x+=3) m.box(x,.008,20,.030,.008,12,F.trim);
for(let z=14;z<=26;z+=3) m.box(0,.008,z,32,.008,.030,F.trim);
for(const x of [-3.4,-3.22,3.22,3.4])m.box(x,.017,20,.052,.014,12,F.gold);
// Marble compass rose beneath the entrance chandelier.
for(let i=0;i<24;i++){
  const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
  const p=(r,t,y)=>[r*Math.sin(t),y,18.8+r*Math.cos(t)];
  m.face([p(.58,a,.021),p(.58,b,.021),p(2.85,a+.065,.021)].reverse(),i%2?F.trim:F.black);
  m.face([p(2.95,a,.021),p(2.95,b,.021),p(2.85,b,.021),p(2.85,a,.021)],F.trim);
}
// Barrel vault with stepped transverse ribs, coffered strips and practical chandeliers.
const vault=Array.from({length:11},(_,i)=>[-16+i*3.2,5.7+2.8*Math.sin(i*Math.PI/10)]);
for(let i=0;i<vault.length-1;i++){
  const [x,y]=vault[i],[r,h]=vault[i+1];
  m.face([[x,y,-26],[r,h,-26],[r,h,26],[x,y,26]],i%2?'plaster/927674':'plaster/a58678');
  m.rod([x,y-.09,-26],[x,y-.09,26],.055,F.trim);
  for(const z of [-25,-13,0,13,25])m.rod([x,y-.06,z],[r,h-.06,z],.16,F.cream);
}
for(const x of [-15.65,15.65])for(const z of [-24,-12,0,12,24])pier(x,z,5.93);
wall(6,-25.88,20,5.75,0,undefined,[0]);wall(0,25.88,32,5.75);
lamp(0,18.7,5.7,true);lamp(0,5.6,5.95,true);lamp(0,-6.2,5.95,true);
for(const x of [-6.4,6.4]){
  pier(x,13,4.03);if(x>0)pier(x,23.9,4.35);plant(x,15.0,2.95);
}
m.box(0,4.20,13,13.83,.45,.87,F.ivory);m.box(0,4.04,13,13.65,.07,.98,F.gold);
m.box(0,4.52,13,11.95,.42,.70,F.midnight);m.box(0,4.77,13,9.9,.10,.73,F.gold);
fan(0,4.81,13.13,1.60);plaque(m,'CAPY CASINO',0,4.41,13.50,8.4);
for(const x of [-5.37,5.37]){
  m.rod([x,4.26,13.47],[x+(x>0?-.78:.78),4.26,13.47],.037,F.bright);
  m.rod([x,4.44,13.47],[x+(x>0?-.78:.78),4.44,13.47],.037,F.bright);
}
moneyWheel(m,-4.75,16.85);block(-4.75,16.85,2.8,1.35);
plaque(m,'MONEY WHEEL',-4.75,3.99,16.83,3);
zone('Grand Lobby',0,21);zone('The Money Wheel',-4.75,18.7);zone('Main Pit',0,9.0);

// Open room portals occupy the omitted spans in each partition.
for(const [z,w] of [[15.05,3.15],[20.30,2.1],[25.02,1.7]])wall(7.8,z,w,3.55,Math.PI/2);
for(const z of [20.1,13.32])wall(11.9,z,8.2,3.55);
// Keep the bench screened, but open the west portico across the entire approach to Penny.
wall(-7.8,14.68,2.64,3.55,Math.PI/2);wall(-12,18.92,8,3.55,0,undefined,[Math.PI]);
wall(-7.8,25.33,.94,3.55,Math.PI/2);
portico(m,block);
layout.cashiers=[cage(m,block,light,'main',21.5,4.7),cage(m,block,light,'vip',-15.05,3.5)];
zone('Cashier Cage',-10.75,22.25);
booth(-12,14.1,3.6);m.box(-14.75,2.04,14.08,1.25,.69,.19,F.midnight);
plaque(m,'SECURITY',-12,2.45,13.52,4.5);
zone('Security and Time Out',-11,17.6);
function display(x,y,z,w,h,kind){
  m.box(x,y,z,w+.15,h+.15,.18,F.gold);m.panel(x,y,z+.10,w,h,F.midnight);
  const cols=kind==='keno'?10:4,rows=kind==='keno'?8:5;
  for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){
    const dx=x+(k+.5-cols/2)*w/cols,dy=y+(r+.5-rows/2)*h/rows;
    if(kind==='keno')inscription(m,String((rows-r-1)*cols+k+1),dx,dy,z+.12,h/rows*.68,(k+r)%4===0?F.bright:F.celadon);
    else if(k===0)inscription(m,['LILY','YUZU','LOTUS','REED','PLUM'][r],dx,dy,z+.12,h/rows*.62,F.bright);
    else inscription(m,String([12,26,14,16,24][(k+r)%5]),dx,dy,z+.12,h/rows*.62,F.celadon);
  }
}
const bookBoard=[11.8,2.3,13.76],kenoBoard=[12,2.3,20.55];
display(...bookBoard,5.8,1.35,'book');plaque(m,'LILY POND BOOK',11.8,3.42,13.6,6);
booth(12.8,18.8,4.9,Math.PI,{id:'book-booth',label:'Sportsbook and Racebook',target:bookBoard});zone('Sportsbook and Racebook',10,17.5);
display(...kenoBoard,4.8,1.6,'keno');plaque(m,'KENO',12,3.52,20.40,3.7);
booth(13,24.65,4.8,Math.PI,{id:'keno-booth',label:'Keno',target:kenoBoard});zone('Keno Lounge',10,22.7);
// At the Poker Room corner, the return wall at z=12.7 already owns the
// back half of this wood end. Its front and the end are flush at z=12.85.
wall(-8.2,10.9,3.9,3.65,Math.PI/2,{[F.dark]:0});
for(const [z,w] of [[1.1,7.4],[-7.45,1.34]])wall(-8.2,z,w,3.65,Math.PI/2);
wall(-12.1,-1.9,7.8,3.65);wall(-12.1,12.7,7.8,3.65);
gaming(-12,3,'poker');gaming(-12,8.6,'poker',1);
plaque(m,'POKER ROOM',-8.0,3.30,6.9,3.78,Math.PI/2);zone('Poker Room',-9.2,6.45);
lamp(-12,6.1,3.55,false,0xffe9c4);
for(let i=0;i<8;i++){
  const z=-9.18+i*.94;
  m.box(-15.38,1.04,z,.16,2.08,.84,F.midnight);m.box(-15.28,1.43,z,.03,.28,.5,F.cream);
}
wall(-12.85,-5.05,3.5,2.8,Math.PI/2);wall(-9.2,-4.1,1.6,2.8);
counter(-10.65,-6.25,2.6);plaque(m,'LEDGER',-10.1,2.5,-6.05,2.3);
plaque(m,'STAFF',-13.1,2.42,-5.05,2.8,-Math.PI/2);
zone('Staff Corridor and Ledger Office',-14.4,-5.4);
const pits=[
 [-4.5,9.4,'blackjack',0], [2.3,6.1,'roulette',0], [9.7,9.5,'craps',0],
 [-4.5,2.4,'blackjack',1],[9.6,3.55,'baccarat',0], [13.55,.45,'sic bo',1],
 [-4.6,-4.7,'carnival',2],[1.0,-4.6,'carnival',1],[6.1,-4.7,'carnival',0],[11.4,-5.75,'carnival',2],
 [5.95,.20,'carnival',2],[-.73,.41,'carnival',2],[13.97,6.50,'carnival',1]
];
const carnivalNames=["TRI-PAW POKER","HOT SPRING HOLD'EM",'LET IT SOAK','PANTANAL STUD','OPEN PAI GOW','PAI GOW POKER','CAPY WAR'];
let named=0;
for(const [x,z,t,v] of pits){
  gaming(x,z,t,v,t==='carnival'?carnivalNames[named]:t==='sic bo'?'Sic Bo':undefined);light(x,3,z,0xffc583,1.35,6);
  if(t==='carnival'){
    const title=carnivalNames[named++],height=Math.min(.165,1.72/title.length);
    m.box(x,1.18,z-.66,1.94,.25,.09,F.gold);m.panel(x,1.18,z-.609,1.87,.212,F.midnight);
    inscription(m,title,x,1.18,z-.596,height,F.bright);
  }
}
zone('Blackjack',-4.5,11.8);zone('Roulette',2.3,8.45);zone('Baccarat',9.7,5.78);zone('Craps',9.7,11.8);
zone('Sic Bo',13.6,2.8);zone('Carnival Tables',1,-2.35);
for(const [x,label] of [[-4.5,'BLACKJACK'],[2.3,'ROULETTE'],[9.7,'CRAPS']]){
  const z=x===2.3?5.4:8.7;
  m.rod([x,2.96,z],[x,5.8,z],.021,F.trim);plaque(m,label,x,2.79,z,3.10);
}
// The back wall contains three distinct destinations. Each has its own light, floor and portal.
for(const [x,w] of [[-15.1,1.8],[-5.3,2.6],[-2.72,2.56],[2.72,2.56],[5.6,3.2],[13.6,4.8]])wall(x,-10.13,w,3.8);
// Perimeter partitions keep the poker room, spa, VIP and security acoustically distinct from the galleries.
for(const side of [-1,1])for(const [z,width] of [[-18.1,15.4],[19.55,12.6]])wall(side*15.91,z,width,4.1,Math.PI/2);
for(const [z,width] of [[-2.40,15.6],[10.35,4.30]])wall(-15.91,z,width,3.8,Math.PI/2);
for(const x of [-4,4])wall(x,-18.05,15.8,3.8,Math.PI/2);
for(const [x,name,w] of [[-10.4,'HOT SPRING VIP',6.25],[0,'CITRUS BAR',4.1],[9.2,'YUZU ONSEN',5.5]]){
  plaque(m,name,x,3.47,-9.97,w);
  for(const s of [-1,1])m.rod([x+s*w*.42,3.86,-10.13],[x+s*w*.42,5.83,-10.13],.041,F.trim);
}
for(const [left,right] of [[-14.18,-13.28],[-7.52,-6.62]]){
  for(const x of [left,right]){
    m.drum(x,.01,-10,.16,.16,.06,.12,.12,8,F.gold);m.rod([x,.04,-10],[x,1.03,-10],.035,F.gold,8);
    m.rod([x,.93,-10],[(left+right)/2,.78,-10],.05,F.berry,8);
  }
  block((left+right)/2,-10,right-left+.32,.32);
}
// Wager IDs predate the salon extension. Keep them independent of the new positions.
gaming(-12.65,-21.7,'baccarat',0,'Baccarat','table--12_-15.25');
gaming(-6.55,-18.8,'blackjack',2,'Blackjack','table--7.15_-18.4');
gaming(-12.65,-27.75,'roulette',0,'Roulette','table--12_-22');
m.at(-6.55,0,-12.15,Math.PI,()=>{
  layout.stations.push(placeStation(slot(m,0,2),'VIP Video Slot','vip-slot'));
});block(-6.55,-12.60,1.5,2.1);
// Carry the table carpet to the edge of the pool deck.
surface(-16,-30.2,-10.25,-26,0,F.floor);
surface(-16,-34,-10.25,-30.2,0,'stone/d5c1a4');surface(-10.25,-34,-4,-26,0,'stone/d5c1a4');
wall(-15.91,-29.88,8.16,5.75,Math.PI/2,undefined,[0]);wall(-4,-29.93,7.96,5.75,Math.PI/2,undefined,[]);
wall(-10,-33.86,12,5.75,0,undefined,[0]);
salonGarden(m,light,block);
lamp(-10,-17.6,4.18,false,0xffbf81);
for(const [x,z] of [[-10.45,-11.5],[-8.6,-17.9],[-8.6,-24.5],[-9.2,-30.5]])zone('Hot Spring VIP Lounge',x,z);
counter(0,-22.25,6.1);
for(let i=0;i<7;i++){
  const x=-2.5+i*.83;stool(m,x,-21.32,F.turquoise);block(x,-21.32,.64,.64);
  m.drum(x,1.32,-25.2,.075,.075,.39+i%3*.065,.06,.06,7,i%2?'glass/a9c8a7':'glass/e2ad67');
  m.drum(x,1.70+i%3*.065,-25.2,.043,.043,.16,.038,.038,7,F.gold);
}
m.box(0,1.28,-25.15,6.1,.1,.53,F.wood);fan(0,2.15,-25.68,2.16);
booth(-3.18,-15.8,4.1,Math.PI/2);m.drum(-2.12,.04,-15.8,.19,.19,.66,.12,.12,8,F.gold);
m.drum(-2.12,.70,-15.8,.64,.64,.09,.65,.65,12,F.wood);block(-2.12,-15.8,1.2,1.2);
lamp(-2.4,-15.8,2.97,false,0xfbb46d);zone('Lounge Bar',.7,-18);zone('Loan Shark Booth',-.8,-15.8);
function pool(x,z,rx,rz){
  m.drum(x,.01,z,rx,rz,.24,rx+.02,rz+.02,24,'stone/a8ad96');
  m.drum(x,.25,z,rx+.02,rz+.02,.07,rx-.08,rz-.08,24,F.ivory);
  m.drum(x,.31,z,rx-.18,rz-.18,.025,rx-.18,rz-.18,24,'water/70c2ae');
  for(let i=0;i<8;i++){
    const a=i*2.4,dist=.25+i*.075;
    const dx=x+Math.sin(a)*dist*(rx-.45),dz=z+Math.cos(a)*dist*(rz-.40);
    m.drum(dx,.335,dz,.099,.094,.1,.076,.069,7,'enamel/f2b844');
  }
  for(let i=0;i<3;i++){
    const angle=i*2.4,px=x+Math.cos(angle)*rx*.52,pz=z+Math.sin(angle)*rz*.49;
    m.at(px,.89+i*.12,pz,angle,()=>{m.panel(0,0,0,.67,.96,'steam/c6e4dd');});
  }
  block(x,z,2*rx,2*rz);light(x,2.1,z,0x9bd9c9,1.55,6);
}
m.legacyPool=true;
for(const {center:[x,,z],radii:[rx,rz]} of springs)pool(x,z,rx,rz);
m.legacyPool=false;
plant(14.65,-24.18,3.45);plant(5.15,-11.8,2.64);
counter(11.8,-24.25,5.6,F.turquoise);
for(let i=0;i<9;i++){
  const x=9.65+i*.53;
  m.drum(x,1.12,-24.25,.24,.2,.06,.246,.21,10,F.ivory);
  m.drum(x,1.18,-24.25,.17,.13,.15,.07,.07,7,i%2?'foliage/6fa66a':'enamel/d77864');
}
plaque(m,'GRAZING GARDEN',11.9,2.55,-25.65,6);zone('Yuzu Onsen Spa',9.05,-14.12);zone('Grazing Garden',11.4,-22.45);

// Craft ten distinct cabinets per bank. Share their geometry across thirty island placements.
const families=new Map();
function placeBank(family,x,z,label){
  if(!families.has(family)){
    const bank=new Model(),stations=[];bank.section=family+' island';
    for(let i=0;i<5;i++){
      stations.push(slot(bank,(i-2)*1.49,i,family));
      bank.at((i-2)*1.49,0,-.79,Math.PI,()=>stations.push(slot(bank,0,4-i,family)));
    }
    families.set(family,{bank,stations,placements:[]});
  }
  const bank=families.get(family);
  bank.placements.push([x,z,0]);
  bank.stations.forEach((station,i)=>layout.stations.push(placeStation(station,label,'bank-'+x+'_'+z.toFixed(1)+'-'+i,x,z)));
}
for(const s of [-1,1]){
  m.section=s<0?'West Gallery':'East Gallery';
  const left=s<0?-50:16,right=s<0?-16:50;
  surface(left,-26,right,26,0,F.floor);
  // Perimeter cornices, vertical pilasters, decorative fans and glowing wall coves.
  wall(s*49.8,0,52,5.25,Math.PI/2);
  for(const z of [-25.84,25.84])wall(s*33,z,34,5.26);
  m.box(s*33,5.54,0,34,.28,52,'plaster/927873');
  for(const x of [21,32.3,43.6]){
    m.box(s*x,5.33,0,.43,.25,52,F.dark);m.box(s*x,5.18,0,.10,.04,52,F.bright);
  }
  for(const z of [-24,-12,0,12,24]){
    m.box(s*33,5.18,z,34,.20,.46,F.cream);
    m.box(s*33,5.04,z,34,.065,.27,F.trim);
    fan(s*49.59,1.37,z,2.45,-s*Math.PI/2);
    pier(s*49.35,z,5.16);light(s*47.5,2.8,z,0xf4b579,1.6,8);
  }
  const labels=s<0?['Yuzu Fever','Watermelon Sevens','Video Poker']:['Lily Pad Link','Grand Capybara','Electronic Tables'];
  for(const [j,x] of [21.75,32.65,43.55].entries())for(let k=0;k<5;k++){
    const z=-19.3+k*9.6+(j%2)*1.7;
    placeBank((s<0?['stepper','video','poker']:['link','video','terminal'])[j],s*x,z,labels[j]);block(s*x,z-.40,7.52,3.60);
    m.box(s*x,.014,z-.40,8.0,.018,4.12,F.black);
    light(s*x,2.75,z+1.15,k%2?0xff9b78:0x8edabd,1.3,7.2);
  }
  const captions=labels.map(label=>label.toUpperCase());
  for(const [i,text] of captions.entries()){
    const x=s*(21.75+i*10.9),z=-8.2;
    plaque(m,text,x,3.23,z,7.3);m.rod([x-2.5,3.64,z],[x-2.5,5.35,z],.036,F.gold);
    m.rod([x+2.5,3.64,z],[x+2.5,5.35,z],.036,F.gold);
    if(text==='GRAND CAPYBARA'){plaque(m,'MEGA JACKPOT',x,3.99,z,6.4);fan(x,4.4,z-.1,.91);}
  }
  for(const [i,name] of (s<0?['Yuzu Fever Steppers','Video Slots','Video Poker']:['Lily Pad Link Progressives','Grand Capybara Mega-Jackpot','Electronic Table Games']).entries())zone(name,s*(21.75+i*10.9),4.3);
}
for(const {bank,placements} of families.values())bank.finish(root,placements);
m.bake(layout.lights,layout.colliders);m.finish(root);
root.name='Capy Casino Resort';
const glb=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true});
mkdirSync(output,{recursive:true});
writeFileSync(output+'/floor.glb',Buffer.from(glb));
await buildCastEnvironment(castModel,layout,output);
setExits(layout);
const {stations,...architecture}=layout;
// One compact line per station keeps the generated layout readable and small.
const json=JSON.stringify(architecture,null,2).slice(0,-2)+',\n  "stations": [\n    '+stations.map(s=>JSON.stringify(s)).join(',\n    ')+'\n  ]\n}\n';
writeFileSync(output+'/layout.json',json);
for(const file of ['floor.glb','layout.json'])writeFileSync(output+'/'+file+'.prov.yaml',[
  'source: original resort design derived from docs/floor-spec.md and art/STYLE.md',
  'tool: tools/art/resort/build-floor.mjs', "date: '2026-12-27'", 'license: original', 'author_role: artist',
  file==='floor.glb'
    ? 'notes: Hand-authored resort, two cashier windows, VIP salon and private spring annex with replaceable basin geometry.'
    : 'notes: Metric architecture and lighting, cashier approaches, permanent station IDs, seat exits, furniture collisions and cigar ember anchors.', ''
].join('\n'));
const triangles=root.children.reduce((sum,obj)=>sum+obj.geometry.index.count/3*(obj.isInstancedMesh?obj.count:1),0);
console.log(`Resort: ${root.children.length} material batches, ${triangles.toLocaleString()} instanced triangles, ${(glb.byteLength/1024/1024).toFixed(2)} MiB.`);
await buildFiligree(layout, families, vault, sconces);
