import { writeFileSync } from 'node:fs';
import { Group } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { F } from './model.mjs';
import roster from '../../../data/resort-staff.json' with { type: 'json' };

export const springs=[
  {id:'yuzu-spring',label:'Yuzu Spring',zone:'Yuzu Onsen Spa',center:[11.65,.335,-18.2],radii:[2.65,2],seat:[11.65,-17.5],yaw:0,exit:[11.65,-15.77]},
  {id:'garden-spring',label:'Garden Spring',zone:'Yuzu Onsen Spa',center:[6.4,.335,-22.4],radii:[1.38,1.5],seat:[6.4,-21.96],yaw:.35,exit:[6.4,-20.47]},
  {id:'vip-spring',label:'Private Spring',zone:'Hot Spring VIP Lounge',center:[-6.05,.335,-21.6],radii:[1.24,1.18],seat:[-6.42,-21.6],yaw:-Math.PI/2,exit:[-7.79,-21.6]},
];
const sides=32, basinFloor=-1.17;
function point(spring,i,inset,y) {
  const [x,,z]=spring.center, [rx,rz]=spring.radii, a=-2*Math.PI*i/sides;
  return [x+(rx-inset)*Math.cos(a),y,z+(rz-inset)*Math.sin(a)];
}

// Subtract the convex rim footprint from individual original tiles. Preserve the
// original UV projection, tessellation and contact bake around each opening.
export function makeSpringTile(m,x,z,r,b,y,finish) {
  const spring=springs.find(({center:[cx,,cz],radii:[rx,rz]})=>
    x<cx+rx && r>cx-rx && z<cz+rz && b>cz-rz);
  if(!spring)return false;
  // The spa stone is laid over nave carpet. Both layers need the same opening.
  if(y===0 && spring.center[0]>0)return true;
  m.section=spring.zone;
  let remaining=[[x,y,b],[r,y,b],[r,y,z],[x,y,z]];
  for(let i=0;i<sides && remaining.length>=3;i++){
    const a=point(spring,i,.06,y), end=point(spring,i+1,.06,y);
    const distance=p=>(end[0]-a[0])*(p[2]-a[2])-(end[2]-a[2])*(p[0]-a[0]);
    const outside=[],inside=[];
    for(let j=0;j<remaining.length;j++){
      const p=remaining[j],q=remaining[(j+1)%remaining.length],d=distance(p),e=distance(q);
      (d>0?outside:inside).push(p);
      if((d>0)!==(e>0)){
        const t=d/(d-e),cut=[p[0]+t*(q[0]-p[0]),y,p[2]+t*(q[2]-p[2])];
        inside.push(cut);outside.push(cut);
      }
    }
    if(outside.length>=3)m.face(outside,finish);
    remaining=inside;
  }
  return true;
}

