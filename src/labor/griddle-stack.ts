import type { Rng } from '../core/rng.ts';
import { clamp, Round, type Intent, type Notify, type Controls } from './round.ts';

export class Griddle extends Round {
  readonly id='griddle-stack';
  lane=2;
  lanes:[number,number];
  arrivals:[number,number];
  topping:number;
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    const gap=1+Math.floor(n/3), x=rng.int(0,4-gap);
    this.lanes=rng.int(0,1)?[x,x+gap]:[x+gap,x];
    this.arrivals=[rng.int(90,111),rng.int(210,231)];
    this.topping=rng.int(0,2);
  }
  protected move(input:Intent){
    if(typeof input==='object' && 'pick' in input)this.lane=clamp(input.pick,0,4);
    if(input==='left'||input==='right')this.lane=clamp(this.lane+(input==='right'?1:-1),0,4);
  }
  protected update(){
    const i=this.item;
    if(this.tick!==this.arrivals[i])return;
    const hit=Math.abs(this.lane-this.lanes[i])<=(this.controls.assist?1:0);
    this.mark(i,hit,hit?'griddle-catch':'griddle-miss');
  }
}
