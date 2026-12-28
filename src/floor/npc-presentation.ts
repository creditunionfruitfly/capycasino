import type {PerspectiveCamera,Scene} from 'three';
import {Vector3} from 'three';
import {stationPresentation} from './station-presentation.ts';
import type {Station} from './resort-seating.ts';
import type {StationLedger} from '../games/station-ledger.ts';
import {cabinetEmpty,npcSeats} from '../heat/banks.ts';

export function npcPresentation(scene:Scene,tier:'desktop'|'phone'|'low',stations:Station[],watching=false){
  const presenter=stationPresentation(scene,tier),v=new Vector3();
  const sites=npcSeats(watching).flatMap(ref=>{
    const station=stations.find(s=>s.id===ref.station);
    return station?[{station,index:ref.seat}]:[];
  });
  let last='',active:string|undefined;
  return {get stationId(){return active;},light:presenter.light,update(wagers:StationLedger,ticks:number,camera:PerspectiveCamera,player:string|undefined,reduced:boolean,fourColor:boolean){
    if(ticks%10===0||active===player){
      let best=64,which:typeof sites[number]|undefined;
      for(const site of sites){
        const s=site.station;
        if(s.id===player||!wagers['npc-'+s.id]?.round||(watching&&cabinetEmpty(wagers,s.id)))continue;
        v.fromArray(s.target);const distance=v.distanceToSquared(camera.position);
        if(distance>best)continue;
        v.project(camera);if(v.z<0||v.z>1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.1)continue;
        best=distance;which=site;
      }
      if(!which){presenter.seat();last='';active=undefined;}
      else {
        const {station,index}=which,round=wagers['npc-'+station.id]!.round!;
        const key=[station.id,round.id,round.step,fourColor].join(':');
        if(key!==last){
          presenter.seat(station,index);presenter.show(station,round.pieces,{profileId:round.profileId,stakeCents:round.stakeCents,grossCents:round.grossCents,
            fresh:active===station.id,tick:ticks,fourColor});
          active=station.id;last=key;
        }
      }
    }
    presenter.step(ticks,reduced);
  }};
}
