import { expect, it } from 'vitest';
import { PlayClock } from '../../src/core/clock.ts';
import { clockSeconds, clockText } from '../../src/heat/security.ts';

it('keeps the office dial on the last second until release and permits long repeat visits',()=>{
  const hz=PlayClock.hz;
  const remaining=[105*60*hz,300*hz,60*hz+1,60*hz,1,0,-1];
  expect(remaining.map(clockSeconds).map(clockText)).toEqual(['105:00','05:00','01:01','01:00','00:01','00:00','00:00']);
});
