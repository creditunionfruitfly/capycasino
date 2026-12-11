import { InstancedMesh, Mesh, Vector3, type Scene } from 'three';
import type { Station } from './resort-seating.ts';

// The floor GLB batches its illustrative cards and dice with other furniture.
// Degenerate just the affected triangles in-place and restore on departure.
export function clearTableIllustrations(scene:Scene,station:Station) {
  const [x,,z]=station.target,restore:(()=>void)[]=[],point=new Vector3();
  scene.traverse(obj=>{
    if(!(obj instanceof Mesh)||obj instanceof InstancedMesh)return;
    const cards=/cards$/i.test(obj.name),amber=/glass$|enamel$/i.test(obj.name);
    if(!cards&&!amber)return;
    const geom=obj.geometry,idx=geom.index,pos=geom.getAttribute('position');
    if(!idx||!pos)return;
    const changed:{at:number;value:number}[]=[];
    function within(v:number){
      point.fromBufferAttribute(pos!,v).applyMatrix4(obj!.matrixWorld);
      if(cards)return Math.abs(point.y-1.056)<.002&&Math.abs(point.x-x)<2.1&&Math.abs(point.z-z)<1;
      return Math.abs(point.x-x)<.43 && Math.abs(point.z-z-.04)<.085 && point.y>=1.051 && point.y<1.22;
    }
    if(amber&&!(station.label.toLowerCase().includes('craps')||station.label.toLowerCase().includes('sic bo')))return;
    for(let i=0;i<idx.count;i+=3){
      const first=idx.getX(i);
      if(!within(first)||!within(idx.getX(i+1))||!within(idx.getX(i+2)))continue;
      for(const j of [i+1,i+2]){changed.push({at:j,value:idx.getX(j)});idx.setX(j,first);}
    }
    if(changed.length){
      idx.needsUpdate=true;
      restore.push(()=>{for(const e of changed)idx.setX(e.at,e.value);idx.needsUpdate=true;});
    }
  });
  return ()=>restore.forEach(f=>f());
}
