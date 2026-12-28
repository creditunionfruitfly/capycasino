import {it,expect} from 'vitest';
import {cash,parsePayment,countdown} from '../../src/debt/format.ts';

it('records exact amounts and rejects malformed, null and unsafe payments',()=>{
  for(const raw of ['12','12.0',' 12.00 '])expect(parsePayment(raw)).toBe(1200);
  expect(parsePayment('0.01')).toBe(1);
  expect(parsePayment('0.29')).toBe(29);
  for(const raw of ['','-1','0','12.009','2e4','99999999999999','Infinity','0.0','1,000'])expect(parsePayment(raw)).toBeUndefined();
  expect(cash(-1000007)).toBe('−CB$ 10,000.07');
  expect(countdown(60*30)).toBe('1∶00');
  expect(countdown(1)).toBe('0∶01');
});
