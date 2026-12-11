import { Box3, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Object3D, type Vector3 } from 'three';

// Each room and its doorway approach, including room for the shoulder-camera arm.
type Bounds = [left:number, bottom:number, right:number, top:number];
const rooms: Record<string,[Bounds,Bounds]> = {
  vip:   [[-16.5,-26.5,-3.5,-10],[-15.9,-11,-5.9,-3]],
  citrus:[[-4.5,-26.5,4.5,-10],[-5,-11,5,-3]],
  onsen: [[3.5,-26.5,16.5,-10],[4.2,-11,14.2,-3]],
  book:  [[7.3,12.82,16.5,20.6],[2,15.5,8.8,20.2]],
  keno:  [[7.3,19.6,16.5,26.4],[2,20.5,8.8,25]],
};
const contains=(box:Bounds,camera:Vector3)=>camera.x>=box[0] && camera.z>=box[1] && camera.x<=box[2] && camera.z<=box[3];

// A slot island can straddle a frustum edge, causing its whole gallery batch to
// draw from inside the baths. Drop instances wholly behind the uninterrupted
// north section of each gallery wall. Retain the original transforms for exits.
function galleryIslands(mesh: InstancedMesh) {
  mesh.geometry.computeBoundingBox();
  mesh.computeBoundingSphere();
  const islands=Array.from({length:mesh.count},(_,i)=>{
    const transform=new Matrix4();
    mesh.getMatrixAt(i,transform);
    const box=new Box3().copy(mesh.geometry.boundingBox!).applyMatrix4(transform).applyMatrix4(mesh.matrixWorld);
    return {transform,box,visible:true};
  });
  return (camera: Vector3)=>{
    let changed=false;
    for (const island of islands) {
      const {min,max}=island.box;
      const wall=max.x<0 ? -15.91 : 15.91;
      const far=wall<0 ? min.x : max.x;
      const t=(wall-camera.x)/(far-camera.x);
      // For a camera south of the wall end, the ray to this far corner
      // crosses at the most southerly z of the entire island.
      const beyondWall=wall<0 ? max.x<wall : min.x>wall;
      const hidden=beyondWall && Math.abs(camera.x)<15.7 && camera.y>=0 && camera.y<3.9 &&
        camera.z>=-25.75 && camera.z< -3 && min.y>=0 && max.y<3.9 && min.z>=-25.75 &&
        max.z< -10.45 && t>0 && t<1 && (camera.z<=-10.45 || camera.z+t*(max.z-camera.z)<-10.45);
      if (island.visible===hidden) {island.visible=!hidden; changed=true;}
    }
    if (changed) {
      mesh.count=0;
      for (const island of islands) if (island.visible) mesh.setMatrixAt(mesh.count++,island.transform);
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

export function installCastRooms(floor: Object3D, scenery: Object3D) {
  const islands: ReturnType<typeof galleryIslands>[]=[];
  floor.updateMatrixWorld(true);
  floor.traverse(node=>{
    if (node instanceof InstancedMesh) islands.push(galleryIslands(node));
    if (node instanceof Mesh) node.renderOrder=-2;
    if (node instanceof Mesh && typeof node.userData.castDrawCount==='number') {
      node.geometry.setDrawRange(0,node.userData.castDrawCount);
      if (node.userData.castDrawCount===0) node.visible=false;
    }
  });
  const batches=Object.entries(rooms).map(([id,[room,approach]])=>{
    const nodes: Object3D[]=[];
    scenery.traverse(node=>{if (node.userData.castRoom===id) nodes.push(node);});
    return {room,approach,nodes};
  });
  // Draw the tiled interior first. A depth-only copy of the actual water
  // footprint then masks submerged guests, including distant instanced bathers.
  // The translucent water itself remains a normal late pass over the tile.
  const depth=new MeshBasicMaterial({colorWrite:false});
  const water: Mesh[]=[];
  scenery.traverse(node=>{
    if (!(node instanceof Mesh)) return;
    node.renderOrder=-2;
    if (node.material.name==='water') water.push(node);
  });
  for (const surface of water) {
    const mask=new Mesh(surface.geometry,depth);
    mask.name='Bath waterline';
    mask.position.y=-.012;
    mask.renderOrder=-1;
    mask.raycast=()=>{};
    surface.add(mask);
  }
  floor.add(scenery);
  return (camera: Vector3)=>{
    for (const update of islands) update(camera);
    for (const {room,approach,nodes} of batches) {
      const visible=contains(room,camera) || contains(approach,camera);
      for (const node of nodes) node.visible=visible;
    }
  };
}
