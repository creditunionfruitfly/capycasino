import { expect,test } from 'vitest';
import { shift,type JobId,type Order } from '../../src/labor/shift.ts';
import { announce,buttons,touch } from '../../src/labor/guide.ts';

const start=(id:JobId)=>shift(id,'arcade',511,{assist:true,toggle:true},()=>{});
function tap(r:Order,x:number,y:number){
  const action=touch(r,x,y);
  if(!action)throw Error('Missed a marked target');
  r.input(action);
}

test('the five landing lanes cover the same slots as their buttons',()=>{
  const {order:r}=start('griddle-stack');
  if(r.id!=='griddle-stack')throw Error();
  for(let i=0;i<5;i++){
    tap(r,306+142*i,221);
    expect(r.lane).toBe(i);expect(buttons(r)[i]?.selected).toBe(true);
  }
  expect(touch(r,113,50)).toBeUndefined();
});
test('the courier can steer in the cycleway and tap the bell at each stop',()=>{
  const s=start('bento-by-bike'),r=s.order;
  if(r.id!=='bento-by-bike')throw Error();
  const lane=(r.cart+1)%3;
  tap(r,918,191+74*lane);
  while(r.tick<r.arrival(r.target))s.step();
  expect(announce(r)).toContain('Ring now');
  tap(r,390,163+74*lane);
  expect(r.score).toBe(2);
});
test('the mop grabs at the head then sweeps through the tiles',()=>{
  const {order:r}=start('mop-sweep');
  if(r.id!=='mop-sweep')throw Error();
  r.advance({x:1,y:0});
  expect(r.sweeping).toBe(true);
  r.advance({x:0,y:0});
  expect(r.sweeping).toBe(false);
  tap(r,r.x,r.y);
  expect(r.sweeping).toBe(true);
  for(const {x,y} of r.sections.flat())r.input({gesture:'drag',x,y});
  expect(r.score).toBe(2);
  expect(r.sweeping).toBe(false);
});
test('the ruler tells the player to snip inside the ribbon',()=>{
  const s=start('stem-trim'),r=s.order;
  if(r.id!=='stem-trim')throw Error();
  while(r.distance>r.band)s.step();
  expect(announce(r)).toBe('Snip now!');tap(r,590,275);
  expect(r.score).toBe(1);
});
test.each(['parcel-post','sock-hop'] as const)('%s columns agree with button and sample order',id=>{
  const {order:r}=start(id);
  if(r.id!=='parcel-post'&&r.id!=='sock-hop')throw Error();
  const pick=r.id==='parcel-post'?r.chutes.indexOf(r.labels[0]!):r.baskets[0]!.indexOf(r.samples[0]!);
  for(let j=0;j<3;j++)expect(touch(r,373+j*228,149)).toEqual(buttons(r)[j]!.input);
  tap(r,373+pick*228,149);
  expect(r.score).toBe(1);
  tap(r,373+pick*228,149);
  expect(r.marks[1]).toBeUndefined();
});
test('assist gives both neighboring spines and the last shelf has four touch targets',()=>{
  const s=start('shelf-shuffle');
  for(let i=0;i<2700;i++)s.step();
  const r=s.order;
  if(r.id!=='shelf-shuffle')throw Error();
  const {spines,book}=r.row;
  expect(buttons(r)).toHaveLength(4);
  const j=spines.findIndex(n=>n>book)-1;
  for(let k=0;k<j;k++)r.input('right');
  expect(announce(r)).toContain('between '+spines[j]+' and '+spines[j+1]);
  tap(r,310+145*(j+.5),201);expect(r.score).toBe(1);
});
test('tap to pour ignores release and stops on the next tap in band',()=>{
  const s=start('seedling-squad'),r=s.order;
  if(r.id!=='seedling-squad')throw Error();
  tap(r,311,193);r.input('release');expect(buttons(r)[0]?.label).toBe('Stop');
  while(r.distance<0&&r.tick<100)s.step();
  expect(announce(r)).toBe('Stop now!');
  tap(r,311,193);expect(r.score).toBe(1);
});
