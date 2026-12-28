import { expect, it } from 'vitest';
import { quietArea } from '../../src/debt/quiet-area.ts';

it('keeps collections out of the Ledger office and time out, including their thresholds',()=>{
  expect(quietArea(-10.75,-5.42)).toBe(true);
  expect(quietArea(-8.15,-2)).toBe(true);
  expect(quietArea(-9.5,17.28)).toBe(true);
  expect(quietArea(-7.8,18.72)).toBe(true);
  expect(quietArea(-7.79,17.28)).toBe(false);
  expect(quietArea(-12.7,21.5)).toBe(false);
  expect(quietArea(-12.7,-15.05)).toBe(false);
  expect(quietArea(-15,-9.18)).toBe(true);
});

it('keeps the public side of the velvet rope and the salon open to enforcers',()=>{
  for(const x of [-11.9,-10.4,-8.4]){
    expect(quietArea(x,-7.9)).toBe(true);
    expect(quietArea(x,-8.9)).toBe(false);
    expect(quietArea(x,-9.25)).toBe(false);
    expect(quietArea(x,-10.5)).toBe(false);
  }
});
