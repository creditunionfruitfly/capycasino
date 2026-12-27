import type { Rng } from '../core/rng.ts';
import { Pair, type Intent, type Notify, type Controls } from './round.ts';

export class Stem extends Pair {
  readonly id='stem-trim';
  centers:[number,number];
  cutAt:[number?,number?]=[];
  get band(){return this.controls.assist?18:10;}
  get distance(){return this.centers[this.item]-this.age;}
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    const a=rng.int(60,68), b=rng.int(72,80);
    this.centers=n<3?[a,b]:rng.int(0,1)?[a-10,b]:[b+12,a-14];
  }
  protected move(input:Intent){
    if(input!=='act')return;
    this.cutAt[this.item]=this.age;
    const hit=Math.abs(this.distance)<=this.band;
    this.mark(this.item,hit,hit?'stem-snip':'stem-miss');
  }
  protected override update(){
    if(this.distance===this.band+10)this.notify('stem-tick');
    if(this.distance < -this.band)this.mark(this.item,false,'stem-miss');
    super.update();
  }
}
