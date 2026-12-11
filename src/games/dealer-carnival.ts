import sessions from '../../data/floor-sessions.json' with {type:'json'};
import {bestHigh, categoryOf, highFive, highName} from './poker-hands.ts';
import {backs, cards, draw, shoe, type DealerProfile} from './dealer-shoe.ts';
import {sideStakes} from './dealer-blackjack.ts';
import type {GameAdapter, JsonObject, StationState} from './station-types.ts';

const scale = 15 ** 5;
export function payName(score:number) {
  return categoryOf(score) === 8 && Math.floor(score % scale / 15**4) === 13 ? 'Royal flush' : highName(score);
}
export function threeCard(hand:number[]) {
  const ranks=hand.map(c=>c%13).sort((a,b)=>b-a), [a,b,c]=ranks as [number,number,number];
  const flush=hand.every(card=>Math.floor(card/13)===Math.floor(hand[0]!/13));
  const wheel=a===12 && b===1 && c===0;
  const straight=wheel || (a-b===1 && b-c===1);
  let category=0, order=ranks;
  if(straight && flush) category=5;
  else if(a===c) category=4;
  else if(straight) category=3;
  else if(flush) category=2;
  else if(a===b || b===c) { category=1; order=[b,a===b?c:a]; }
  if(straight) order=[wheel?1:a];
  return category*4096+order.reduce((v,r,i)=>v+(r+1)*16**(2-i),0);
}
interface ThreeDeal extends JsonObject {player:number[];dealer:number[];sideGross:number;base:number}
export const threePoker:GameAdapter={
  start(profile:DealerProfile,bet,stake,rng,state){
    const deck=shoe(profile,state,rng,true);
    const p=draw(deck,3), d=draw(deck,3), high=threeCard(p);
    const side=sideStakes(state);
    const pairStake=bet==='Pair Plus'?stake:side['Pair Plus']??0;
    const sixStake=bet==='6-Card Bonus'?stake:side['6-Card Bonus']??0;
    const pairGross=pairStake*[0,2,4,7,31,41][Math.floor(high/4096)]!;
    const sixGross=sixStake ? sixStake*(profile.sixCardBonusGross?.[payName(bestHigh([...p,...d]))]??0) : 0;
    const sideGross=pairGross+sixGross;
    if(bet!=='Ante')return {pieces:[...cards('Player',p),...cards('Dealer',d)],grossCents:sideGross};
    const deal:ThreeDeal={player:p,dealer:d,base:stake,sideGross};
    return {pieces:[...cards('Player',p),...backs('Dealer',3)],privateState:deal,actions:['Play','Fold'],extraStakeCents:pairStake+sixStake};
  },
  act(_profile,round,action){
    const {player,dealer,base,sideGross}=round.privateState as ThreeDeal;
    const pieces=[...cards('Player',player),...cards('Dealer',dealer)];
    if(action==='Fold')return {pieces,grossCents:sideGross};
    const p=threeCard(player), d=threeCard(dealer), qualifies=d>=11*256;
    const anteBonus=[0,0,0,1,4,5][Math.floor(p/4096)]!;
    const main=!qualifies?3:p>d?4:p===d?2:0;
    return {pieces,extraStakeCents:base,grossCents:base*(main+anteBonus)+sideGross};
  },
};

