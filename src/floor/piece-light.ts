import { Mesh, MeshBasicMaterial, type Group } from 'three';
import { GouraudMaterial } from '../render/gouraud-material.ts';
import { tiers } from '../render/lights.ts';

export function lightPhysicalPieces(group:Group,tier:keyof typeof tiers) {
  const converted=new Map<MeshBasicMaterial,GouraudMaterial>();
  group.traverse(mesh=>{
    if(!(mesh instanceof Mesh)||mesh.userData.display||!(mesh.material instanceof MeshBasicMaterial))return;
    const source=mesh.material;
    if(source.transparent)return;
    let target=converted.get(source);
    if(!target){
      target=new GouraudMaterial(tiers[tier].lights,source.color.getHex(),{
        ambient:0xcbc3b3,sheen:.035,palette:source.map??undefined,vertexColors:source.vertexColors,
      });
      converted.set(source,target);
      // The geometry keeps ownership of its map through the replacement material.
      const texture=source.map;
      if(texture)target.addEventListener('dispose',()=>texture.dispose());
      source.dispose();
    }
    mesh.material=target;
  });
  return Array.from(converted.values());
}
