import cfg from '../../data/heat.json' with {type:'json'};
import {vipAllowed,vipStation} from '../debt/vip.ts';
import {ticksPerMinute,type SaveData} from '../core/player-run.ts';
import type {StationRound} from '../games/station-types.ts';
import {service,standUp,takeSeat,type Seat,type Service} from './play.ts';
import {cool,observe,passBank,pit,startSurround,warningAt} from './watch.ts';

type Change=(candidate:SaveData)=>boolean;
type Commit=(change:Change)=>Promise<boolean>;
export function initialHeat(g:SaveData,query:string|null){
  if(g.cashOut)return;
  // This parameter is passed only at registration of a new run. Never
  // lower an existing score or erase a queued time out on a page refresh.
  if(query && /^\d{1,3}$/.test(query)){
    g.heat=Math.min(cfg.thresholds.surround,Number(query));
    if(g.heat<cfg.thresholds.surround)pit(g).warning=warningAt(g.heat);
  }
  if(g.heat===cfg.thresholds.surround)startSurround(g);
}

interface Watching {id:string; bounds:readonly number[]}
type RoundSeen={station:string;round:StationRound};
function nearby(site:Watching,x:number,z:number){
  const b=site.bounds;
  const dx=Math.max(0,b[0]!-x,x-b[3]!),dz=Math.max(0,b[2]!-z,z-b[5]!);
  return dx*dx+dz*dz<=cfg.signals.wonging.radiusM**2;
}

/** A spectator witnesses a public, completed reservation once. Leaving
 * the rail or taking a different seat starts a new observation. */
export function railWatch(){
  const seen=new Map<string,{profile:string;round:number;count:number;site:Watching}>();
  return {
    move(x:number,z:number){
      if(!seen.size)return;
      for(const [id,{site}] of seen)if(!nearby(site,x,z))seen.delete(id);
    },
    witness(site:Watching,event:RoundSeen,x:number,z:number){
      const {station,round}=event;
      if(station!==site.id || round.grossCents===undefined || !nearby(site,x,z))return;
      const prior=seen.get(station);
      if(prior?.round===round.id)return;
      const count=prior?.profile===round.profileId?prior.count+1:1;
      seen.set(station,{profile:round.profileId,round:round.id,count,site});
    },
    take(s?:Seat){
      const prior=s && seen.get(s.station);
      seen.clear();
      return s && prior?.profile===s.profile.id?prior.count:0;
    },
  };
}

/** Playback-only state (seat, line of sight, uninterrupted quiet seat
 * time) never survives standing up. All sanctions and payments do. */
export function heatDesk(current:()=>Readonly<SaveData>,commit:Commit,rope=false){
  const served=(g:SaveData,s:Seat)=>!rope||!vipStation(s.station)||vipAllowed(g);
  const rail=railWatch();
  let seat:Seat|undefined,plainAt:number|undefined,waiting=0;
  const book=async (fn:Change)=>{
    waiting++;
    try{return await commit(fn);}finally{waiting--;}
  };
  return {
    get seat(){return seat;},
    get serviceSeat(){return seat&&served(current(),seat)?seat:undefined;},
    get waiting(){return waiting>0;},
    reset(){seat=plainAt=undefined;rail.take();},
    move:rail.move,
    witness(site:Watching,event:RoundSeen,x:number,z:number){
      if(!seat)rail.witness(site,event,x,z);
    },
    async sit(next?:Seat){
      const prev=seat;
      if(prev?.station===next?.station && prev?.profile.id===next?.profile.id){
        if(prev && next)prev.dealer=next.dealer;
        return true;
      }
      seat=next;
      plainAt=undefined;
      const seen=rail.take(next);
      return book(g=>{
        const stood=!!prev && standUp(g,prev);
        return (next && takeSeat(g,next,seen)) || stood;
      });
    },
    accepted(s:Seat|undefined){
      if(s && s===seat && !s.played){
        s.played=true;
        if(cfg.plainGames.includes(s.profile.gameId))plainAt=current().ticks;
      }
    },
    async quiet(){
      const window=cfg.cooling.plainGameMinutes*ticksPerMinute;
      if(plainAt===undefined || current().ticks-plainAt<window)return;
      const since=plainAt;
      plainAt+=window;
      const expected=seat;
      if(!current().heat)return;
      if(!await book(g=>{
        if(seat!==expected || g.pit?.custody)return false;
        cool(g,cfg.cooling.plainGame);return true;
      }) && seat===expected)plainAt=since;
    },
    async pass(id:string){
      return book(g=>{
        if(g.pit?.custody)return false;
        if(passBank(g,id))observe(g,'slotScouting',true);
        return true;
      });
    },
    async request(which:Service){
      const expected=seat;
      let result:ReturnType<typeof service>;
      const done=await book(g=>{
        if(!expected || expected!==seat || !served(g,expected))return false;
        result=service(g,expected,which);
        return !!result;
      });
      return done?result:undefined;
    },
    book,
  };
}
export type HeatDesk=ReturnType<typeof heatDesk>;