function bath(m,spring){
  m.section=spring.zone;
  const [x,y,z]=spring.center, vip=x<0;
  const tiles=vip?['enamel/548681','enamel/3b706f']:['enamel/75aba6','enamel/92bdb1'];
  const rim=vip?'marble/e4c595':'stone/dcd6b5',line=vip?F.gold:'stone/97a799';
  const ring=(i,edge,height)=>point(spring,i,edge,height);
  const band=(i,edge1,y1,edge2,y2,color)=>
    m.face([ring(i,edge1,y1),ring(i+1,edge1,y1),ring(i+1,edge2,y2),ring(i,edge2,y2)],color);
  const entry=vip?16:24;
  const [rx,rz]=spring.radii;
  for(let i=0;i<sides;i++){
    const tone=i%4===0?tiles[0]:tiles[1];
    band(i,-.01,.01,-.01,.29,'stone/778578');
    band(i,-.01,.29,.005,.36,line);
    band(i,.005,.36,.145,.375,i%4===2?'marble/f0d9ad':rim);
    band(i,.145,.375,.19,.34,rim);
    band(i,.19,.34,.19,.10,tone);
    band(i,.19,.10,.19,.07,line);
    band(i,.19,.07,.27,basinFloor,tone);
    // Narrow contrasting grout lines clearly trace the wall down to the bottom.
    if(i%2===0)m.face([ring(i,.185,.065),ring(i+.046,.185,.065),ring(i+.046,.263,basinFloor),ring(i,.263,basinFloor)],tiles[0]);
    m.face([[x,basinFloor,z],ring(i,.27,basinFloor),ring(i+1,.27,basinFloor)],i%4<2?tiles[0]:tiles[1]);
    m.face([[x,y,z],ring(i,.182,y),ring(i+1,.182,y)],'water/66af9e');
    if(i>=entry-2 && i<entry+2){
      const minRadius=Math.min(rx,rz);
      const treads=[[.19,.10],[.19+.12*minRadius,-.15],[.19+.23*minRadius,-.41],[.19+.33*minRadius,-.68],[.19+.43*minRadius,-.93]];
      for(let j=0;j<treads.length;j++){
        const [edge,level]=treads[j], [next,down]=treads[j+1]??[edge+.09,basinFloor];
        band(i,edge,level,next-.024,level,tiles[1]);band(i,next-.024,level,next,level,rim);
        band(i,next,level,next,down,tiles[0]);
        // Exposed stringers close both sides of the staircase.
        if(i===entry-2 || i===entry+1){
          const side=i===entry-2?i:i+1;
          const face=[ring(side,edge,basinFloor),ring(side,next,basinFloor),ring(side,next,level),ring(side,edge,level)];
          m.face(i===entry-2?face.reverse():face,tiles[0]);
        }
      }
    }
  }
  // A pair of rails marks the passage but leaves the muzzle camera and exit clear.
  for(const side of (vip?[-1]:[-1,1])){
    const i=entry+side*2, rail='brass/d0b07a';
    const start=ring(i,-.01,.38), elbow=ring(i,.005,.78), tip=ring(i,.15+.30*Math.min(rx,rz),.19);
    m.rod(start,elbow,.024,rail,8);m.rod(elbow,tip,.024,rail,8);
    m.rod(tip,[tip[0],-.59,tip[2]],.024,rail,8);
  }
  // Floating fruit groups stay along the far rim, away from the seat and guests.
  const fruit=vip?[4,8,25]:[1,4,8,13,17];
  for(const i of fruit){
    const [fx,,fz]=ring(i,.36+(i%3)*.045,y);
    m.drum(fx,y-.038,fz,.066,.064,.069,.096,.09,8,'enamel/e3a539');
    m.drum(fx,y+.031,fz,.096,.09,.048,.061,.058,8,'enamel/f4bd56');
    m.face([[fx,y+.082,fz],[fx+.033,y+.103,fz+.012],[fx+.072,y+.09,fz-.012],[fx+.035,y+.085,fz-.02]],'enamel/527554');
  }
}

const wine='leather/80384a',whiskey='wood/a36546',ebony='wood/482f33';
// Tailored cushions have rolled corners and a piping welt beneath the crown.
function cushion(m,w,d){
  const corners=[[-.84,1],[.84,1],[1,.75],[1,-.75],[.84,-1],[-.84,-1],[-1,-.75],[-1,.75]];
  const profile=[[.35,.92,ebony],[.39,1,'leather/783b45'],[.47,1.02,wine],
    [.483,1.03,'leather/c67978'],[.50,1.02,'leather/944754'],[.594,.92,'leather/a55762']];
  const ring=([y,scale])=>corners.map(([x,z])=>[x*w*scale/2,y,.01+z*d*scale/2]);
  for(let j=1;j<profile.length;j++){
    const lo=ring(profile[j-1]),hi=ring(profile[j]);
    for(let i=0;i<8;i++){
      const next=(i+1)%8;m.face([lo[i],lo[next],hi[next],hi[i]],profile[j][2]);
    }
  }
  m.face(ring(profile.at(-1)),'leather/ab5963');
}
function clubSeat(m,x,z,yaw,width,booth){
  m.at(x,0,z,yaw,()=>{
    m.box(0,.17,0,width-.14,.27,.69,ebony);
    m.box(0,.315,0,width-.09,.039,.73,F.gold);
    cushion(m,width,.77);
    const count=booth?9:7, strip=width/count;
    for(let i=0;i<count;i++){
      const cx=-width/2+(i+.5)*strip,crest=(booth?1.56:1.29)-.28*(Math.abs(cx)/(width/2))**1.55;
      // Five planes across each padded flute round from a recessed seam to its crest.
      const section=[[-.50,-.393],[-.5,-.333],[-.34,-.296],[0,-.283],[.34,-.296],[.5,-.333],[.5,-.393]];
      const edge=(j,y)=>[cx+section[j][0]*strip,y,section[j][1]-.065*(y-.48)];
      const low=.45;
      for(let j=1;j<section.length;j++){
        m.face([edge(j-1,low),edge(j,low),edge(j,crest-.021),edge(j-1,crest-.021)],i%2?'leather/914451':'leather/984753');
        m.face([edge(j-1,crest-.021),edge(j,crest-.021),edge(j,crest),edge(j-1,crest)],F.gold);
      }
      m.face(section.map((_,j)=>edge(j,crest)),whiskey);
      m.face([edge(6,low),edge(0,low),edge(0,crest),edge(6,crest)],ebony);
    }
    for(const side of [-1,1]){
      const px=side*(width/2-.034);
      m.box(px,.658,-.055,.105,.135,.57,ebony);
      m.rod([px,.744,-.29],[px,.72,.255],.060,whiskey,8);
      m.rod([px,.72,.19],[px,.718,.214],.061,F.gold,8);
    }
  });
}

