// The desktop layer has no collision or game geometry. All dimensions are in metres.
import { Group } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeAsset } from './assets.mjs';
import { Model, F } from './model.mjs';
import { concourseGilt } from './west-concourse.mjs';

const { PI, sin, cos } = Math, sides = [-1,1];
const bronze='brass/97532b', gilt='brass/ffdc84', jade='enamel/136054', ink='enamel/1a2b36';
const honey='neon/ffb457', opal='neon/ffebba', plum='enamel/612035';
const polar = (r,a,y) => [r*sin(a),y,r*cos(a)];
const circle = (r,a,z) => [r*cos(a),r*sin(a),z];
function turn(n,draw,span=2*PI) {
  for(let i=0;i<n;i++) draw(i*span/n,(i+1)*span/n,i);
}
// Lathe an open section, walking upwards along its outside edge.
function turned(m,n,profile,stretch=1){
  turn(n,(a,b)=>{
    const at=([r,h],angle)=>[r*sin(angle)*stretch,h,r*cos(angle)];
    for(let i=1;i<profile.length;i++){
      const p=profile[i-1],q=profile[i];
      m.face([at(p,a),at(p,b),at(q,b),at(q,a)],q[2]);
    }
  });
}
function cameo(m,scale=1){
  // Layered brass relief echoes the carpet's blunt nose and haunched profile.
  const oval=(x,y,w,h,z,f)=>m.face(Array.from({length:24},(_,i)=>[scale*(x+w*cos(i*PI/12)),scale*(y+h*sin(i*PI/12)),scale*z]),f);
  oval(0,0,.68,.68,0,bronze);oval(0,0,.63,.63,.01,gilt);oval(0,0,.56,.56,.02,ink);
  oval(-.09,-.04,.34,.21,.04,F.gold);oval(.17,.075,.205,.121,.06,F.gold);
  oval(.10,.18,.054,.062,.08,gilt);oval(.255,.04,.19,.084,.09,F.gold);
  oval(-.24,-.225,.122,.045,.07,gilt);oval(.164,-.202,.067,.07,.08,gilt);oval(.246,.12,.023,.023,.11,ink);
}

