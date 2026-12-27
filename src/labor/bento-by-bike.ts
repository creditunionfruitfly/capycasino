import type { Rng } from '../core/rng.ts';
import { clamp, Round, shuffle, type Intent, type Notify, type Controls } from './round.ts';

export const awnings=['Arch','Peak','Steps'];
export class Bike extends Round {
  readonly id='bento-by-bike';
  lane=1;
  cart:number;
  cartAt:number;
  doors:number[];
  target:number;
  rang=-1;
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    this.cart=n===0?1:rng.int(0,2);
    this.cartAt=rng.int(57,72);
    this.doors=n<2?[0,1,2]:shuffle(rng,[0,1,2]);
    this.target=rng.int(0,2);
  }
  arrival(door:number){return 117+door*54;}
  window(door:number){return this.controls.assist && this.target===door?26:16;}
  get beside(){return this.doors.findIndex((_,i)=>Math.abs(this.tick-this.arrival(i))<=this.window(i));}
  protected move(input:Intent){
    if(typeof input==='object' && 'pick' in input)this.lane=clamp(input.pick,0,2);
    if(input==='up'||input==='down')this.lane=clamp(this.lane+(input==='down'?1:-1),0,2);
    if(input==='act' && this.beside>=0 && this.marks[1]===undefined){
      this.rang=this.beside;
      const hit=this.rang===this.target;
      this.mark(1,hit,hit?'bike-bell':'bike-shutter');
    }
  }
  protected update(){
    if(this.tick===this.cartAt){
      const safe=this.lane!==this.cart;
      this.mark(0,safe,safe?'bike-clear':'bike-bump');
    }
    if(this.tick>this.arrival(this.target)+this.window(this.target))this.mark(1,false,'bike-shutter');
  }
}
