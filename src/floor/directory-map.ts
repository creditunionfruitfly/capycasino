import type { Walker } from './navigation.ts';
import type { Station } from './resort-seating.ts';
import { pathLength, type Point } from './seat-path.ts';

/** Positive Z runs down the page, as it does in the entrance view. Keep the
 * building in two paths so changing games only moves the route and markers. */
export function floorPlan(svg: SVGSVGElement, walker: Walker, stations: Station[]) {
  const {bounds:[left,top,right,bottom],colliders}=walker.layout;
  const rect=(x:number,z:number,r:number,b:number)=>`M${x} ${z}H${r}V${b}H${x}Z`;
  svg.setAttribute('viewBox',[left-2,top-4,right-left+4,bottom-top+6].join(' '));
  svg.querySelector('#directory-fixtures')!.setAttribute('d',colliders.map(([l,t,r,b])=>
    rect(Math.max(l,left),Math.max(t,top),Math.min(r,right),Math.min(b,bottom))).join(''));
  svg.querySelector('#directory-stations')!.setAttribute('d',stations.filter(s=>s.kind!=='spring')
    .map(({bounds:[l,,t,r,,b]})=>rect(l,t,r,b)).join(''));
  const guest=svg.querySelector('#directory-guest')!,pin=svg.querySelector('#directory-pin')!;
  const seat=svg.querySelector('#directory-seat')!;
  const line=svg.querySelector('#directory-route')!,distance=document.getElementById('directory-distance')!;
  return (station?: Station, path?: Point[])=>{
    guest.setAttribute('cx',String(walker.x));
    guest.setAttribute('cy',String(walker.z));
    pin.setAttribute('visibility',station?'visible':'hidden');
    seat.removeAttribute('d');
    if (station) {
      const [l,,t,r,,b]=station.bounds;
      const x=(l+r)/2,z=(t+b)/2;
      pin.setAttribute('transform',`translate(${x} ${z})`);
      if (path) seat.setAttribute('d',`M${walker.x} ${walker.z}L${path[0]}M${path.at(-1)}L${x} ${z}`);
    }
    line.setAttribute('points',path?.join(' ')??'');
    const metres=path?pathLength(path):0;
    distance.textContent=!path?'':metres<.5?'At station':Math.round(metres)+' m walk';
  };
}
