import type { Rng } from '../core/rng.ts';
import { Pair, shuffle, clamp, type Intent, type Notify, type Controls } from './round.ts';

export const patterns=['Two dots','Bands','Checks','Three dots','Stripes','Checks + dot'];
export class Socks extends Pair {
  readonly id='sock-hop';
  samples:number[];
  baskets:number[][];
  focus=1;
  pegged:number[]=[];
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify) {
    super(controls,notify);
    this.samples=shuffle(rng,n<4?[0,1,2]:[0,1,2,3,4,5]).slice(0,2);
    this.baskets=this.samples.map(k=>shuffle(rng,n<4?[0,1,2]:[k,(k+3)%6,(k+1)%6]));
  }
  protected move(input:Intent){
    if(input==='left'||input==='right'){
      this.focus=clamp(this.focus+(input==='left'?-1:1),0,2);return;
    }
    if(typeof input==='object' && 'pick' in input && input.pick>=0 && input.pick<=2)this.focus=input.pick;
    else if(input!=='act')return;
    this.pegged[this.item]=this.focus;
    const hit=this.baskets[this.item]![this.focus]===this.samples[this.item];
    this.mark(this.item,hit,hit?'sock-peg':'sock-drop');
  }
}
