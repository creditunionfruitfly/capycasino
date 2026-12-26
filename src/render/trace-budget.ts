// Spend fewer rays before reducing the visible image. Keep the desktop
// floor at full detail and bound multisample storage on very large screens.
export function traceSize(width:number,height:number,level:number){
  const maxArea=2_304_000;
  const resolution=Math.min(level===2 ? .85 : 1,Math.sqrt(maxArea/Math.max(1,width*height)));
  const w=Math.max(1,Math.round(width*resolution)), h=Math.max(1,Math.round(height*resolution));
  const target=level===0?100_000:level===1?48_000:16_000;
  const fraction=Math.min(1/3,Math.sqrt(target/(w*h)));
  return {w,h,raysX:Math.ceil(w*fraction),raysY:Math.ceil(h*fraction)};
}

export class TraceBudget {
  level=0;
  private count=0;
  private late=0;
  private severe=0;

  // Require sustained load. Repeatedly raising quality on a VSync-capped
  // display would cause a cycle of reallocations. Retry on resize instead.
  sample(ms:number){
    if(ms<=0 || this.level===2)return;
    this.count++;
    if(ms>22)this.late++;
    if(ms>65)this.severe++; // exceptionally slow frames warrant immediate relief
    if(this.severe>=5 || (this.count>=45 && this.late>=9)){
      this.level=this.severe>=5?2:this.level+1;
      this.count=this.late=this.severe=0;
    } else if(this.count>=45)this.count=this.late=this.severe=0;
  }
}
