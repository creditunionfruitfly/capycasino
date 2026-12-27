import type { Rng } from '../core/rng.ts';

// Inputs are changes in intent. Repeat, pixel scaling and pointer capture belong
// to the stage. The mop is the only tool with continuous two-axis movement.
export type Intent = 'left'|'right'|'up'|'down'|'act'|'release'|'cancel'
  | { pick: number } | { gesture: 'grab'|'drag'; x: number; y: number };
export type Controls = { assist: boolean; toggle: boolean };
export type Direction = { x: number; y: number };
export type Cue =
  | 'griddle-catch'|'griddle-miss'|'griddle-wrap'
  | 'bike-clear'|'bike-bump'|'bike-bell'|'bike-shutter'
  | 'mop-swish'|'mop-lift'|'stem-tick'|'stem-snip'|'stem-miss'
  | 'parcel-chute'|'parcel-return'|'sock-peg'|'sock-drop'
  | 'shelf-slide'|'shelf-return'|'seedling-pour'|'seedling-stop'|'seedling-overflow'|'seedling-short';
export type Notify = (cue: Cue) => void;
export const roundTicks = 300;
export const workUntil = 255; // Leave at least 1.5 seconds to read the result.
export const clamp = (v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

export function shuffle<T>(rng:Rng, items:readonly T[]) {
  const copy = items.slice();
  for (let i=copy.length-1; i>0; i--) {
    const j=rng.int(0,i);
    [copy[i],copy[j]]=[copy[j]!,copy[i]!];
  }
  return copy;
}

export abstract class Round {
  readonly marks: [boolean?,boolean?] = [];
  readonly markedAt = [-1,-1];
  tick = 0;
  // In a two-item order, the second item arrives after a short handoff.
  get item(){ return this.marks[0]===undefined ? 0 : 1; }
  get age(){ return this.item===0 ? this.tick : this.tick-Math.max(105,this.markedAt[0]!+21); }
  get done(){ return this.marks[0]!==undefined && this.marks[1]!==undefined; }
  get score(){ return this.marks.filter(Boolean).length; }
  get accepting(){ return !this.done && this.tick<workUntil && this.age>=0; }
  readonly notify: Notify;
  readonly controls: Controls;
  constructor(controls: Controls, notify: Notify) {this.controls=controls; this.notify=notify;}
  protected mark(i:0|1,hit:boolean,cue?:Cue) {
    if(this.marks[i]!==undefined) return;
    this.marks[i]=hit;
    this.markedAt[i]=this.tick;
    if(cue)this.notify(cue);
  }
  protected abstract move(input:Intent):void;
  protected abstract update(direction:Direction):void;
  input(input:Intent){ if(!this.done && this.tick<workUntil)this.move(input); }
  advance(direction:Direction) {
    if(this.tick>=roundTicks)return;
    this.tick++;
    if(!this.done && this.tick<=workUntil)this.update(direction);
    if(this.tick===workUntil){this.mark(0,false);this.mark(1,false);}
  }
}

export abstract class Pair extends Round {
  get turnEnd(){ return this.item===0?132:workUntil; }
  protected override update(){
    if(this.tick===this.turnEnd)this.mark(this.item,false);
  }
  override input(input:Intent){ if(this.accepting)super.input(input); }
}