function sideTable(m,x,z,rx,rz,top){
  m.drum(x,.016,z,rx*.73,rz*.73,.073,rx*.62,rz*.62,12,ebony);
  m.drum(x,.089,z,.085,.085,top-.19,.061,.061,8,F.gold);
  m.drum(x,top-.105,z,rx-.04,rz-.04,.055,rx,rz,16,whiskey);
  m.drum(x,top-.05,z,rx,rz,.029,rx,rz,16,F.gold);
  m.drum(x,top-.021,z,rx,rz,.021,rx-.018,rz-.018,16,'wood/94583f');
}

function cigarTray(m,layout,x,y,z,yaw,cigarillo){
  const radius=cigarillo?.101:.13, thickness=cigarillo?.014:.021, length=cigarillo?.17:.215;
  m.at(x,y,z,yaw,()=>{
    // Four grooves dip below the lip. The smoking end projects over the dish.
    const p=(i,r,h)=>[r*Math.cos(-Math.PI*i/16),h,r*Math.sin(-Math.PI*i/16)];
    const crest=i=>i%8===0?.028:i%8===1||i%8===7?.041:.061;
    for(let i=0;i<32;i++){
      const a=crest(i),b=crest((i+1)%32),j=i+1;
      m.face([p(i,radius*.76,.002),p(j,radius*.76,.002),p(j,radius,b),p(i,radius,a)],whiskey);
      m.face([p(i,radius,a),p(j,radius,b),p(j,radius*.80,b),p(i,radius*.80,a)],F.gold);
      m.face([p(i,radius*.80,a),p(j,radius*.80,b),p(j,radius*.52,.012),p(i,radius*.52,.012)],'enamel/364447');
    }
    m.face(Array.from({length:32},(_,i)=>p(i,radius*.52,.012)),'enamel/6c685f');
    const cy=.031+thickness,tip=.026, butt=tip-length;
    m.rod([butt,cy,0],[tip-.019,cy,0],thickness,cigarillo?'wood/815438':'wood/6e3928',8);
    m.rod([butt+.039,cy,0],[butt+.062,cy,0],thickness+.0017,cigarillo?F.gold:'brass/e8bd82',8);
    m.rod([tip-.019,cy,0],[tip,cy,0],thickness,'stone/a7a096',8);
    m.face(Array.from({length:8},(_,i)=>[tip,cy+thickness*Math.cos(i*Math.PI/4),thickness*Math.sin(i*Math.PI/4)]),'enamel/e17746');
    layout.ashtrays.push([x+tip*Math.cos(yaw),y+cy,z-tip*Math.sin(yaw)].map(n=>+n.toFixed(4)));
  });
}

function whiskeyService(m,x,y,z,large){
  m.drum(x,y,z,.053,.048,.092,.061,.057,8,'glass/e3bb82');
  m.drum(x,y+.015,z,.049,.044,.043,.054,.050,8,'enamel/c28b45');
  if(!large)return;
  const bx=x-.12,bz=z+.075;
  m.drum(bx,y,bz,.071,.064,.153,.076,.067,8,'glass/dea14f');
  m.drum(bx,y+.153,bz,.076,.067,.045,.028,.026,8,'glass/f6ca83');
  m.drum(bx,y+.198,bz,.028,.026,.041,.026,.023,8,F.gold);
  m.drum(bx,y+.239,bz,.032,.031,.034,.029,.027,6,'glass/f8d390');
}

function salon(m,layout){
  m.section='Hot Spring VIP Lounge';
  clubSeat(m,-14.6,-11.83,Math.PI/2,2.24,true);
  clubSeat(m,-14.85,-17.96,Math.PI/2,.83,false);
  clubSeat(m,-13.25,-17.92,-Math.PI/2,.83,false);
  // Cheese approaches on the east side. The booth table is offset toward the vacant half of the banquette.
  sideTable(m,-13.84,-12.12,.34,.45,.74);
  cigarTray(m,layout,-13.86,.74,-11.94,.52,false);
  whiskeyService(m,-13.80,.74,-12.32,true);
  sideTable(m,-14.05,-17.94,.315,.43,.755);
  cigarTray(m,layout,-14.02,.755,-18.1,2.26,true);
  whiskeyService(m,-14.04,.755,-17.79,true);
  // Citrus already has its own timber table at y=.79.
  m.section='Citrus Bar';
  cigarTray(m,layout,-2.20,.79,-15.70,.78,false);
  whiskeyService(m,-2.17,.79,-16.02,true);
  layout.castColliders.push(
    [-15.06,-12.95,-14.2,-10.71],[-14.18,-12.57,-13.50,-11.67],
    [-15.31,-18.375,-14.46,-17.545],[-13.64,-18.335,-12.79,-17.505],
    [-14.365,-18.37,-13.735,-17.51],
  );
}

