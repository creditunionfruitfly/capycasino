import {vipAllowed,vipNotice,vipStation,vipVisitAllowed,type VipGuest} from '../debt/vip.ts';
import type {Rect,Walker} from './navigation.ts';
import type {Station} from './resort-seating.ts';
import {seatPaths,type Point} from './seat-path.ts';

// The salon occupies the whole west annex behind the rope, including
// the counter on the left and the private spring beyond the last table.
const room:Rect=[-16,-34,-4,-10];
const radius=.32;
export const inVip=(x:number,z:number)=>x>room[0]-radius && x<room[2]+radius && z<room[3]+radius;
export type GuestSource=()=>VipGuest;

/** Keep staff and camera colliders unchanged. Authorize a pending trip
 * only while approaching its own seat. Manual input cancels that trip. */
export function guestPaths(walker:Walker,guest:GuestSource|undefined,destination:()=>string|undefined) {
  const all=seatPaths(walker.layout);
  const publicOnly=guest && seatPaths({...walker.layout,colliders:[...walker.layout.colliders,room]});
  const canVisit=(id:string,profile?:string)=>!guest || vipVisitAllowed(guest(),id,profile);
  if(guest)walker.canEnter=(x,z)=>{
    if(!inVip(x,z) || vipAllowed(guest()))return true;
    const id=destination();
    const leaving=inVip(walker.x,walker.z);
    // A guest already inside can still walk toward the rope, or follow a
    // route back into the pit if a table makes a short detour necessary.
    return leaving && z>=walker.z || !!id && (leaving || vipStation(id)) && canVisit(id);
  };
  return {canVisit,clear:all.clear,route(from:Point,to:Point,id:string,profile?:string) {
    if(!canVisit(id,profile))return;
    const paths=publicOnly && guest && !vipStation(id) && !inVip(...from) && !vipAllowed(guest()) ? publicOnly : all;
    return paths.route(from,to);
  }};
}

const exit:Point=[-10.4,-8.9];
export const returnToPit:Station={
  id:'pit-exit',label:'Main Pit',kind:'counter',visitLabel:'Return to main pit',visit:()=>undefined,
  bounds:[exit[0],0,exit[1],exit[0],1,exit[1]],target:[exit[0],1,exit[1]],
  seats:[{position:exit,exit,yaw:0}],
};

export function velvetSign(walker:Walker,guest:GuestSource) {
  const sign=document.createElement('p');
  sign.id='vip-notice';sign.setAttribute('role','status');sign.hidden=true;
  document.getElementById('floor-hud')!.append(sign);
  let denied=0;
  return {
    deny(){denied=3;},
    clear(){denied=0;sign.hidden=true;},
    update(dt:number) {
      denied=Math.max(0,denied-dt);
      const {x,z}=walker;
      const inside=inVip(x,z);
      const atRope=x>=-14.2 && x<=-6.6 && z>=-10.6 && z<=-8;
      const locked=!vipAllowed(guest());
      const visible=locked && (inside || atRope || denied>0);
      if(visible && sign.textContent!==vipNotice)sign.textContent=vipNotice;
      if(sign.hidden===visible)sign.hidden=!visible;
      return locked && inside;
    },
  };
}
