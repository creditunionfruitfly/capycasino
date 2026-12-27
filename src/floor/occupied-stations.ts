import cfg from '../../data/floor-sessions.json' with {type:'json'};
import {cabinetEmpty,npcSeats} from '../heat/banks.ts';
import type {RunSession} from '../main.ts';
import type {NpcResolver} from '../games/npc-rounds.ts';
import type {Station} from './resort-seating.ts';
import type {CastPose} from './staff-schedule.ts';

export function occupiedStations(stations:Station[],session:RunSession,resolve:NpcResolver,watching=false) {
  const occupied=npcSeats(watching).flatMap(entry=>{
    const station=stations.find(s=>s.id===entry.station),seat=station?.seats[entry.seat];
    return station && seat?[{station,seat}]:[];
  });
  let last=-1,working=false;
  const poseCache:CastPose[]=[];
  let poseTick=-1,selected:string|undefined;
  return {
    async step(guest?:string) {
      const tick=session.current.data.ticks;
      if(working||tick===last||tick%cfg.npcTurnTicks!==0)return;
      last=tick;working=true;
      try{return await session.npcWager(guest,resolve);}finally{working=false;}
    },
    poses(guest?:string) {
      const {ticks,wagers}=session.current.data;
      if(poseTick===ticks&&selected===guest)return poseCache;
      poseTick=ticks;selected=guest;poseCache.length=0;
      for(const {station,seat} of occupied){
        // The actor and their receipts are created only for an enabled, actually played program.
        const hand=wagers['npc-'+station.id]?.round;
        if(!hand||guest===station.id||(watching&&cabinetEmpty(wagers,station.id)))continue;
        const time=ticks/30, cabinet=station.kind==='cabinet';
        poseCache.push({actor:'gambler-'+station.id,appearance:'regulars',position:seat.position,
          yaw:seat.yaw,height:0,action:cabinet && ticks%120<28?'lever-pull':'seated-idle',time});
      }
      return poseCache;
    },
  };
}
