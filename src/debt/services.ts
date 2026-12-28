import menu from '../../data/ledger.json' with {type:'json'};
import roster from '../../data/resort-staff.json' with {type:'json'};
import type {Station} from '../floor/resort-seating.ts';
import type {Point} from '../floor/seat-path.ts';
import type {Site} from './counter.ts';
import {boothApproach} from './vip.ts';

function desk(id:Site,label:string,where:string,position:Point,target:Station['target'],show:(s:Site)=>void):Station{
  const [x,,z]=target;
  return {id,label,visitLabel:where,kind:'counter',target,visit:()=>show(id),
    bounds:[x-.87,.6,z-.64,x+.87,2,z+.64],
    seats:[{position,exit:position,yaw:Math.atan2(x-position[0],z-position[1])}]};
}
export function services(show:(s:Site)=>void){
  const result:Station[]=[];
  for(const which of ['citrus','vip'] as const){
    const [x,z]=roster.cheeseRoute.at(which==='vip'?-1:0)!.position;
    result.push(desk('booth-'+which as Site,'The Big Cheese','Visit booth · '+(which==='vip'?'VIP':'Citrus'),
      boothApproach(which),[x!,1.18,z!],show));
  }
  for(const id of ['grazing-garden','citrus-bar'] as const){
    const {label,target,position}=menu.sites[id];
    result.push(desk(id,label,'Order · '+label,position as Point,target as Station['target'],show));
  }
  return result;
}