function lobby(m){
  // Flush tesserae between the marble grid at 12 mm and the original 21 mm compass points.
  m.at(0,.014,18.8,0,()=>{
    turn(96,(a,b,i)=>{
      for(const [r,R,f] of [[.46,.575,gilt],[2.53,2.84,ink],[2.96,3.035,gilt],[3.04,3.16,jade]]){
        m.face([polar(r,a,0),polar(R,a,0),polar(R,b,0),polar(r,b,0)],f);
      }
      if(i%2) m.face([polar(2.59,a,.002),polar(2.76,a,.002),polar(2.68,b,.002)],F.gold);
    });
    turn(24,(a,b,i)=>{
      const t=a+.72*(b-a),l=i%2?2.14:2.47;
      m.face([polar(.77,t,0),polar(1.99,t-.066,0),polar(l,t,0),polar(1.99,t+.066,0)],i%2?jade:ink);
      m.face([polar(1.78,t,.002),polar(1.99,t-.025,.002),polar(l-.08,t,.002),polar(1.99,t+.025,.002)],F.trim);
      m.face([[0,0,0],polar(.459,a,0),polar(.459,b,0)],i%2?jade:ink);
    });
  });
  for(const s of sides){
    const x=s*3.64;
    m.box(x,.01,20,.396,.01,12,ink);
    for(let j=0;j<24;j++){
      const z=14.25+j*.5;
      m.face([[x,.017,z+.226],[x+.136,.017,z],[x,.017,z-.226],[x-.136,.017,z]],j%2?F.gold:jade);
    }
    m.at(s*7.8,3.55,19.56,-s*PI/2,()=>{
      m.box(0,.16,0,12.22,.34,.43,ink);
      m.box(0,.35,0,12.28,.056,.53,F.gold);
      m.box(0,.018,.246,12.19,.037,.043,honey);
      for(let i=-16;i<=16;i++)m.face([[i*.365,.06,.234],[i*.365+.122,.184,.234],[i*.365,.302,.234],[i*.365-.122,.184,.234]],i%2?bronze:gilt);
    });
  }

  // Curved spandrels carry the lobby lintel, with a gilded soffit and mirrored inlays.
  for(const s of sides){
    turn(18,(a,b,i)=>{
      const p=(t,k,z)=>[s*(3.65+2.41*sin(t)),2.26+1.67*cos(t)+k,13+z];
      const panel=(pts,f,flip=false)=>m.face((s<0)!==flip?pts.reverse():pts,f);
      panel([p(a,0,.43),p(b,0,.43),p(b,0,-.43),p(a,0,-.43)],i%3?bronze:gilt,true);
      for(const face of sides){
        const c=face*.43;
        panel([p(a,0,c),p(b,0,c),[p(b,0,c)[0],4,13+c],[p(a,0,c)[0],4,13+c]],i%2?ink:jade,face<0);
        for(const [k,w,f] of [[0,.043,F.gold],[.085,.021,honey],[.19,.026,F.trim]]){
          if(p(a,k,c)[1]>3.99)continue;
          const d=face*(.438+k*.03);
          panel([p(a,k,d),p(b,k,d),p(b,k+w,d),p(a,k+w,d)],f,face<0);
        }
      }
    },PI/2);
    for(let i=0;i<5;i++){
      const x=s*(5.5+i*.225),h=.41+i*.22;
      m.box(x,4.34+h/2,13,.212,h,.76,i%2?jade:ink);
      m.box(x,4.38+h/2,13.404,.064,h,.041,i%2?gilt:honey);
      m.box(x,4.36+h,13,.225,.063,.81,gilt);
    }
    // Streamlines on the dark negative space around the lettering.
    for(let i=-1;i<=1;i++){
      const a=s*(2.41+Math.abs(i)*.16),b=s*(3.88-Math.abs(i)*.16);
      m.rod([a,4.41+i*.09,13.63],[b,4.41+i*.09,13.63],i?.015:.026,i?F.gold:honey);
    }
  }
  m.at(0,4.81,13.28,0,()=>{
    turn(36,(a,b,i)=>{
      m.face([circle(1.61,a,0),circle(1.87,a,0),circle(1.87,b,0),circle(1.61,b,0)],ink);
      m.rod(circle(1.91,a,0),circle(1.91,b,0),.054,gilt,8);
      const t=(a+b)/2;
      if(i%3!==1)m.rod(circle(1.69,t,.03),circle(1.79,t,.03),.045,opal,6);
      if(i%3===1) m.face([circle(.63,t,.02),circle(1.37,a,.02),circle(1.54,t,.02),circle(1.37,b,.02)],gilt);
    },PI);
    m.at(0,.56,.12,0,()=>cameo(m));
  });
  // A ring of bulbs sits behind the existing wheel and outside its playable face.
  m.at(-4.75,2.28,16.99,0,()=>turn(80,(a,b,i)=>{
    m.face([circle(1.39,a,0),circle(1.54,a,0),circle(1.54,b,0),circle(1.39,b,0)],ink);
    for(const [r,d,R,D] of [[1.504,-.02,1.528,.026],[1.528,.026,1.566,.022],[1.566,.022,1.574,-.026]])
      m.face([circle(r,a,d),circle(R,a,D),circle(R,b,D),circle(r,b,d)],gilt);
    if(i%2)m.rod(circle(1.45,a,.024),circle(1.50,a,.024),.032,opal,6);
  }));
}

function chandelier(m){
  // Crystal swags hang from twelve recurved branches around each original glass bowl.
  turned(m,48,[[.045,-1.49],[.24,-1.38,gilt],[.53,-1.32,bronze],[.62,-1.28,opal],[.67,-1.185,bronze],
    [.92,-.92,gilt],[.92,-.86,bronze]]);
  turned(m,48,[[1.53,-.10],[1.65,-.06,gilt],[1.65,.012,ink],[1.69,.029,opal],[1.70,.093,gilt],[1.57,.14,bronze]]);
  turned(m,48,[[.044,.28],[.16,.73,gilt],[.24,.79,ink],[.24,.86,honey],[.11,1.04,gilt],[.11,2.1,bronze],
    [.46,2.24,gilt],[1.40,2.27,ink],[1.45,2.29,honey],[1.52,2.37,gilt],[1.54,2.51,bronze]]);
  turn(12,a=>{
    m.at(0,0,0,a,()=>{
      const arm=t=>[0,.05+.49*t-.37*sin(PI*t),1.61+.48*sin(PI*t*.81)];
      const lamp=arm(1);
      turn(10,(a,b)=>m.rod(arm(a),arm(b),.04,gilt,6),1);
      m.rod([0,1.76,.08],[0,.12,1.61],.019,gilt);
      const [,y,z]=lamp;
      m.drum(0,y-.03,z,.041,.041,.09,.16,.16,10,bronze);
      m.drum(0,y+.05,z,.128,.128,.31,.084,.084,10,opal);
    });
  });
  turn(48,(a,b,i)=>{
    const h=-.56-.37*(1-cos(a*12))/2;
    const bead=t=>polar(1.645,t,-.37-.37*(1-cos(t*12))/2);
    m.rod(polar(1.645,a,0),bead(a),.014,F.gold);
    m.rod(bead(a),bead(b),.027,gilt);
    const [x,,z]=bead(a);
    m.drum(x,h-.10,z,.01,.01,.206,.067,.067,6,i%2?'crystal/a3ddd2':opal,{top:false});
    m.drum(x,h+.106,z,.067,.067,.079,.019,.019,6,i%2?'crystal/fff3bf':gilt);
    m.rod(polar(.42,a,2.20),polar(1.39,a,2.24),.021,i%3?F.gold:opal);
  });
}

