import type { Rng } from '../core/rng.ts';
import { clamp, Round, type Intent, type Notify, type Controls, type Direction } from './round.ts';

export type Tile={x:number;y:number;wet:boolean};
export class Mop extends Round {
  readonly id='mop-sweep';
  x=306;
  y:number;
  down=false;
  steering=false;
  get sweeping(){return !this.done&&(this.down||this.steering);}
  lifted=false;
  mat?:{x:number;y:number};
  sections:[Tile[],Tile[]];
  get radius(){return this.controls.assist?64:42;}
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    this.y=rng.int(4,8)*32;
    const end=n<4?this.y+rng.int(-1,1)*24:this.y<192?291:94;
    if(n>=4)this.mat={x:732,y:this.y};
    const mid=rng.int(450,495);
    const tile=(x:number,y=this.y)=>({x,y,wet:true});
    this.sections=[
      [tile(mid-28),tile(mid),tile(mid+28)],
      [tile(610,(this.y+end)/2),tile(666,end),tile(735,end),tile(804,end)]
    ];
  }
  private sweep(x:number,y:number) {
    const dx=x-this.x,dy=y-this.y;
    // Sample the whole stroke. A single coalesced pointer event can cross
    // many tiles. The dry mat blocks the head until lifted or steered around.
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/8)), left=this.x,top=this.y;
    for(let i=1;i<=steps;i++){
      const u=clamp(left+dx*i/steps,284,914),v=clamp(top+dy*i/steps,48,336);
      if(this.mat && Math.abs(u-this.mat.x)<66 && Math.abs(v-this.mat.y)<43)break;
      this.x=u;this.y=v;
      for(const section of [0,1] as const){
        const tiles=this.sections[section];
        if(this.marks[section]!==undefined)continue;
        for(const t of tiles)if(Math.hypot(t.x-u,t.y-v)<=this.radius)t.wet=false;
        if(tiles.every(t=>!t.wet))this.mark(section,true,'mop-swish');
      }
    }
  }
  protected move(input:Intent){
    if(input==='release'||input==='cancel'){
      if(this.down && input==='release')this.notify('mop-lift');
      this.down=false;
      if(input==='cancel')this.steering=false;
    }
    if(typeof input!=='object'||!('gesture' in input))return;
    const {x,y}=input;
    if(input.gesture==='grab'){
      if(!this.lifted && Math.hypot(this.x-x,this.y-y)>60)return;
      if(this.mat&&Math.abs(x-this.mat.x)<66 && Math.abs(y-this.mat.y)<43)return;
      this.x=clamp(x,284,914);this.y=clamp(y,48,336);
      this.down=this.lifted=true;
    }
    if(this.down)this.sweep(x,y);
  }
  protected update(d:Direction){
    this.steering=!!(d.x||d.y);
    if(!this.steering)return;
    this.lifted=true;
    const speed=7/Math.hypot(d.x,d.y);
    this.sweep(this.x+d.x*speed,this.y+d.y*speed);
  }
}
