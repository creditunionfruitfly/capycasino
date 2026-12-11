import { CanvasTexture, SRGBColorSpace, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Object3D, SphereGeometry, Vector3 } from 'three';

export interface CueMark { type:'grip'|'contact'|'release'; time:number; hand:'l'|'r'|'both' }
export interface GripEvent { actor:string; station?:string; action:string; mark:CueMark; position:number[] }
const cards=/deal|pitch|burn|peek|flip|squeeze|muck|board|split|reveal|riffle|strip|box-deck|war-redeal/;
const chips=/chip-|color-up|pay-out|commission|sweep|clear-layout|dolly-place/;
function wheelFace(sectors:number,inner:number,outer:number,large:boolean) {
  const positions:number[]=[],colors:number[]=[], palette=(large?[0x88364b,0x202a35,0x487f75,0x694638]:[0x3c8173,0x85303b,0x271e27]).map(c=>new Color(c));
  const vertex=(i:number,r:number,c:Color)=>{
    const angle=i*2*Math.PI/sectors;positions.push(Math.sin(angle)*r,Math.cos(angle)*r,0);colors.push(c.r,c.g,c.b);
  };
  for(let i=0;i<sectors;i++){
    const color=palette[large?i%4:i===0?0:1+i%2]!;
    for(const [j,r] of [[i,inner],[i+1,inner],[i+1,outer],[i,inner],[i+1,outer],[i,outer]])vertex(j!,r!,color);
  }
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  return new Mesh(geometry,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}));
}
export function cueProps(root:Object3D) {
  const card=new BoxGeometry(.106,.008,.148), chip=new CylinderGeometry(.039,.039,.035,10);
  const die=new BoxGeometry(.035,.035,.035), ball=new SphereGeometry(.025,8,5);
  const stick=new CylinderGeometry(.014,.022,1.4,7), cup=new CylinderGeometry(.085,.055,.15,10);
  const ticket=new BoxGeometry(.09,.004,.15), pencil=new CylinderGeometry(.006,.006,.13,6);
  const shapes=[
    {pattern:cards,geometry:card,color:0xf5ecd4}, {pattern:chips,geometry:chip,color:0xb44b39},
    {pattern:/offer-dice/,geometry:die,color:0xf7ebca}, {pattern:/ball-launch|keno-draw/,geometry:ball,color:0xfcebb7},
    {pattern:/stick-/,geometry:stick,color:0xb28a58},{pattern:/cup-/,geometry:cup,color:0xb98b52},
    {pattern:/ticket-/,geometry:ticket,color:0xe5d1a1},
  ].map(s=>({...s,material:new MeshBasicMaterial({color:s.color})}));
  const back=document.createElement('canvas');back.width=64;back.height=96;
  const paint=back.getContext('2d')!;
  paint.fillStyle='#f8ecd3';paint.fillRect(0,0,64,96);paint.fillStyle='#8d3447';paint.fillRect(4,4,56,88);
  paint.strokeStyle='#f2ca83';paint.lineWidth=2;paint.strokeRect(8,8,48,80);
  paint.beginPath();paint.moveTo(32,18);paint.lineTo(51,48);paint.lineTo(32,78);paint.lineTo(13,48);paint.closePath();paint.stroke();
  const texture=new CanvasTexture(back);texture.colorSpace=SRGBColorSpace;shapes[0]!.material.map=texture;
  const prop:Mesh=new Mesh(card,shapes[0]!.material), release=new Vector3(); prop.visible=false; root.add(prop);
  const paper=new Mesh(ticket,shapes[6]!.material),pen=new Mesh(pencil,new MeshBasicMaterial({color:0xdfab4a}));
  paper.visible=pen.visible=false;root.add(paper,pen);
  const rotor=wheelFace(37,.442,.675,false), wheel=wheelFace(54,.245,1.375,true);
  rotor.visible=wheel.visible=false;root.add(rotor,wheel);
  return {
    hide(){prop.visible=rotor.visible=wheel.visible=paper.visible=pen.visible=false;},
    spin(action:string,time:number,contact:number,station?:number[]) {
      if(time<contact)return;
      const elapsed=time-contact, angle=5*(1-Math.exp(-elapsed*2.7));
      if(action==='rotor-spin' && station){
        rotor.visible=true;rotor.position.set(station[0]!-1.05,1.216,station[2]!);
        rotor.rotation.set(-Math.PI/2,0,angle);
      } else if(action==='wheel-spin'){
        wheel.visible=true;wheel.position.set(-4.75,2.28,17.075);wheel.rotation.z=angle;
      } else if(action==='ball-launch' && station){
        prop.visible=true;prop.geometry=ball;prop.material=shapes[3]!.material;
        prop.position.set(station[0]!-1.05+.68*Math.sin(angle*2),1.23,station[2]!+.68*Math.cos(angle*2));
      }
    },
    show(action:string,time:number,marks:CueMark[],grip:Object3D,atRelease:()=>Vector3,target:Vector3,yaw:number) {
      const shape=shapes.find(s=>s.pattern.test(action));
      const grab=marks.find(m=>m.type==='grip'), drop=marks.find(m=>m.type==='release');
      if(action==='ticket-write'){
        paper.visible=true;paper.position.copy(target);paper.rotation.y=yaw;
        if(grab && drop && time>=grab.time && time<=drop.time){
          pen.visible=true;grip.getWorldPosition(pen.position);pen.rotation.set(.24,yaw,.26,'YXZ');
        }
        return;
      }
      if (!shape || !grab || time<grab.time) {prop.visible=false; return;}
      prop.visible=true;prop.geometry=shape.geometry;prop.material=shape.material;
      grip.getWorldPosition(prop.position);grip.getWorldQuaternion(prop.quaternion);
      if(shape.geometry===stick){
        prop.rotation.set(Math.PI*.48,yaw,0,'YXZ');prop.translateY(.48);
      } else if(shape.geometry===card){
        prop.rotation.set(-.36,yaw,0,'YXZ');prop.translateZ(.07);prop.position.y+=.035;
      }
      if (drop && time>=drop.time && shape.geometry!==stick && shape.geometry!==cup) {
        release.copy(atRelease()); const mix=Math.min(1,(time-drop.time)/.28);
        prop.position.lerpVectors(release,target,mix); prop.position.y+=Math.sin(mix*Math.PI)*.06;
        prop.rotation.set(0,0,0);
      }
    },
  };
}