function coffers(m,vault){
  // Inset lozenges follow the pitch of each panel of the barrel vault.
  for(let j=1;j<vault.length;j++){
    const [x,y]=vault[j-1],[r,h]=vault[j];
    for(const z of [-19,-6.5,6.5,19]){
      const p=(u,v,d=0)=>[x+(r-x)*u,y+(h-y)*u-.15-d,z+v];
      const ring=(w,l,d)=>[p(.5,-l,d),p(.5+w,0,d),p(.5,l,d),p(.5-w,0,d)];
      const cool=Math.abs(x+r)<10 || Math.abs(x+r)>19;
      m.face(ring(.47,5.73,0),cool?'enamel/344043':plum);
      m.face(ring(.33,4.46,.016),cool?'enamel/2a5859':'enamel/81493a');
      for(const [w,l,d] of [[.46,5.6,.023],[.33,4.46,.044]]){
        const corners=ring(w,l,d);
        for(let i=0;i<4;i++)m.rod(corners[i],corners[(i+1)%4],.043,i%2?gilt:bronze);
      }
      m.face(ring(.066,2.65,.028),F.gold);
    }
  }
  // A fan of coloured glass closes the opening above each end wall.
  for(const s of sides)m.at(0,5.68,s*25.84,s>0?PI:0,()=>{
    m.panel(0,1.4,0,32,2.9,ink);
    const p=(r,t,d)=>[15.7*cos(t)*r,2.69*cos(PI/2*cos(t))*r,d];
    turn(36,(a,b,i)=>{
      m.face([[0,0,.03],p(1,a,.03),p(1,b,.03)],i%2?jade:ink);
      m.face([p(.23,(a+b)/2,.05),p(.86,a,.05),p(1,(a+b)/2,.05),p(.86,b,.05)],i%2?gilt:bronze);
      m.rod(p(.16,a,.08),p(1,a,.08),.044,F.gold);
      m.rod(p(.83,a,.09),p(.83,b,.09),.041,honey);
    },PI);
  });
  for(const [x,z] of [[-4.5,8.7],[2.3,5.4],[9.7,8.7]]){
    m.rod([x,5.78,z],[x,8.5,z],.025,bronze);
    m.drum(x,5.74,z,.06,.06,.18,.14,.14,12,opal);
  }
}

// Bronze and alabaster leaves wrap the practical sconces on both faces of the partitions.
function sconce(m){
  for(const s of sides){
    for(let i=0;i<3;i++){
      const x=.23+i*.18, y=.64-i*.081;
      const blade=[[.07,-.29],[x-.069,y-.18],[x,y],[x+.063,y-.24]].map(([a,b])=>[a*s,b,.247+i*.014]);
      m.face(s<0?blade:blade.reverse(),i===1?bronze:gilt);
    }
    m.rod([s*.04,-.36,.28],[s*.22,.22,.34],.022,F.gold);
  }
  m.drum(0,-.65,.32,.01,.01,.34,.106,.10,8,gilt);
  m.drum(0,.26,.35,.192,.18,.054,.202,.197,8,bronze);
}

