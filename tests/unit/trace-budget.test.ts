import {expect,it} from 'vitest';
import {TraceBudget,traceSize} from '../../src/render/trace-budget.ts';

it('limits full resolution and secondary rays independently, including tiny resizes',()=>{
  expect(traceSize(0,0,0)).toEqual({w:1,h:1,raysX:1,raysY:1});
  expect(traceSize(1280,720,0)).toMatchObject({w:1280,h:720});
  const {w,h,raysX,raysY}=traceSize(3840,2160,0);
  expect(w*h).toBeLessThan(2_310_000);
  expect(raysX*raysY).toBeLessThan(101_000);
  expect(w/h).toBeCloseTo(16/9,2);
});

it('backs off rays before full-frame detail and ignores isolated slow frames',()=>{
  const budget=new TraceBudget();
  for(let i=0;i<180;i++)budget.sample(i%20?16.67:100);
  expect(budget.level).toBe(0);
  for(let i=0;i<45;i++)budget.sample(33);
  expect(budget.level).toBe(1);
  expect(traceSize(1280,720,budget.level)).toMatchObject({w:1280,h:720});
  for(let i=0;i<5;i++)budget.sample(110);
  expect(budget.level).toBe(2);
  expect(traceSize(1280,720,budget.level)).toMatchObject({w:1088,h:612});
});