interface UltimateDeal extends JsonObject {player:number[];dealer:number[];board:number[];stage:number;base:number;sideGross:number}
function ultimatePieces(deal:UltimateDeal,n:number,reveal=false) {
  return [...cards('Player',deal.player),...cards('Board',deal.board.slice(0,n)),...(reveal?cards('Dealer',deal.dealer):backs('Dealer',2))];
}
export const ultimatePoker:GameAdapter={
  start(profile:DealerProfile,bet,stake,rng,state) {
    const deck=shoe(profile,state,rng,true), player=draw(deck,2), dealer=draw(deck,2), board=draw(deck,5);
    const side=bet==='Trips'?stake:sideStakes(state).Trips??0;
    const sideGross=side ? side*(profile.tripsGross?.[payName(bestHigh([...player,...board]))]??0) : 0;
    const deal:UltimateDeal={player,dealer,board,base:stake,stage:0,sideGross};
    if(bet==='Trips')return {pieces:ultimatePieces(deal,5,true),grossCents:sideGross};
    return {pieces:ultimatePieces(deal,0),actions:['Check','Raise 4×','Raise 3×'],privateState:deal,extraStakeCents:stake+side};
  },
  act(profile:DealerProfile,round,action) {
    const d=round.privateState as UltimateDeal;
    if(action==='Check'){
      d.stage++;
      return {pieces:ultimatePieces(d,d.stage===1?3:5),privateState:d,actions:d.stage===1?['Check','Raise 2×']:['Play','Fold']};
    }
    const pieces=ultimatePieces(d,5,true);
    if(action==='Fold')return {pieces,grossCents:d.sideGross};
    const play=d.base*({'Raise 4×':4,'Raise 3×':3,'Raise 2×':2,'Play':1}[action]??0);
    const p=bestHigh([...d.player,...d.board]), dealer=bestHigh([...d.dealer,...d.board]);
    const ante=categoryOf(dealer)===0||p===dealer?d.base:p>dealer?2*d.base:0;
    const blind=p===dealer?d.base:p>dealer?Math.floor(d.base*(profile.blindGross?.[payName(p)]??1)):0;
    const playGross=p===dealer?play:p>dealer?2*play:0;
    return {pieces,grossCents:d.sideGross+ante+blind+playGross,extraStakeCents:play};
  },
};
interface StudDeal extends JsonObject {player:number[];board:number[];reveal:number;base:number;live:number;returned:number;sideGross:number}
function studView(d:StudDeal,all=false) { return [...cards('Player',d.player),...cards('Board',d.board.slice(0,all?d.board.length:d.reveal))]; }
interface ProgressiveTerms {
  stakeCents:number; contributionCents:number; resetCents:number; straightFlushBps:number; fixedCents:Record<string,number>;
}
function progressive(stake:number,hand:number[],state:StationState,terms:ProgressiveTerms=sessions.studProgressive) {
  if(!stake) return 0;
  if(stake!==terms.stakeCents) throw Error('Choose the posted progressive stake.');
  const shared=state.shared??={};
  let pool=Number(shared.studProgressiveCents??terms.resetCents)+terms.contributionCents;
  const name=payName(highFive(hand));
  let gross=terms.fixedCents[name]??0;
  if(name==='Royal flush'){ gross=pool; pool=terms.resetCents; }
  else if(name==='Straight flush'){ gross=Math.floor(pool*terms.straightFlushBps/10000); pool-=gross; }
  shared.studProgressiveCents=pool;
  return gross;
}
export const studPoker:GameAdapter={
  start(profile:DealerProfile,bet,stake,rng,state){
    const ride=profile.gameId==='let-it-ride', deck=shoe(profile,state,rng,true);
    const player=draw(deck,ride?3:2),board=draw(deck,ride?2:3);
    const side=bet==='Progressive'?stake:sideStakes(state).Progressive??0;
    const sideGross=progressive(side,[...player,...board],state);
    const d:StudDeal={player,board,base:stake,live:ride?3*stake:stake,returned:0,reveal:0,sideGross};
    const shared=side?state.shared:undefined;
    if(bet==='Progressive')return {pieces:studView(d,true),grossCents:sideGross,shared};
    return {pieces:studView(d),privateState:d,actions:profile.decisions,extraStakeCents:d.live-stake+side,shared};
  },
  act(profile:DealerProfile,round,action){
    const d=round.privateState as StudDeal;
    if(action==='Fold')return {pieces:studView(d,Boolean(d.sideGross) || round.stakeCents>d.live),grossCents:d.sideGross};
    const ride=profile.gameId==='let-it-ride';
    const extra=ride?0:d.base*Number(action.match(/[123]/)?.[0]??1);
    d.live+=extra;
    if(action==='Pull back'){ d.live-=d.base; d.returned+=d.base; }
    if(++d.reveal<d.board.length)return {pieces:studView(d),privateState:d,extraStakeCents:extra,actions:profile.decisions};
    const five=[...d.player,...d.board], score=highFive(five);
    let name=payName(score);
    const pairRank=Math.floor(score%scale/15**4)-1;
    if(name==='Pair' && pairRank>=(ride?8:9))name='Qualifying pair';
    const multiple=name==='Pair' && !ride && pairRank>=4 ? 1 : profile.grossByRank?.[name]??0;
    return {pieces:studView(d),extraStakeCents:extra,grossCents:d.sideGross+d.returned+d.live*multiple};
  },
};