function colonnade(m){
  turned(m,24,[[.37,.67],[.47,.72,bronze],[.48,.76,gilt],[.42,.87,ink],[.44,.92,gilt],
    [.39,1.04,jade],[.37,1.07,F.gold],[.337,3.03,ink],[.39,3.11,gilt],[.407,3.235,jade],[.53,3.45,gilt]]);
  turn(12,(a,b,i)=>{
    const c=(a+b)/2;
    m.rod(polar(.375,c,1.06),polar(.352,c,3.1),.019,i%3===0?honey:gilt,6);
    m.face([polar(.36,c,2.79),polar(.41,b,3.24),polar(.51,c,3.48),polar(.41,a,3.24)],i%2?jade:bronze);
  });
  // Layered fronds above the urn. Segment the leaf on either side of its curved spine.
  m.at(0,0,2,0,()=>{
    turned(m,24,[[.36,.03],[.42,.055,F.gold],[.44,.12,bronze],[.54,.51,jade],[.55,.56,F.gold],[.53,.60,ink]]);
    turn(16,(a,b,i)=>{
      m.rod(polar(.433,a,.11),polar(.547,a,.51),.016,gilt);
      m.at(.09,2.87,0,b+.12,()=>{
        const p=(t,s)=>[s*.16*sin(t*PI),1.95*t-(2.64-.39*(i%3))*t*t,1.49*t];
        for(let j=0;j<7;j++)for(const s of sides){
          const u=j/7,v=(j+1)/7,q=p(v,s*.45);q[1]-=.085;
          const strip=[p(u,0),p(v,0),p(u+.045,s)];
          if(j<6)strip.splice(2,0,q);
          // Split before reversing so the two sides share a diagonal on each curved panel.
          for(let k=2;k<strip.length;k++){
            const tri=[strip[0],strip[k-1],strip[k]];
            m.face(s<0?tri.reverse():tri,i%2?'foliage/518967':'foliage/7eaa76');
            m.face(tri.reverse(),'foliage/3b694e');
          }
        }
      });
    });
  });
}

function chair(m){
  turned(m,16,[[.078,.20],[.115,.21,bronze],[.123,.24,F.gold],[.123,.39,F.dark],[.257,.475,gilt]]);
  m.at(0,.94,-.38,PI,()=>{
    m.panel(0,0,0,.573,.237,F.gold);
    m.panel(0,0,.005,.55,.216,'leather/68273d');
    for(const s of sides){
      for(let j=0;j<3;j++)m.panel(s*(.11+j*.05),0,.011,.009,.137-j*.038,gilt);
      m.rod([s*.303,-.133,.004],[s*.303,.127,.004],.016,bronze,6);
    }
    m.face([[0,-.082,.012],[.083,0,.012],[0,.082,.012],[-.083,0,.012]],gilt);
    m.face([[0,-.051,.016],[.052,0,.016],[0,.051,.016],[-.052,0,.016]],jade);
  });
}

function cabinet(m){
  // Keep the header, tilted screen, stepper lever and control deck clear.
  m.panel(0,.674,.466,1.16,.221,bronze);
  m.panel(0,.674,.477,1.12,.18,ink);
  for(const s of sides){
    for(let j=-1;j<=1;j++)m.panel(s*.333,.675+j*.044,.487,.37-.097*Math.abs(j),.013,gilt);
    m.rod([s*.594,.049,.437],[s*.594,.857,.476],.026,F.gold);
    m.box(s*.612,2.192,.14,.072,.32,.146,bronze);
    m.box(s*.612,2.198,.225,.035,.25,.027,honey);
  }
  m.face([[0,.594,.484],[.093,.675,.484],[0,.751,.484],[-.093,.675,.484]],gilt);
  turn(12,(a,b,i)=>{
    const p=t=>[.54*cos(t),2.12+.296*sin(t),-.13];
    m.face([[0,2.12,-.13],p(a),p(b)],i%2?jade:ink);
    m.rod(p(a),p(b),.021,gilt);
  },PI);
}

function endPanel(m){
  // Set into the seam between two cabinets, clear of the stepper's arm.
  m.panel(0,1.08,0,.817,1.923,bronze);
  m.panel(0,1.08,.011,.754,1.853,ink);
  for(const s of sides)for(let i=0;i<3;i++){
    const x=s*(.073+.117*i),y=1.90-i*.144;
    m.face([[x,.982-i*.14,.024],[x+.051,y-.13,.024],[x,y,.024],[x-.051,y-.13,.024]],i===1?F.gold:jade);
    m.rod([x,.31,.027],[x,.927-i*.14,.027],.014,gilt);
  }
  m.face([[0,.80,.04],[.136,1.04,.04],[0,1.28,.04],[-.136,1.04,.04]],gilt);
  m.face([[0,.89,.05],[.081,1.04,.05],[0,1.19,.05],[-.081,1.04,.05]],opal);
}

