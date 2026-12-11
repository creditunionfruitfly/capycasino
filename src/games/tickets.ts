import programs from '../../data/floor-programs.json' with {type:'json'};
import {bookBoard,bookFinish,drawKeno,kenoBoard,type BookProgram} from './ticket-board.ts';
import type {GameAdapter,GameStep,Piece,StationState} from './station-types.ts';

interface TimedStation extends StationState {tick?:number;runSeed?:string;selection?:string[]}
function context(station:TimedStation){
  if(typeof station.tick!=='number'||!Number.isSafeInteger(station.tick)||station.tick<0||!station.runSeed)throw Error('The board clock is unavailable.');
  return {ticks:station.tick,seed:station.runSeed,selection:station.selection??[]};
}
function slip(label:string,value:string):Piece{return {kind:'ticket',label,value};}
export const ticketAdapter:GameAdapter={
  start(profile,bet,_stake,_rng,station):GameStep{
    const {ticks,seed,selection}=context(station);
    if(profile.gameId==='keno'){
      const picks=selection.map(value=>/^([1-9]|[1-7]\d|80)$/.test(value)?Number(value):0);
      if(!picks.length || picks.length>10 || picks.includes(0) || new Set(picks).size!==picks.length)throw Error('Mark 1 to 10 different numbers from 1 to 80.');
      const board=kenoBoard(seed,ticks),event=board.event+1;
      return {pieces:[slip('Keno draw '+event,picks.join(' · '))],actions:['Redeem'],
        privateState:{event,dueTick:board.dueTick,picks,balls:drawKeno(seed,event)}};
    }
    const id=profile.id as BookProgram,board=bookBoard(seed,id,ticks);
    const choice=board.markets.findIndex(m=>m.name===selection[0]);
    if(choice<0||selection.length!==2||selection[1]!==board.markets[choice]!.quote||!board.markets[choice]!.open || bet!==(board.live?'In-play':'Pre-event'))throw Error('This market is closed or its quote has changed.');
    const market=board.markets[choice]!;
    return {pieces:[slip(profile.title+' · event '+board.event,market.name+' · '+(market.numerator/market.denominator).toFixed(4)+'× gross')],
      actions:['Redeem'],privateState:{event:board.event,dueTick:board.dueTick,choice,winner:bookFinish(seed,id,board.event),numerator:market.numerator,denominator:market.denominator}};
  },
  act(profile,round,action,_rng,station){
    const {ticks}=context(station),privateTicket=round.privateState;
    if(action!=='Redeem'||ticks<Number(privateTicket.dueTick))throw Error('The ticket is waiting for the posted finish.');
    if(profile.gameId==='keno'){
      const picks=privateTicket.picks as number[],balls=privateTicket.balls as number[];
      const hits=picks.filter(i=>balls.includes(i));
      const gross=programs.profiles.keno.grossByHits[picks.length-1]![hits.length]!;
      const pieces:Piece[]=[...round.pieces,...balls.map((b,i):Piece=>({kind:'ball',label:'Ball '+(i+1),value:String(b)})),slip('Hits',hits.length+' of '+picks.length)];
      return {pieces,grossCents:round.stakeCents*gross};
    }
    const won=privateTicket.choice===privateTicket.winner;
    return {pieces:[...round.pieces,slip('Ticket',won?'Winner':'Closed')],grossCents:won?Math.floor(round.stakeCents*Number(privateTicket.numerator)/Number(privateTicket.denominator)):0};
  },
};
