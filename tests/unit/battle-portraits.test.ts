import { expect, it } from 'vitest';
import { paintPortrait, portraitFrame, type PortraitActor, type PortraitAction } from '../../src/battle/portraits.ts';
import { PlayClock } from '../../src/core/clock.ts';

const enemies=['mudslide','pinstripe','knuckles','lefty','accountant'] as const;
const moves=['idle','think','bet','bluff','fold','hit','knockout','victory'] as const;

it('plays the strip at 12 fps, looping quiet actions and holding the last decisive pose',()=>{
  const hz=PlayClock.hz;
  const second=Array.from({length:hz},(_,tick)=>portraitFrame('idle',tick));
  expect(new Set(second).size).toBe(12);
  for(const action of [...moves,'tell'] as const){
    expect(portraitFrame(action,2*hz)).toBe(['idle','think','tell'].includes(action)?0:11);
    expect(portraitFrame(action,0,true)).toBe(portraitFrame(action,3*hz,true));
  }
  expect(portraitFrame('tell',0,true)).toBe(6);
});

// Check the original artwork without depending on fonts or a particular GPU.
function commands(id:PortraitActor,action:PortraitAction,f:number){
  const marks:string[]=[];
  const c=new Proxy({} as CanvasRenderingContext2D,{
    get:(_,key)=>(...numbers:number[])=>{
      if(!numbers.every(Number.isFinite))throw Error(id+' '+action+' '+String(key));
      marks.push(String(key)+' '+numbers.join(','));
    },
    set:(_,key,value:string|number)=>{marks.push(String(key)+' '+value);return true;},
  });
  paintPortrait(c,id,action,f);
  expect(marks.filter(x=>x.startsWith('save '))).toHaveLength(marks.filter(x=>x.startsWith('restore ')).length);
  return marks.join('|');
}

it('gives each capy eight distinct poses and separates each signal from its resting prop',()=>{
  for(const actor of ['player',...enemies] as const){
    const poses=new Set(moves.map(action=>commands(actor,action,6)));
    expect(poses.size).toBe(moves.length);
    if(actor!=='player')expect(poses.has(commands(actor,'tell',6))).toBe(false);
  }
  expect(new Set(enemies.map(actor=>commands(actor,'tell',6))).size).toBe(5);
  expect(commands('lefty','tell',5)).not.toBe(commands('lefty','tell',7));
});
