import {it,expect} from 'vitest';
import {PerspectiveCamera} from 'three';
import {resortVapor} from '../../src/floor/resort-vapor.ts';

it('keeps vapor ready but hidden when an office feed draws before the first floor frame',()=>{
  for(const tier of ['low','phone','desktop'] as const){
    const camera=new PerspectiveCamera();
    const vapor=resortVapor({ashtrays:[[0,0,-1]]},tier);
    const {batch}=vapor;
    expect(batch.count).toBe(0);
    expect(batch.visible).toBe(false);
    const colors=batch.instanceColor;
    expect(colors?.count).toBe(batch.instanceMatrix.count);
    vapor.update(camera,0,false);
    expect(batch.visible).toBe(true);
    expect(batch.count).toBe(1);
    expect(batch.instanceColor).toBe(colors);
    expect(colors!.getX(0)).toBe(1);
    camera.position.z=60;
    vapor.update(camera,1,true);
    expect(batch.count).toBe(0);
    expect(batch.visible).toBe(false);
    expect(batch.instanceColor).toBe(colors);
  }
});
