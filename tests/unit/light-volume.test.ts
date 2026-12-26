import {expect,it} from 'vitest';
import {lightVolume,traceGrid,type LightScene} from '../../src/render/light-volume.ts';
import { BoxGeometry, Group, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, MeshBasicMaterial } from 'three';
import { extractSurfaces, keepIslands } from '../../src/render/resort-rays.ts';

const scene:LightScene = {
  bounds:[-1,-1,2,2],
  lights:[
    {position:[0,1,0],color:0xffcc77,range:4,intensity:1},
    {position:[1,1,1],color:0x00ffcc,range:4,intensity:1},
  ],
  meshes:[{
    finish:'carpet', vertices:new Float32Array([0,0,0, 1,0,0, 0,0,1, 1,0,1]),
    colors:new Uint8Array(12).fill(255),indices:new Uint16Array([0,1,2,1,3,2]),
    transforms:new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1, 1,0,0,0,0,1,0,0,0,0,1,0,1,1,0,1]),
  }],
};

it('voxelizes both faces of a tiled square and places the translated instance at its true elevation',()=>{
  const {cells}=lightVolume(scene), {nx,ny}=traceGrid(scene.bounds);
  const cell=(x:number,y:number,z:number)=>cells.slice(4*(x+nx*(y+ny*z)),4*(x+nx*(y+ny*z))+4);
  for(let x=10;x<15;x++)for(let z=10;z<15;z++){
    expect([...cell(x,5,z)]).toEqual([42,10,12,1]);
    expect(cell(x+5,10,z)).toEqual(cell(x,5,z));
    expect(cell(x,10,z)[3]).toBe(0);
  }
});

it('orders nearby lamps, packs linear light and preserves the emissive finish regardless of mesh order',()=>{
  const mesh=scene.meshes[0]!;
  const sign={...mesh, finish:'neon'};
  const {cells,lamps,near}=lightVolume({...scene,meshes:[sign,mesh]});
  expect(cells).toEqual(lightVolume({...scene,meshes:[mesh,sign]}).cells);
  expect(cells.some((v,i)=>i%4===3 && v===255)).toBe(true);
  expect([...near.slice(24,28)]).toEqual([1,2,0,0]);
  expect([...near.slice(72,76)]).toEqual([2,1,0,0]);
  expect([...lamps.slice(0,8)]).toEqual(Array(8).fill(0));
  expect(lamps[13]).toBeCloseTo(.8**2.2);
});

it('keeps off-camera islands in world space and respects the active cast cutouts',()=>{
  const root=new Group(), box=new BoxGeometry(), mat=new MeshBasicMaterial();
  mat.name='brass'; root.position.x=9;
  const rgba=new Uint8Array(96);
  rgba.set([48,11,17,0,173,227,49,0]);
  box.setAttribute('color',new InterleavedBufferAttribute(new InterleavedBuffer(rgba,4),3,0,true));
  box.setDrawRange(0,12);
  const banks=new InstancedMesh(box,mat,2);
  root.add(banks);
  banks.setMatrixAt(1,new Matrix4().makeTranslation(2,0,0));
  const original=keepIslands(root);
  banks.count=1;
  banks.setMatrixAt(0,new Matrix4().makeTranslation(2,0,0));
  const [batch]=extractSurfaces([root],original);
  expect([...batch!.colors.slice(0,6)]).toEqual([48,11,17,173,227,49]);
  expect(batch!.indices).toHaveLength(12);
  expect(batch!.transforms[12]).toBe(9);
  expect(batch!.transforms[28]).toBe(11);
  box.setDrawRange(0,0);
  expect(extractSurfaces([root],original)).toHaveLength(0);
});
