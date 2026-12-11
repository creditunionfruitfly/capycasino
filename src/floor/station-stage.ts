import type {Scene} from 'three';
import type {ResortAudio} from './resort-audio-controls.ts';
import type {mountStaff} from './resort-staff.ts';
import {stationPresentation} from './station-presentation.ts';
import {contactCaption,settlementCaption,type StationContact} from '../audio/station-foley.ts';
import type {TableView} from './station-play.ts';
import type {Piece} from '../games/station-types.ts';
type Staff=Awaited<ReturnType<typeof mountStaff>>;
const effects:Partial<Record<Piece['kind'],[StationContact,string]>>={
  die:['dice-wall','cup-uncover'],pocket:['ball-launch','ball-launch'],wheel:['wheel-clapper','wheel-spin'],
  card:['card-slide','shoe-deal'],reel:['reel-spin','button-slap'],ball:['keno-blower','keno-draw'],ticket:['ticket-print','ticket-pass'],
};
export function stationStage(scene:Scene,tier:'desktop'|'phone'|'low',staff:Staff|undefined,audio:ResortAudio|undefined,tick:()=>number){
  const stage=stationPresentation(scene,tier);
  staff?.onContact(e=>stage.contact(e));
  let queued:{at:number;play:()=>void}[]=[];
  const view:TableView={
    seat(s,index){stage.seat(s,index);staff?.setGameStation(undefined);queued=[];},
    show(s,p,r,fresh){
      staff?.setGameStation(s.id);
      stage.show(s,r?.pieces??[],{fresh,stakeCents:r?.stakeCents??0,grossCents:r?.grossCents,profileId:p.id,tick:tick()});
      if(!r||!fresh)return;
      queued=[];
      const piece=r.pieces.find(v=>effects[v.kind]),fx=piece&&effects[piece.kind];
      let caption='';
      if(fx){
        const action=s.id==='craps-rail'?'stick-push':fx[1];
        staff?.present({station:s.id==='craps-rail'?'craps-stick':s.id,game:p.gameId,action,tick:tick(),target:s.target});
        caption=audio?.playContact(fx[0])??contactCaption(fx[0]);
        if(piece!.kind==='reel')for(let i=0;i<r.pieces.filter(v=>v.kind==='reel').length;i++){
          queued.push({at:tick()+13+i*5,play:()=>{audio?.playContact('reel-stop');}});
        }
      }
      if(r.grossCents!==undefined){
        const jackpot=r.pieces.some(v=>v.kind==='message'&&v.label.toLowerCase().includes('jackpot')&&!v.label.includes('meter'));
        const gross=r.grossCents;
        queued.push({at:tick()+Math.max(24,queued.length*5+15),play:()=>{audio?.playSettlement(r.stakeCents,gross,jackpot);}});
        caption=[caption,settlementCaption(r.stakeCents,gross,jackpot)].filter(Boolean).join(' ');
      }
      return caption;
    },
  };
  return {view,lever:stage.lever,step(ticks:number,reduced:boolean){
    stage.step(ticks,reduced);
    while(queued.length && queued[0]!.at<=ticks)queued.shift()!.play();
  }};
}
