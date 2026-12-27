import type { Rng } from '../core/rng.ts';
import { Pair, shuffle, type Intent, type Notify, type Controls } from './round.ts';

export const stamps=['Leaf','Moon','House'];
export class Parcel extends Pair {
  readonly id='parcel-post';
  chutes:number[];
  labels:number[];
  sent:number[]=[];
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    this.chutes=n<3?[0,1,2]:shuffle(rng,[0,1,2]);
    this.labels=shuffle(rng,[0,1,2]).slice(0,2);
  }
  protected move(input:Intent){
    const route=typeof input==='object'&&'pick' in input?input.pick:input==='left'?0:input==='down'?1:input==='right'?2:-1;
    if(!Number.isInteger(route)||route<0||route>2)return;
    this.sent[this.item]=route;
    const hit=this.chutes[route]===this.labels[this.item];
    this.mark(this.item,hit,hit?'parcel-chute':'parcel-return');
  }
}
