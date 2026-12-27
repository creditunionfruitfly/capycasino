import type { Page } from '@playwright/test';

/** Drive actual animation frames while a dialog is open. The production
 * engine retains its 5-step cap, input, render loop, timers and save queue. */
declare global {
  interface Window { laborFrames:(ticks:number)=>void }
}
export async function shiftTime(page:Page){
  await page.addInitScript(()=>{
    const native=window.requestAnimationFrame.bind(window);
    const work=new Map<number,FrameRequestCallback>();
    let id=0,manual=false,t=0;
    window.requestAnimationFrame=cb=>{work.set(++id,cb);return id;};
    window.cancelAnimationFrame=k=>{work.delete(k);};
    const draw=(now:number)=>{
      t=now;
      const next=[...work.keys()];
      for(const key of next){
        const cb=work.get(key);
        work.delete(key);cb?.(now);
      }
    };
    const frame=(now:number)=>{
      if(!manual){draw(now);native(frame);}
    };
    native(frame);
    window.laborFrames=ticks=>{
      manual=true;
      // The first frame on entering play establishes the wall-clock origin.
      draw(t);
      while(ticks>0){
        const steps=Math.min(5,ticks);
        draw(t+steps*1000/30);
        ticks-=steps;
      }
    };
  });
  return (ticks:number)=>page.evaluate(n=>window.laborFrames(n),ticks);
}
