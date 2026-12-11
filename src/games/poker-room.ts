import config from '../../data/poker-room.json' with {type:'json'};
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {createRng,type Rng} from '../core/rng.ts';
import {nextPokerEvent,pokerEventKey,pokerStartLabel} from './poker-schedule.ts';
import type {GameAdapter,GameStep,JsonObject,Piece,StationState,TableProfile} from './station-types.ts';
import {cardGlyph,categoryOf,showdown,studBringIn,type Discipline} from './poker-hands.ts';
import {splitPots} from './poker-pots.ts';

type Seat={stack:number,paid:number,street:number,hole:number[],folded:boolean,reopenAt?:number};
interface Room {
  seats:Seat[]; board:number[]; deck:number[]; muck:number[]; button:number; actor:number; todo:number[];
  hand:number; street:number; blind:number; small:number; highBet:number; lastRaise:number; raises:number;
  game:Discipline; baseBlind:number; limit:number; phase:'bet'|'draw'|'between'; discards:number;
  tournament:boolean; entry:number; event:number; levelHands:number; timeDrop:number;
  receipts:Piece[]; lastTick:number; nextDrop:number; eventTick?:number;
  teaServed?:boolean; actionSeed?:number; actionNumber?:number;
}
type PokerProfile=TableProfile & {stakes?:number[][];timeDropCents?:number;rakeBps?:number;rakeCapCents?:number;entryCents?:number;startingChips?:number;levelHands?:number};
const cfg=(p:TableProfile):PokerProfile=>({...catalog.profiles[p.id as keyof typeof catalog.profiles],...p});
const tea='Order citrus tea';
const text=(label:string,value:string):Piece=>({kind:'message',label,value});
const chips=(label:string,value:number):Piece=>({kind:'chips',label,value:String(value)});
const stud=(g:Discipline)=>['razz','stud','stud-eight'].includes(g);
const fixed=(r:Room)=>r.game!=='holdem' && r.game!=='omaha' && (r.game!=='omaha-eight'||r.limit===1);
const now=(s:StationState)=>Number((s as StationState & {tick?:number}).tick??0);
function clockwise(after:number){return config.seats.map((_,j)=>(after+j+1)%config.seats.length);}
const live=(r:Room)=>r.seats.flatMap((p,i)=>p.folded?[]:[i]);
const able=(r:Room)=>live(r).filter(i=>r.seats[i]!.stack>0);
const pot=(r:Room)=>r.seats.reduce((sum,p)=>sum+p.paid,0);
function pay(p:Seat,n:number){const cost=Math.min(p.stack,n);p.stack-=cost;p.paid+=cost;p.street+=cost;}
function draw(r:Room){const c=r.deck.pop();if(c===undefined)throw Error('Empty poker deck');return c;}
function shuffled(rng:Rng){
  const deck=Array.from({length:52},(_,i)=>i);
  for(let i=51;i>0;i--){const j=rng.int(0,i);[deck[i],deck[j]]=[deck[j]!,deck[i]!];}
  return deck;
}
function opener(r:Room){
  if(!stud(r.game))return clockwise(r.button).find(i=>!r.seats[i]!.folded)!;
  const ranks=(p:Seat)=>p.hole.slice(2,Math.min(p.hole.length,6)).map(c=>c%13);
  // Exposed pairs outrank unpaired boards in high stud. Razz gives the lowest board first action.
  const value=(p:Seat)=>{
    const exposed=ranks(p).map(v=>r.game==='razz'?(v+1)%13:v);
    const groups=[...new Set(exposed)].map(v=>[exposed.filter(x=>x===v).length,v]).sort((a,b)=>b[0]!-a[0]!||b[1]!-a[1]!);
    return groups.reduce((total,g,j)=>total+(g[0]!*16+g[1]!)*64**(3-j),0);
  };
  return live(r).sort((a,b)=>(r.game==='razz'?1:-1)*(value(r.seats[a]!)-value(r.seats[b]!)))[0]!;
}
function beginHand(r:Room,p:PokerProfile,rng:Rng) {
  r.hand++;r.board=[];r.deck=shuffled(rng);r.muck=[];r.receipts=[];r.street=0;r.phase='bet';r.discards=0;r.raises=0;
  const rotation=config.rotations[p.id as keyof typeof config.rotations];
  r.game=(rotation?.[Math.floor((r.hand-1)/config.mixedOrbitHands)%rotation.length]??(r.tournament?'holdem':p.id)) as Discipline;
  r.blind=r.baseBlind*(r.tournament?2**Math.min(12,Math.floor((r.hand-1)/r.levelHands)):1);
  r.small=Math.max(1,Math.floor(r.blind/2));r.lastRaise=r.blind;r.highBet=0;
  for(const seat of r.seats){seat.folded=seat.stack===0;seat.hole=[];seat.street=0;seat.paid=0;delete seat.reopenAt;}
  r.button=clockwise(r.button).find(i=>!r.seats[i]!.folded)!;
  const active=clockwise(r.button).filter(i=>!r.seats[i]!.folded);
  const cards=stud(r.game)?3:r.game==='triple-draw'?5:r.game.startsWith('omaha')?4:2;
  for(let j=0;j<cards;j++)for(const i of active)r.seats[i]!.hole.push(draw(r));
  if(stud(r.game)){
    for(const i of active){pay(r.seats[i]!,Math.max(1,Math.floor(r.blind/8)));r.seats[i]!.street=0;}
    const bring=studBringIn(r.game,active.map(i=>({seat:i,door:r.seats[i]!.hole[2]!})));
    pay(r.seats[bring]!,r.small);r.highBet=r.seats[bring]!.street;r.todo=clockwise(bring);
  }else{
    const sb=active.length===2?r.button:active[0]!,bb=clockwise(sb).find(i=>active.includes(i))!;
    pay(r.seats[sb]!,r.small);pay(r.seats[bb]!,r.blind);
    r.highBet=r.blind;r.todo=clockwise(bb);
  }
  r.todo=r.todo.filter(i=>!r.seats[i]!.folded && r.seats[i]!.stack>0);
}
function legal(r:Room,i:number) {
  const seat=r.seats[i]!,due=Math.max(0,r.highBet-seat.street);
  const unit=r.limit && (r.street>=2)?2*r.blind:r.blind;
  const min=r.highBet+(fixed(r)?unit:r.lastRaise);
  const max= Math.min(seat.stack+seat.street,(r.game==='omaha'||r.game==='omaha-eight'&&!fixed(r))?r.highBet+pot(r)+due:fixed(r)?min:Infinity);
  const amounts:number[]=[];
  if(r.highBet>=(seat.reopenAt??0) && max>r.highBet && able(r).length>1 && (!fixed(r)||r.raises<config.limitRaiseCap)){
    amounts.push(Math.min(min,max));
    if(!fixed(r))amounts.push(Math.min(max,Math.max(min,r.highBet+pot(r)+due)),max);
  }
  return {due,unit,amounts:[...new Set(amounts)],actions:[due?'Call':'Check',...(due?['Fold']:[]),...[...new Set(amounts)].map(v=>'Raise to '+v)]};
}
function takeAction(r:Room,i:number,action:string) {
  const seat=r.seats[i]!,{due,unit,actions}=legal(r,i);
  if(!actions.includes(action))throw Error('Illegal poker action');
  if(action==='Fold')seat.folded=true;
  else if(action==='Call')pay(seat,due);
  else if(action.startsWith('Raise to ')){
    const target=Number(action.slice(9));pay(seat,target-seat.street);
    const delta=target-r.highBet;
    if(delta>=(fixed(r)?Math.ceil(unit/2):r.lastRaise))r.raises++;
    r.lastRaise=Math.max(r.lastRaise,delta);r.highBet=target;
    r.todo=clockwise(i).filter(n=>n!==i&&!r.seats[n]!.folded && r.seats[n]!.stack>0);
  }
  // A caller or raiser owes chips after a short all-in, but can only raise when the
  // cumulative new action reaches a full raise (half a bet in fixed-limit play).
  if(r.highBet>0)seat.reopenAt=r.highBet+(fixed(r)?Math.ceil(unit/2):r.lastRaise);
}
function tableView(r:Room):Piece[] {
  const cards=(label:string,hand:number[])=>hand.map((card,i):Piece=>({kind:'card',label:label+' '+(i+1),value:cardGlyph(card)}));
  return [text('Game',r.game+' · hand '+r.hand),
    ...(r.tournament?[text('Tournament','Event '+r.event+(r.eventTick===undefined?'':' · '+pokerStartLabel(r.eventTick)))]:[]),
    ...(r.teaServed?[text('Citrus tea','Complimentary cup served')]:[]),...cards('Your card',r.seats[0]!.hole),...cards('Board',r.board),
    ...r.seats.slice(1).flatMap((p,i)=>stud(r.game)&&!p.folded?cards(config.seats[i+1]!,p.hole.slice(2,6)):[]),
    ...r.seats.map((p,i)=>chips(config.seats[i]!,p.stack)),chips('Pot',pot(r)),...r.receipts];
}
function replaceCards(r:Room,seat:Seat,mask:number,rng:Rng){
  const discards:number[]=[];
  seat.hole=seat.hole.map((c,i)=>{
    if(!(mask&(1<<i)))return c;
    if(!r.deck.length){
      r.deck=r.muck.splice(0);
      for(let j=r.deck.length-1;j>0;j--){const k=rng.int(0,j);[r.deck[j],r.deck[k]]=[r.deck[k]!,r.deck[j]!];}
    }
    discards.push(c);return draw(r);
  });
  r.muck.push(...discards);
}
function npcDraw(r:Room,p:Seat,rng:Rng){
  const seen=new Set<number>();
  const mask=p.hole.reduce((m,c,i)=>{const rank=c%13,swap=seen.has(rank)||rank>6;seen.add(rank);return swap?m|(1<<i):m;},0);
  replaceCards(r,p,mask,rng);
}
function street(r:Room,rng:Rng){
  r.street++;r.highBet=0;r.raises=0;r.lastRaise=r.blind;
  for(const seat of r.seats){seat.street=0;delete seat.reopenAt;}
  if(stud(r.game))for(const i of live(r))r.seats[i]!.hole.push(draw(r));
  else if(r.game==='triple-draw'){
    for(const i of live(r))if(i!==0)npcDraw(r,r.seats[i]!,rng);
    if(!r.seats[0]!.folded){r.phase='draw';r.discards=0;}
  }else{draw(r);for(let n=0;n<(r.street===1?3:1);n++)r.board.push(draw(r));}
  const first=opener(r);
  r.todo=[first,...clockwise(first).filter(i=>i!==first)].filter(i=>!r.seats[i]!.folded&&r.seats[i]!.stack>0);
}
function clearHour(r:Room,shared:JsonObject,tick:number) {
  if(r.tournament)return;
  const hour=Math.floor(tick/config.promotions.highHandTicks);
  if(hour>Number(shared.highHour??hour) && typeof shared.highWinner==='number'){
    const award=Number(shared.highHandPool??0);
    r.seats[shared.highWinner]!.stack+=award;
    r.receipts.push(chips('Hourly High Hand · '+config.seats[shared.highWinner],award));
    shared.highHandPool=0;shared.highScore=0;delete shared.highWinner;
  }
  shared.highHour=hour;
}
function chargeTime(r:Room) {
  if(!r.timeDrop || r.lastTick<r.nextDrop)return;
  const periods=1+Math.floor((r.lastTick-r.nextDrop)/config.timeDropTicks);
  const charge=periods*r.timeDrop;
  for(const [i,seat] of r.seats.entries()){
    const collected=Math.min(charge,seat.stack);
    seat.stack-=collected;
    r.receipts.push(chips('Time collection · '+config.seats[i],collected));
  }
  r.nextDrop+=periods*config.timeDropTicks;
}
function finish(r:Room,p:PokerProfile,shared:JsonObject) {
  const alive=live(r),needsRanks=alive.length>1;
  const evals=r.seats.map(s=>needsRanks&&!s.folded?showdown(r.game,s.hole,r.board):{high:0,low:-Infinity});
  const result=splitPots(r.seats.map((seat,i)=>({...seat,...evals[i]!})),r.button,p.rakeBps??0,p.rakeCapCents??0);
  for(const [i,award] of result.awards.entries())r.seats[i]!.stack+=award;
  if(needsRanks)for(const i of alive)for(const card of r.seats[i]!.hole)r.receipts.push({kind:'card',label:config.seats[i]+' showdown',value:cardGlyph(card)});
  for(const [i,layer] of result.pots.entries())for(const [j,n] of layer.awards.entries())if(n)r.receipts.push(chips((i?'Side pot ':'Main pot ')+config.seats[j],n));
  if(result.rake)r.receipts.push(chips('Rake',result.rake));
  if(!r.tournament){
    const cut=Math.floor(result.rake*config.promotions.fundingBpsOfRake/10000);
    for(const key of ['badBeatPool','highHandPool'])shared[key]=Number(shared[key]??0)+cut;
    const eligible=alive.filter(i=>needsRanks && (r.game==='holdem'||r.game==='limit-holdem') && categoryOf(evals[i]!.high)>=7);
    const loser=eligible.find(i=>result.awards[i]===0 && evals[i]!.high>=7*15**5+(config.promotions.badBeatMinimumQuadRank+1)*15**4);
    if(loser!==undefined){
      const winner=alive.reduce((a,b)=>evals[a]!.high>=evals[b]!.high?a:b);
      const pool=Number(shared.badBeatPool),loss=Math.floor(pool*config.promotions.badBeatLoserPercent/100),win=Math.floor(pool*config.promotions.badBeatWinnerPercent/100);
      r.seats[loser]!.stack+=loss;r.seats[winner]!.stack+=win;
      const split=pool-loss-win;for(const [j,i] of alive.entries())r.seats[i]!.stack+=Math.floor(split/alive.length)+Number(j<split%alive.length);
      r.receipts.push(chips('Bad Beat Jackpot',pool));shared.badBeatPool=0;
    }
    if(needsRanks && (r.game==='holdem'||r.game==='limit-holdem')){
      const best=alive.reduce((a,b)=>evals[a]!.high>=evals[b]!.high?a:b);
      if(evals[best]!.high>Number(shared.highScore??0)){shared.highScore=evals[best]!.high;shared.highWinner=best;}
    }
  }
  for(const s of r.seats){s.paid=0;s.street=0;}
  r.phase='between';r.todo=[];chargeTime(r);
}
function play(r:Room,p:PokerProfile,rng:Rng,shared:JsonObject) {
  while(r.phase==='bet'){
    if(live(r).length<=1){finish(r,p,shared);break;}
    const i=r.todo.shift();
    if(i!==undefined){
      const seat=r.seats[i]!;
      if(seat.folded||!seat.stack || (able(r).length===1 && seat.street>=r.highBet))continue;
      r.actor=i;
      if(i===0)return;
      const l=legal(r,i),roll=rng.next();
      const action=l.due && roll<.18?'Fold':roll>.83 && l.amounts.length?'Raise to '+l.amounts[0]:l.due?'Call':'Check';
      takeAction(r,i,action);continue;
    }
    if(r.street===(stud(r.game)?4:3)){finish(r,p,shared);break;}
    street(r,rng);
  }
}
function result(r:Room,p:PokerProfile,rng:Rng,state:JsonObject,shared:JsonObject):GameStep {
  play(r,p,rng,shared);
  const seats=r.seats.filter(s=>s.stack>0);
  if(r.phase==='between' && (!r.seats[0]!.stack || (r.tournament && seats.length===1))){
    const won=r.seats[0]!.stack>0;
    return {pieces:tableView(r),grossCents:r.tournament && won?r.entry*config.seats.length:0,state,shared};
  }
  const actions=r.phase==='between'?(r.tournament?['Next hand']:['Next hand','Cash out']):r.phase==='draw'?
    [...r.seats[0]!.hole.map((_,i)=>(r.discards&(1<<i)?'Keep ':'Discard ')+(i+1)),'Draw']:legal(r,0).actions;
  if(!r.teaServed)actions.push(tea);
  return {pieces:tableView(r),actions,privateState:{room:r as unknown as JsonObject},state,shared};
}
export const pokerRoomAdapter:GameAdapter={
  start(profile,bet,stake,rng,station){
    const p=cfg(profile),tournament=Boolean(p.entryCents),tick=now(station);
    const limits=p.stakes?.[p.bets.indexOf(bet)],mixed=Boolean(config.rotations[p.id as keyof typeof config.rotations]);
    const blind=tournament?config.tournamentFirstBlind:(limits?.[mixed?0:1]??0)*100;
    if(!tournament&&(stake<blind*config.minBuyInBlinds||stake>blind*config.maxBuyInBlinds))throw Error('Buy in for 20 to 100 big blinds.');
    const state={...station.memory},shared={...station.shared};
    const key=pokerEventKey(p.id!);
    const last=Math.max(Number(state['event-'+p.id]??0),Number(shared[key]??0));
    const event=tournament?nextPokerEvent(p.id!,tick,last):undefined;
    if(tournament&&!event)throw Error('This tournament has no posted schedule.');
    if(event){state['event-'+p.id]=event.number;shared[key]=event.number;}
    const r:Room={seats:config.seats.map((_,i)=>({stack:tournament?p.startingChips!:i===0?stake:blind*config.houseStackBlinds[i-1]!,hole:[],folded:false,street:0,paid:0})),deck:[],board:[],muck:[],
      button:2,actor:0,todo:[],hand:0,street:0,blind,small:0,highBet:0,lastRaise:blind,raises:0,game:'holdem',baseBlind:blind,limit:mixed?1:0,phase:'bet',discards:0,
      tournament,entry:stake,event:event?.number??0,...(event?{eventTick:event.tick}:{}),actionSeed:rng.seed,actionNumber:0,levelHands:p.levelHands??1,timeDrop:p.timeDropCents??0,receipts:[],lastTick:tick,nextDrop:tick+config.timeDropTicks};
    beginHand(r,p,rng);clearHour(r,shared,tick);return result(r,p,rng,state,shared);
  },
  act(profile,round,action,commandRng,station){
    const r=round.privateState.room as unknown as Room,p=cfg(profile),shared={...station.shared},state={...station.memory};
    // A service request changes the receipt revision but cannot shift shuffles or opponent decisions.
    // Unsaved stream fields on earlier rooms inherit the first post-upgrade command seed.
    r.actionSeed??=commandRng.seed;r.actionNumber??=0;
    if(action===tea){
      if(r.teaServed)throw Error('Your citrus tea has already been served.');
      r.teaServed=true;
      return {pieces:tableView(r),actions:round.actions.filter(a=>a!==tea),privateState:{room:r as unknown as JsonObject},state,shared};
    }
    const rng=createRng(r.actionSeed).fork('poker decision '+r.actionNumber++);
    r.lastTick=now(station);clearHour(r,shared,r.lastTick);
    if(r.phase==='between'){
      chargeTime(r);
      if(!r.seats[0]!.stack || action==='Cash out')return {pieces:[...tableView(r),chips('Cash out',r.seats[0]!.stack)],grossCents:r.seats[0]!.stack,state,shared};
      if(action!=='Next hand')throw Error('Choose the next hand.');
      if(!r.tournament)for(const [i,s] of r.seats.entries())if(i && !s.stack)s.stack=r.blind*config.houseStackBlinds[i-1]!;
      beginHand(r,p,rng);
    }else if(r.phase==='draw'){
      if(action==='Draw'){replaceCards(r,r.seats[0]!,r.discards,rng);r.phase='bet';}
      else {const i=Number(action.split(' ')[1])-1;if(i<0||i>4)throw Error('Invalid card');r.discards^=1<<i;}
    }else takeAction(r,0,action);
    return result(r,p,rng,state,shared);
  },
};
