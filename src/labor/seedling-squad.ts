import type { Rng } from '../core/rng.ts';
import { Pair, type Intent, type Notify, type Controls } from './round.ts';

export class Seedling extends Pair {
  readonly id='seedling-squad';
  // Tenths of one gauge unit keep the assist's slowdown exact.
  levels=[0,0];
  bands:number[];
  pouring=false;
  get radius(){return 8;}
  get level(){return this.levels[this.item]!/10;}
  get distance(){return this.level-this.bands[this.item]!;}
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    const shallow=rng.int(n<5?37:23,n<5?46:33);
    const deep=rng.int(n<5?56:70,n<5?65:80);
    this.bands=rng.int(0,1)?[shallow,deep]:[deep,shallow];
  }
  private lift(){
    const hit=Math.abs(this.distance)<=this.radius;
    this.pouring=false;
    this.mark(this.item,hit,hit?'seedling-stop':this.distance<0?'seedling-short':'seedling-overflow');
  }
  protected move(input:Intent){
    if(input==='cancel'){this.pouring=false;return;}
    if(input==='act' && !this.pouring){this.pouring=true;this.notify('seedling-pour');}
    else if(this.pouring && (this.controls.toggle?input==='act':input==='release'))this.lift();
  }
  protected override update(){
    if(this.pouring){
      const slow=this.controls.assist && Math.abs(this.distance)<=this.radius;
      this.levels[this.item]=Math.min(1000,this.levels[this.item]!+(slow?6:16));
      if(this.level>=100)this.lift();
      else if(this.tick===this.turnEnd){
        this.pouring=false;this.mark(this.item,false,'seedling-short');
      }
    }
    super.update();
  }
}