function gallery(m){
  // Gilded corner fans soften the long aisles without lowering the sightline to the signs.
  for(const s of sides){
    m.box(s*4.53,5.29,0,.40,.24,11.48,ink);
    m.box(s*4.53,5.157,0,.076,.037,11.51,F.gold);
    for(const z of sides){
      const fan=(a,r,y)=>[s*(4.47-r*cos(a)),y,z*(5.59-r*sin(a))];
      turn(10,(a,b,i)=>{
        const leaf=[fan(0,0,5.13),fan(a,2.87,5.13),fan(b,2.87,5.13)];
        m.face(s===z?leaf:leaf.reverse(),i%2?jade:ink);
        m.rod(fan(a,.54,5.07),fan(a,2.86,5.07),.042,F.gold);
        m.rod(fan(a,2.87,5.075),fan(b,2.87,5.075),.061,bronze);
        m.rod(fan(a,2.66,5.075),fan(b,2.66,5.075),.027,honey);
      },PI/2);
    }
  }
}

function pendant(m){
  // Light wells mark both long aisles on each side of the pit.
  turned(m,24,[[.02,3.78],[.24,3.96,F.gold],[.53,4.01,opal],[.66,4.13,bronze],[.69,4.20,honey],
    [.69,4.29,gilt],[.15,4.43,ink],[.06,4.52,F.gold],[.06,4.86,bronze],[1.23,4.98,jade],[1.27,5.10,F.gold]]);
  turn(12,(a,b,i)=>{
    m.rod(polar(.58,a,4.22),polar(.96,a,4.96),.028,F.gold);
    m.rod(polar(.14,a,4.83),polar(1.2,a,4.94),.022,i%2?F.gold:honey);
  });
}

export async function buildFiligree(layout,families,vault,sconces){
  const root=new Group();
  root.name='Grand Promenade';
  function batch(name,placements,draw){
    const m=new Model();
    m.section=name;draw(m);
    if(!placements)m.bake(layout.lights,layout.colliders);
    m.finish(root,placements);
  }
  batch('Marquetry',null,m=>{lobby(m);coffers(m,vault);concourseGilt(m,layout.cashiers,cameo);});
  batch('Lights',[[0,18.7,0,5.7],[0,5.6,0,5.95],[0,-6.2,0,5.95]],chandelier);
  batch('Promenade',sides.map(s=>[s*6.4,13,0]),colonnade);
  batch('Wall lamps',sconces,sconce);
  const tables=layout.stations.filter(s=>s.kind==='table');
  batch('Chair backs',tables.flatMap(t=>t.seats.map(s=>[...s.position,s.yaw])),chair);
  for(const long of [true,false]){
    const places=tables.filter(t=>(t.bounds[3]-t.bounds[0]>3.5)===long).map(({target:[x,,z]})=>[x,z,0]);
    if(long)places.push([9.7,9.5,0]);
    batch(long?'Long rails':'Round rails',places,m=>turned(m,48,[[1.02,.848],[1.085,.857,bronze],[1.093,.883,gilt],
      [1.093,.93,'leather/55262c'],[1.105,.943,bronze],[1.106,.966,F.gold]],long?2.05/1.1:1.5/1.1));
  }
  const slots=[],ends=[];
  for(const [family,{placements}] of families)if(family!=='terminal'){
    for(const [x,z] of placements)for(let i=-2;i<=2;i++)slots.push([x+i*1.49,z,0],[x+i*1.49,z-.79,PI]);
    for(const [x,z] of placements)for(const s of sides)ends.push([x+s*3.646,z-.395,s*PI/2]);
  }
  batch('Cabinet wings',slots,cabinet);
  batch('Cabinet ends',ends,endPanel);
  const aisles=[-38.1,-27.2,27.2,38.1];
  batch('Gallery pendants',aisles.flatMap(x=>[-24,-12,0,12,24].map(z=>[x,z,0])),pendant);
  batch('Gallery fans',aisles.flatMap(x=>[-18,-6,6,18].map(z=>[x,z,0])),gallery);
  let triangles=0,calls=0;
  for(const mesh of root.children){
    const passes=['crystal','glass'].includes(mesh.material.name)?2:1;
    triangles+=passes*mesh.geometry.index.count/3*(mesh.count??1);
    calls+=passes;
  }
  const data=await new GLTFExporter().parseAsync(root,{binary:true});
  if(triangles>170000||calls>60||data.byteLength>5e6)throw Error(`Detail pack exceeds allocation: ${triangles} triangles, ${calls} draws, ${data.byteLength} bytes`);
  writeAsset('filigree.glb',Buffer.from(data),'Original Grand Promenade glasswork, cashier medallions and VIP salon inlays','tools/art/resort/filigree.mjs','2026-12-27');
  console.log('Desktop detailing:',triangles,'triangles,',calls,'draws,',data.byteLength,'bytes.');
}
