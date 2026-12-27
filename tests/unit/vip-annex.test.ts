import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { installCastRooms } from '../../src/floor/cast-rooms.ts';
import { traceGrid } from '../../src/render/light-volume.ts';

describe('expanded VIP wing',()=>{
  it('retains the private room at the north spring, culls the far gallery and restores it on exit',()=>{
    const floor=new Group(),cast=new Group(),vip=new Group(),bar=new Group();
    vip.userData.castRoom='vip';bar.userData.castRoom='citrus';cast.add(vip,bar);
    const banks=new InstancedMesh(new BoxGeometry(1,1,1),new MeshBasicMaterial(),2);
    banks.setMatrixAt(0,new Matrix4().makeTranslation(-25,1,-18));
    banks.setMatrixAt(1,new Matrix4().makeTranslation(-25,1,9));
    floor.add(banks);
    const update=installCastRooms(floor,cast);
    for(const z of [-11.4,-22,-30.7,-33.35]){
      update(new Vector3(-7.4,1.5,z));
      expect(vip.visible).toBe(true);expect(bar.visible).toBe(false);
      expect(banks.count).toBe(1);
    }
    update(new Vector3(-25,1.5,-20));
    expect(banks.count).toBe(2);expect(vip.visible).toBe(false);
    update(new Vector3(-11,1.5,-4));expect(vip.visible).toBe(true);
  });
  it('keeps the secondary ray volume inside the existing Ultra texture limit',()=>{
    const g=traceGrid([-50,-34,50,26]);
    expect([g.nx,g.ny,g.nz]).toEqual([510,50,310]);
    expect(Math.max(g.nx,g.ny,g.nz)).toBeLessThanOrEqual(510);
  });
});