// With the board behind the clerk, the guest-facing panel reads from the booth.
function ticketDesk(m,layout,room,postId){
  const {position:[x,z]}=roster.stations.find(post=>post.id===postId);
  const top=.92, cx=x+.22,cz=z+.54,round=n=>Number(n.toFixed(3));
  layout.ticketDesks[postId]={top,pad:[round(x+.15),.94,round(z+.40)],slot:[round(x+.40),.926,round(z+.51)]};
  layout.castColliders.push([round(cx-.45),round(cz-.20),round(cx+.45),round(cz+.20)]);
  m.section=room;
  m.at(cx,0,cz,0,()=>{
    m.box(0,.066,0,.63,.12,.28,ebony);
    m.box(0,.122,0,.65,.018,.29,F.gold);
    m.box(0,.481,0,.59,.70,.24,whiskey);
    m.panel(0,.50,.122,.50,.53,room==='keno'?'enamel/387166':'enamel/67434a');
    for(const side of [-1,1]){
      m.rod([side*.215,.31,.131],[0,.47,.131],.009,F.gold);
      m.rod([side*.215,.43,.131],[0,.59,.131],.009,F.gold);
    }
    m.box(0,.842,0,.78,.038,.32,ebony);
    m.box(0,.874,0,.88,.026,.38,F.gold);
    m.box(0,.9035,0,.90,.033,.40,'wood/935f49');
    // A stack of duplicate forms held by a brass clip at the guest edge.
    const px=-.07,pz=-.14;
    m.box(px,.929,pz,.205,.018,.113,'enamel/d3bb91');
    m.box(px,.939,pz,.202,.002,.110,'enamel/f8e2b5');
    m.box(px,.943,pz+.045,.154,.006,.013,F.gold);
    for(const row of [-.032,-.012,.008])m.box(px,.941,pz+row,.146,.001,.003,'enamel/718581');
    // The ticket mouth has a dark bottom surrounded by four sloping brass lips.
    const sx=.18,sz=-.03, width=.079,depth=.017;
    m.box(sx,.923,sz,width*2,.006,depth*2,'enamel/262e2b');
    const ring=(dx,dz,y)=>[[-dx,y,dz],[dx,y,dz],[dx,y,-dz],[-dx,y,-dz]].map(([a,b,c])=>[sx+a,b,sz+c]);
    const outside=ring(width+.015,depth+.012,.938),inside=ring(width,depth,.926);
    for(let i=0;i<4;i++){const j=(i+1)%4;m.face([outside[i],outside[j],inside[j],inside[i]],F.gold);}
    // A spare hexagonal pencil rests alongside the writing pad.
    m.rod([-.25,.928,-.14],[-.207,.928,.045],.007,'enamel/d99839',6);
    m.rod([-.252,.928,-.151],[-.25,.928,-.14],.006,F.gold,6);
    m.rod([-.207,.928,.045],[-.205,.928,.055],.004,ebony,6);
  });
}

export async function buildCastEnvironment(m,layout,output){
  Object.assign(layout,{springs,ashtrays:[],castColliders:[],ticketDesks:{}});
  for(const spring of springs)bath(m,spring);
  salon(m,layout);
  ticketDesk(m,layout,'keno','keno-booth');
  ticketDesk(m,layout,'book','book-booth');
  m.bake(layout.lights,[...layout.colliders,...layout.castColliders]);
  const root=new Group();root.name='Spring baths and whiskey salon';m.finish(root);
  const rooms={'Hot Spring VIP Lounge':'vip','Yuzu Onsen Spa':'onsen','Citrus Bar':'citrus',keno:'keno',book:'book'};
  for(const obj of root.children)obj.userData.castRoom=rooms[obj.name.split(' / ')[0]];
  const water=root.children.find(obj=>obj.material.name==='water').material.clone();
  water.opacity=.98;water.transparent=true;
  for(const obj of root.children)if(obj.material.name==='water')obj.material=water;
  const bytes=await new GLTFExporter().parseAsync(root,{binary:true});
  writeFileSync(output+'/cast-environment.glb',Buffer.from(bytes));
  writeFileSync(output+'/cast-environment.glb.prov.yaml',[
    'source: Original cut-stone spring baths, Deco salon furniture, cigar still lifes and ticket desks',
    'tool: tools/art/resort/cast-environment.mjs', "date: '2026-12-11'", 'license: original','author_role: artist','',
  ].join('\n'));
  console.log('Cast environment:',root.children.length,'material batches,',bytes.byteLength,'bytes.');
}
