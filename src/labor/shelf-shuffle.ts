import type { Rng } from '../core/rng.ts';
import { Pair, clamp, type Intent, type Notify, type Controls } from './round.ts';

export class Shelf extends Pair {
  readonly id='shelf-shuffle';
  rows:{spines:number[];book:number}[];
  focus=0;
  placed:number[]=[];
  constructor(rng:Rng,n:number,controls:Controls,notify:Notify){
    super(controls,notify);
    const count=3+Math.floor(n/4);
    const generate=()=>{
      let prev=rng.int(2,50);
      const spines=Array.from({length:count},()=>prev+=rng.int(3,9));
      const chosen=rng.int(0,count-2);
      const book=rng.int(spines[chosen]!+1,spines[chosen+1]!-1);
      return {book,spines};
    };
    this.rows=[generate(),generate()];
    if(this.rows[0]!.book===this.rows[1]!.book){
      const other=this.rows[1]!;
      other.book+=1;other.spines=other.spines.map(i=>i+1);
    }
  }
  get row(){return this.rows[this.item]!;}
  protected move(input:Intent){
    const last=this.row.spines.length-2;
    if(input==='left'||input==='right'){
      this.focus=clamp(this.focus+(input==='left'?-1:1),0,last);return;
    }
    if(typeof input==='object' && 'pick' in input && input.pick>=0 && input.pick<=last)this.focus=input.pick;
    else if(input!=='act')return;
    const {book,spines}=this.row;
    this.placed[this.item]=this.focus;
    const hit=spines[this.focus]!<book && book<spines[this.focus+1]!;
    this.mark(this.item,hit,hit?'shelf-slide':'shelf-return');
  }
}
