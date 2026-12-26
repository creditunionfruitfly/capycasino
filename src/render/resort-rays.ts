import { InstancedMesh, Matrix4, Mesh, type Object3D } from 'three';
import { traceGrid, type LightMesh, type LightScene, type lightVolume } from './light-volume.ts';

export type Volume = ReturnType<typeof lightVolume>;
export type LightLayout = Omit<LightScene,'meshes'>;

// Cull the gallery for the camera only. Rays still see the full island set.
export function keepIslands(root: Object3D) {
  const originals = new WeakMap<InstancedMesh,Float32Array>();
  root.traverse(node => {
    if (node instanceof InstancedMesh) originals.set(node, node.instanceMatrix.array.slice() as Float32Array);
  });
  return originals;
}

export function extractSurfaces(roots: Object3D[], originals: ReturnType<typeof keepIslands>) {
  const meshes: LightMesh[] = [];
  const matrix = new Matrix4();
  for(const root of roots){
    root.updateMatrixWorld(true);
    root.traverse(node => {
      if(!(node instanceof Mesh) || Array.isArray(node.material)) return;
      const g=node.geometry, finish=node.material.name;
      const color=g.getAttribute('color'), vertices=g.getAttribute('position');
      if(!finish || !color || !g.index || !vertices || !g.drawRange.count ||
        ['water','steam','crystal','glass'].includes(finish))return;
      const source = node instanceof InstancedMesh ? originals.get(node) ?? node.instanceMatrix.array : undefined;
      const transforms = new Float32Array(source?.length ?? 16);
      if(source)for(let i=0;i<source.length;i+=16){
        matrix.fromArray(source,i).premultiply(node.matrixWorld).toArray(transforms,i);
      } else node.matrixWorld.toArray(transforms);
      const { start, count }=g.drawRange;
      meshes.push({vertices:vertices.array,indices:g.index.array.subarray(start,start+count),
        colors:color.array,transforms,finish});
    });
  }
  return meshes;
}

export function prepareVolume(roots: Object3D[], layout: LightLayout, originals: ReturnType<typeof keepIslands>, signal:AbortSignal) {
  const grid=traceGrid(layout.bounds);
  return new Promise<Volume & {grid:typeof grid}>((resolve,reject)=>{
    const worker=new Worker(new URL('./light-worker.ts',import.meta.url),{type:'module'});
    const finish=()=>{worker.terminate();signal.removeEventListener('abort',abort);};
    const abort=()=>{finish();reject(signal.reason);};
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort);
    worker.onmessage=({data}:MessageEvent<Volume>)=>{finish();resolve({...data,grid});};
    worker.onerror=event=>{event.preventDefault();finish();reject(Error('Lighting worker unavailable'));};
    try {
      worker.postMessage({meshes:extractSurfaces(roots,originals),lights:layout.lights,bounds:layout.bounds});
    } catch(error) {finish();reject(error);}
  });
}
