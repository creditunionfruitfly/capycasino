import { awnings } from './bento-by-bike.ts';
import { stamps } from './parcel-post.ts';
import { patterns } from './sock-hop.ts';
import type { Intent } from './round.ts';
import type { JobId, Order } from './shift.ts';

type Instructions={verb:string;goals:[string,string];how:string;assist:string};
export const guide:Record<JobId,Instructions>={
  'griddle-stack':{verb:'Stack it!',goals:['Patty','Topping'],
    how:'Tap a lane or use ← →. Keep the bun on the dashed line as each layer lands.',
    assist:'Catch in either adjacent lane too.'},
  'bento-by-bike':{verb:'Deliver!',goals:['Clear cart','Deliver'],
    how:'Tap a lane or use ↑ ↓ to dodge the cart. Tap the bell or press Space at the awning on your slip.',
    assist:'The bike waits longer at the matching door.'},
  'mop-sweep':{verb:'Mop up!',goals:['Juice','Trail'],
    how:'Drag from the mop or hold arrow keys. Cover every hatched patch. Lift to move past the mat.',
    assist:'A wider mop covers more tiles.'},
  'stem-trim':{verb:'Snip!',goals:['Stem 1','Stem 2'],
    how:'Tap the shears or press Space when the gold line is inside the ribbon. Make two cuts.',
    assist:'A wider ribbon gives more time to cut.'},
  'parcel-post':{verb:'Route it!',goals:['Box 1','Box 2'],
    how:'Read the stamp on the left. Tap its chute or press ← ↓ → to send each box.',
    assist:'See a larger stamp beside the box.'},
  'sock-hop':{verb:'Pair up!',goals:['Pair 1','Pair 2'],
    how:'Match the sock on the left. Tap its twin or use ← → and Space. Match the whole pattern.',
    assist:'Compare the sample beside the selected sock.'},
  'shelf-shuffle':{verb:'Shelve it!',goals:['Book 1','Book 2'],
    how:'Fit the return between a lower and a higher number. Tap a gap or use ← → and Space.',
    assist:'Read both gap numbers below the shelf.'},
  'seedling-squad':{verb:'Water!',goals:['Pot 1','Pot 2'],
    how:'Hold the can or Space. Release inside the bracket on the gauge. Water both pots.',
    assist:'Water flows more slowly inside the bracket.'},
};

type Button={label:string;input:Intent;selected?:boolean;name?:string};
const picks=(labels:string[],focus?:number):Button[]=>labels.map((label,pick)=>({label,input:{pick},selected:focus===undefined?undefined:focus===pick}));
const numbers=(n:number)=>Array.from({length:n},(_,j)=>String(j+1));
const showing=(r:Order)=>r.age<0?0:r.item;
export function buttons(r:Order):Button[] {
  const i=showing(r);
  switch(r.id){
    case 'griddle-stack':return picks(numbers(5).map(k=>'Lane '+k),r.lane);
    case 'bento-by-bike':return [...picks(['↑ Top','Middle','↓ Low'],r.lane),{label:'Ring bell',input:'act'}];
    case 'mop-sweep':return [
      {label:'←',name:'Move mop left',input:'left'},{label:'↑',name:'Move mop up',input:'up'},
      {label:'↓',name:'Move mop down',input:'down'},{label:'→',name:'Move mop right',input:'right'}];
    case 'stem-trim':return [{label:'Snip',input:'act'}];
    case 'parcel-post':return picks(r.chutes.map((id,j)=>['← ','↓ ','→ '][j]+stamps[id]!));
    case 'sock-hop':return picks(r.baskets[i]!.map(k=>patterns[k]!),r.focus);
    case 'shelf-shuffle':{
      const {spines}=r.rows[i]!;
      return picks(numbers(spines.length-1).map(k=>'Gap '+k),r.focus)
        .map((btn,j)=>({...btn,name:btn.label+' between '+spines[j]+' and '+spines[j+1]}));
    }
    case 'seedling-squad':return [{label:r.controls.toggle?r.pouring?'Stop':'Pour':'Hold to pour',input:'act',selected:r.pouring}];
  }
}

export function prompt(r:Order){
  const i=showing(r);
  if(r.done)return r.score===2?'Both marks!':r.score===1?'One mark':'No marks';
  switch(r.id){
    case 'griddle-stack':return (r.item===0?'Patty':'Topping')+' · lane '+(r.lanes[r.item]+1);
    case 'bento-by-bike':{
      const destination=awnings[r.doors[r.target]!]!;
      if(r.marks[0]===undefined)return 'Cart in lane '+(r.cart+1)+' · '+destination;
      return (r.beside===r.target?'Ring now · ':'Ring at ')+destination;
    }
    case 'mop-sweep':return r.lifted?'Clear the hatching':'Start on the mop';
    case 'stem-trim':return r.accepting&&Math.abs(r.distance)<=r.band?'Snip now!':'Watch the ribbon';
    case 'parcel-post':return 'Route · '+stamps[r.labels[i]!]!;
    case 'sock-hop':return 'Match · '+patterns[r.samples[i]!]!;
    case 'shelf-shuffle':return 'Return · '+r.rows[i]!.book;
    case 'seedling-squad':
      if(!r.pouring)return r.controls.toggle?'Tap to pour':'Hold to pour';
      if(Math.abs(r.distance)<=r.radius)return r.controls.toggle?'Stop now!':'Release now!';
      if(r.distance>r.radius)return 'Past the band';
      return 'Stop at '+(r.bands[i]!-r.radius)+'–'+(r.bands[i]!+r.radius);
  }
}
export function announce(r:Order){
  let message=prompt(r);
  if(!r.done&&r.controls.assist&&r.id==='shelf-shuffle'){
    const row=r.rows[showing(r)]!;
    message+='. Gap between '+row.spines[r.focus]+' and '+row.spines[r.focus+1];
  }
  return message;
}

// A mirrored set of actual HTML buttons gives every narrow lane and gap
// a full-size touch target. Positions below are in the 960 by 384 artwork.
export function touch(r:Order,x:number,y:number):Intent|undefined {
  const pick=(n:number,left:number,right:number)=>x<left||x>=right?undefined:{pick:Math.floor(n*(x-left)/(right-left))};
  switch(r.id){
    case 'griddle-stack':return pick(5,235,945);
    case 'bento-by-bike':
      if(r.beside>=0&&x>=309&&x<590&&Math.abs(y-(191+74*r.lane)+16)<59)return 'act';
      if(y>=153)return {pick:Math.min(2,Math.floor((y-153)/74))};
      return;
    case 'mop-sweep':return {gesture:'grab',x,y};
    case 'stem-trim':return x>251?'act':undefined;
    case 'parcel-post':case 'sock-hop':return pick(3,259,943);
    case 'shelf-shuffle':return pick(r.row.spines.length-1,310,890);
    case 'seedling-squad':return y>132?'act':undefined;
  }
}
