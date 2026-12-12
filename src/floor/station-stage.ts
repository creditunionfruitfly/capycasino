import repertoire from '../../data/cast-repertoire.json' with {type:'json'};
import type {Scene} from 'three';
import type {ResortAudio} from './resort-audio-controls.ts';
import type {mountStaff} from './resort-staff.ts';
import {stationPresentation} from './station-presentation.ts';
import {contactCaption,settlementCaption,type StationContact} from '../audio/station-foley.ts';
import type {TableView} from './station-play.ts';
import {bookBoard,kenoBoard,marketFor} from '../games/ticket-board.ts';
import {machineTitles} from '../games/reels.ts';
import type {Piece} from '../games/station-types.ts';
type Staff=Awaited<ReturnType<typeof mountStaff>>;
const effects:Partial<Record<Piece['kind'],[StationContact,string]>>={
  die:['dice-wall','cup-uncover'],pocket:['ball-launch','ball-launch'],wheel:['wheel-clapper','wheel-spin'],
  card:['card-slide','shoe-deal'],reel:['reel-spin','button-slap'],ball:['keno-blower','keno-draw'],ticket:['ticket-print','ticket-pass'],
};
export function stationStage(scene:Scene,tier:'desktop'|'phone'|'low',staff:Staff|undefined,audio:ResortAudio|undefined,tick:()=>number,seed:()=>string){
  const stage=stationPresentation(scene,tier);
  staff?.onContact(e=>stage.contact(e));
  let formerCards=new Set<string>();
  let queued:{at:number;play:()=>void}[]=[];
  const view:TableView={
    preview:stage.preview,
    seat(s,index){stage.seat(s,index);staff?.setGameStation(undefined);queued=[];formerCards.clear();},
    show(s,p,r,fresh,board,lever){
      staff?.setGameStation(s.id);
      const boardAt=p.gameId==='keno'?(at:number)=>{
        const b=kenoBoard(seed(),at);
        return {title:'Keno',event:'Draw '+b.event,lines:['Next draw in '+Math.ceil((b.dueTick-at)/30)+'s'],balls:b.draw};
      }:p.gameId==='sportsbook-and-racebook'?(at:number)=>{
        const b=bookBoard(seed(),marketFor(p.id),at);
        return {title:p.title,event:'Event '+b.event,lines:b.markets.map(m=>m.name+' · '+(m.open?(m.numerator/m.denominator).toFixed(2)+'×':'Closed'))
          .concat(b.lastWinner?['Last winner · '+b.lastWinner]:[])};
      }:undefined;
      const options={boardAt,fresh,stakeCents:r?.stakeCents??0,grossCents:r?.grossCents,profileId:p.id,tick:tick(),fourColor:document.querySelector<HTMLInputElement>('#four-color-deck')!.checked};
      stage.show(s,r?.pieces??board,options);
      const cards=r?.pieces.filter(v=>v.kind==='card').map(v=>v.label+'|'+v.value)??[];
      const added=cards.map((v,i)=>r?.step===0 || !formerCards.has(v)?i:-1).filter(i=>i>=0);
      formerCards=new Set(cards);
      if(!r||!fresh)return;
      queued=[];
      const piece=r.pieces.find(v=>effects[v.kind]),fx=piece&&effects[piece.kind];
      let caption='';
      if(fx){
        const post=s.id==='craps-rail'?'craps-stick':s.id;
        const available=repertoire.games[p.gameId as keyof typeof repertoire.games]?.actions??[];
        const candidates=piece.kind==='card'
          ? (r.step===0?[p.id==='pitch-blackjack'?'pitch':'shoe-deal','pitch']:['war-redeal','hole-flip','board-turn','baccarat-squeeze','face-up-reveal','shoe-deal','pitch'])
          : [s.id==='craps-rail'?'stick-push':fx[1]];
        const action=candidates.find(a=>available.includes(a));
        if(action)staff?.present({station:post,game:p.gameId,action,tick:tick(),target:s.target});
        const contact=action==='baccarat-squeeze'?'card-squeeze':action==='pitch'?'card-pitch':action==='hole-flip'||action==='board-turn'?'card-flip':fx[0];
        if(lever)caption=(audio?.playContact('lever-pull')??contactCaption('lever-pull'))+' ';
        caption+=audio?.playContact(contact)??contactCaption(contact);
        const sound=(delay:number,id:StationContact)=>queued.push({at:tick()+delay,play:()=>{audio?.playContact(id);}});
        if(r.step===0 && s.kind==='table')sound(2,'chip-stack');
        if(piece.kind==='card'){
          for(const i of added.slice(1))sound(i*2,contact);
          if(p.gameId.includes('baccarat'))sound(9,'card-squeeze');
          if(r.pieces.some(v=>v.kind==='chips'&&v.label==='Pot'&&Number(v.value)>0))sound(13,'chip-riffle');
        }
        if(piece.kind==='die' && p.gameId.includes('craps'))sound(26,'dice-stick');
        if(r.grossCents && (s.kind==='table'||s.kind==='rail'))sound(68,'chip-cut');
        if(piece.kind==='pocket'){
          for(const [delay,id] of [[8,'ball-orbit'],[58,'ball-fret'],[76,'ball-drop']] as const)
            queued.push({at:tick()+delay,play:()=>{audio?.playContact(id);}});
        }
        const reduced=document.querySelector<HTMLInputElement>('#reduce-motion')!.checked;
        const width=machineTitles[p.id as keyof typeof machineTitles]?.strips.length??0;
        if(piece!.kind==='reel' && width)for(let i=0;i<(reduced?1:r.pieces.filter(v=>v.kind==='reel').length);i++){
          const at=tick()+(reduced?1:Math.floor(i/width)*54+21+i%width*3);
          queued.push({at,play:()=>{audio?.playContact('reel-stop');}});
        }
      }
      queued.sort((a,b)=>a.at-b.at);
      if(r.grossCents!==undefined){
        const jackpot=r.pieces.some(v=>v.kind==='message'&&v.label.toLowerCase().includes('jackpot')&&!v.label.includes('meter'));
        const gross=r.grossCents;
        queued.push({at:Math.max(tick()+4,(queued.at(-1)?.at??tick()+20)+2),play:()=>{audio?.playSettlement(r.stakeCents,gross,jackpot);}});
        caption=[caption,settlementCaption(r.stakeCents,gross,jackpot)].filter(Boolean).join(' ');
      }
      return caption;
    },
  };
  return {view,takeChip:stage.takeChip,lever:stage.lever,light:stage.light,readback:stage.readback,step(ticks:number,reduced:boolean){
    stage.step(ticks,reduced);
    while(queued.length && queued[0]!.at<=ticks)queued.shift()!.play();
  }};
}
