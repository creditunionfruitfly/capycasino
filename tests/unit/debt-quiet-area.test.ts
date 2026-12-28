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
});
