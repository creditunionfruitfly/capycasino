import sessions from '../../data/floor-sessions.json' with {type:'json'};
import {createRng} from '../core/rng.ts';
import {newShoe,recordCards} from '../heat/shoes.ts';
import type {GameAdapter,GameStep,JsonObject,Piece,StationRound,StationState,TableProfile} from './station-types.ts';

type ClockState=StationState & {tick?:number;runSeed?:string};
interface SourceDraw {
  event:number; dueTick:number; profileId:string; sourceMemory:JsonObject; nextMemory:JsonObject;
  pieces:Piece[];
}
const key=(source:string)=>'live-table/'+source;
export function liveTableBoard(shared:JsonObject,source:string,tick:number):Piece[] {
  const draw=shared[key(source)] as unknown as SourceDraw|undefined;
  return draw && tick>=draw.dueTick?draw.pieces:(shared[key(source)+':last'] as unknown as Piece[]??[]);
}

/** One draw at the source table for all bets placed before the posted close.
 * The committed receipt stays private while that draw is open for betting. */
export function linkedTableAdapter(source:string,resolve:(ticks:number,lockedProfileId?:string)=>{profile:TableProfile,adapter:GameAdapter}):GameAdapter {
  return {
    spotBets:p=>p.bets,
    start(_profile,bet,stake,_rng,station:ClockState):GameStep {
      if(station.tick===undefined||!station.runSeed)throw Error('Table clock is unavailable.');
      const tick=station.tick,event=Math.floor(tick/sessions.linkedDrawTicks)+1,dueTick=event*sessions.linkedDrawTicks;
      const shared={...station.shared},previous=shared[key(source)] as unknown as SourceDraw|undefined;
      const active=previous?.event===event?previous:undefined;
      const sourceGame=resolve((event-1)*sessions.linkedDrawTicks,active?.profileId);
      // Once a bet is registered, every later ticket reuses that exact
      // starting shoe, including any preventive cut by the first bettor.
      const prior=previous?.nextMemory??{};
      const base=active?.sourceMemory??(station.cardPolicy && newShoe(sourceGame.profile,prior,station.cardPolicy)?{}:prior);
      const rng=createRng(station.runSeed).fork('dealer:'+source).fork('shared:'+event);
      const allowed=sourceGame.profile.bets;
      if(!allowed.includes(bet)||station.spots?.some(s=>!allowed.includes(s.bet)) || (station.spots&&!sourceGame.adapter.spotBets))
        throw Error('That bet is unavailable on the source table.');
      const working:StationState={sequence:event-1,memory:structuredClone(base),spots:station.spots};
      const result=sourceGame.adapter.start(sourceGame.profile,bet,stake,rng,working);
      if(result.grossCents===undefined||result.extraStakeCents||result.shared)throw Error('The source is unavailable for a linked wager.');
      if(!active){
        if(previous)shared[key(source)+':last']=previous.pieces as unknown as JsonObject[];
        const pieces=result.pieces.filter(p=>['card','pocket','wheel','die'].includes(p.kind));
        recordCards(sourceGame.profile,result.state??working.memory,pieces);
        const next:SourceDraw={event,dueTick,profileId:sourceGame.profile.id!,sourceMemory:base,nextMemory:result.state??working.memory,pieces};
        shared[key(source)]=next as unknown as JsonObject;
      }
      const slip={kind:'ticket' as const,label:sourceGame.profile.title+' · draw '+event,value:station.spots?.map(s=>s.bet).join(' · ')??bet};
      return {pieces:[slip],actions:['Reveal'],shared,privateState:{event,dueTick,source,sourceProfileId:sourceGame.profile.id!,receipt:result.pieces as unknown as JsonObject[],gross:result.grossCents}};
    },
    act(_profile,round:StationRound,action,_rng,station:ClockState){
      if(action!=='Reveal'||station.tick===undefined||station.tick<Number(round.privateState.dueTick))throw Error('Waiting for the shared draw.');
      return {pieces:round.privateState.receipt as unknown as Piece[],grossCents:Number(round.privateState.gross)};
    },
  };
}
