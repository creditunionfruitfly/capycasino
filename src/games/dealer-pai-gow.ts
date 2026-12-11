import { cardGlyph, categoryOf, highFive } from './poker-hands.ts';
import { backs, cards, draw, shoe } from './dealer-shoe.ts';
import type { GameAdapter, JsonObject } from './station-types.ts';

const scale=15**5;
export function paiHigh(hand:number[]) {
  if(!hand.includes(52))return highFive(hand);
  const four=hand.filter(c=>c!==52);
  if(four.every(c=>c%13===12))return 9*scale;
  const ace=[12,25,38,51].find(c=>!four.includes(c))!;
  let best=highFive([...four,ace]);
  const sameSuit=four.every(c=>Math.floor(c/13)===Math.floor(four[0]!/13));
  // As a bug the joker is an ace, or completes a straight or a flush.
  const suit=sameSuit?Math.floor(four[0]!/13):0;
  for(let rank=0;rank<13;rank++){
    const value=rank+13*suit;
    if(four.includes(value))continue;
    const score=highFive([...four,value]), type=categoryOf(score);
    if(type===4 || type===5 || type===8)best=Math.max(best,score);
  }
  return best;
}
function lowTwo(a:number,b:number) {
  const x=a===52?12:a%13,y=b===52?12:b%13;
  return (x===y?scale:0)+(Math.max(x,y)+1)*15**4+(x===y?0:(Math.min(x,y)+1)*15**3);
}
export interface Setting {i:number;j:number;high:number;low:number}
export function settings(cards:number[],evaluate=paiHigh):Setting[] {
  const choices:Setting[]=[];
  for(let i=0;i<6;i++)for(let j=i+1;j<7;j++){
    const low=lowTwo(cards[i]!,cards[j]!);
    const high=evaluate(cards.filter((_,k)=>k!==i && k!==j));
    if(high>=low)choices.push({i,j,high,low});
  }
  return choices;
}
/** Keep the best back category, with explicit exceptions for splitting pairs, boats and high quads. */
export function houseWay(choices:Setting[]) {
  const top=choices.reduce((a,b)=>b.high>a.high?b:a), type=categoryOf(top.high);
  const rank=Math.floor((top.high%scale)/15**4)-1;
  const floor=type===2?1:type===6?3:type===7 && rank>=8?1:type===9?3:type;
  return choices.reduce((a,b)=>categoryOf(b.high)>=floor && (b.low>a.low || (b.low===a.low && b.high>a.high))?b:a,top);
}
export function aceHighPush(choices:Setting[]){
  const highest=choices.reduce((high,s)=>Math.max(high,s.high),0);
  return categoryOf(highest)===0 && Math.floor(highest/15**4)===13;
}
export function paiNet(p:Setting,d:Setting,push:boolean,faceUp:boolean) {
  if(push)return 0;
  const wins=Number(p.high>d.high)+Number(p.low>d.low);
  return wins===2?(faceUp?1:.95):wins===0?-1:0;
}
interface Deal extends JsonObject {player:number[]; dealer:number[]}
function displayHand(label:string,c:number[],s:Setting) {
  return [...cards(label+' high',c.filter((_,k)=>k!==s.i && k!==s.j)),...cards(label+' low',[c[s.i]!,c[s.j]!])];
}
function pickLabel(s:Setting,cards:number[]) {
  const glyph=(c:number)=>c===52?'Joker':cardGlyph(c);
  return 'Low '+(s.i+1)+' + '+(s.j+1)+' · '+glyph(cards[s.i]!)+' '+glyph(cards[s.j]!);
}
export const paiGow:GameAdapter={
  start(profile,_bet,_stake,rng,state){
    const deck=shoe(profile,state,rng,true), player=draw(deck,7), dealer=draw(deck,7);
    const open=profile.gameId==='face-up-pai-gow-poker';
    const pieces=cards('Player',player);
    if(open)pieces.push(...displayHand('Dealer',dealer,houseWay(settings(dealer))));
    else pieces.push(...backs('Dealer',7));
    return {pieces,actions:['House way','Set hands'],privateState:{player,dealer}};
  },
  act(profile,round,action){
    const d=round.privateState as Deal, choices=settings(d.player);
    if(action==='Set hands')return {pieces:round.pieces,privateState:d,actions:['House way',...choices.map(s=>pickLabel(s,d.player))]};
    const p=action==='House way'?houseWay(choices):choices.find(s=>pickLabel(s,d.player)===action);
    if(!p)throw Error('Choose a legal two-card low hand.');
    const opponent=settings(d.dealer), dealer=houseWay(opponent);
    const open=profile.gameId==='face-up-pai-gow-poker';
    const net=paiNet(p,dealer,open && aceHighPush(opponent),open);
    return {pieces:[...displayHand('Player',d.player,p),...displayHand('Dealer',d.dealer,dealer)],
      grossCents:Math.round(round.stakeCents*(1+net))};
  },
};
