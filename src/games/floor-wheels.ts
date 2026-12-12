import catalog from '../../data/floor-programs.json' with {type:'json'};
import {spotReturns} from './spot-returns.ts';
import type { GameAdapter, TableProfile } from './station-types.ts';

const red = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
const numbers = (n:number, first=1) => Array.from({length:n},(_,i)=>i+first);
interface Spot { name:string; hits:number[]; gross:number }
function roulette(double:boolean):Spot[] {
  const range=numbers(36), spots:Spot[]=[];
  function add(name:string,hits:number[],gross=36/hits.length) {spots.push({name,hits,gross});}
  for(const [i,hits] of [red,range.filter(n=>!red.includes(n)),range.filter(n=>n%2),range.filter(n=>!(n%2)),numbers(18),numbers(18,19)].entries())
    add(['Red','Black','Odd','Even','1–18','19–36'][i]!,hits);
  const pocket=(n:number)=>n===37?'00':String(n);
  const inside=(bet:string,hits:number[])=>add(bet+' '+hits.map(pocket).join('/'),hits);
  for(const n of numbers(double?38:37,0)) inside('Straight',[n]);
  for(const n of range){
    if(n%3!==0) inside('Split',[n,n+1]);
    if(n<=33) inside('Split',[n,n+3]);
    if(n%3===1){
      inside('Street',[n,n+1,n+2]);
      if(n<=31)inside('Six line',numbers(6,n));
    }
    if(n<=32 && n%3!==0)inside('Corner',[n,n+1,n+3,n+4]);
  }
  if(double) {
    for(const pair of [[0,37],[0,1],[0,2],[37,2],[37,3]])inside('Split',pair);
    for(const trio of [[0,1,2],[0,37,2],[37,2,3]])inside('Street',trio);
    add('Basket',[0,37,1,2,3],7);
  } else {
    for(const n of [1,2,3])inside('Split',[0,n]);
    inside('Street',[0,1,2]);inside('Street',[0,2,3]);inside('Corner',[0,1,2,3]);
  }
  for(const n of numbers(3)){add('Column '+n,range.filter(v=>(v-1)%3===n-1));add('Dozen '+n,numbers(12,12*(n-1)+1));}
  return spots;
}
const european=roulette(false),american=roulette(true);
const spotsFor=(game:string)=>game==='roulette-double-zero'?american:european;
const sic=catalog.profiles['sic-bo'], wheel=catalog.profiles['money-wheel'];
export const moneySegments=wheel.stopCounts.flatMap((count,i)=>Array.from({length:count},(_,j)=>({label:wheel.bets[i]!,order:(j+.5)/count})))
  .sort((a,b)=>a.order-b.order).map(x=>x.label);
const dieNumbers=numbers(6);
const sicBets=[
  'Small','Big','Any triple',...['Specific triple','Double','Single number'].flatMap(kind=>dieNumbers.map(n=>kind+' '+n)),
  ...dieNumbers.flatMap(n=>dieNumbers.filter(m=>m>n).map(m=>'Two-die combination '+n+'/'+m)),
  ...numbers(14,4).map(n=>'Total '+n),
];
export function diceWheelBets(p:TableProfile) {
  if(p.gameId.startsWith('roulette-'))return spotsFor(p.gameId).map(s=>s.name);
  if(p.gameId==='sic-bo')return sicBets;
  return p.bets;
}
export function rouletteGross(game:string,bet:string,stake:number,pocket:number) {
  const spot=spotsFor(game).find(s=>s.name===bet);
  if(!spot)throw Error('Unknown roulette wager.');
  if(spot.hits.includes(pocket))return stake*spot.gross;
  return game==='roulette-la-partage' && pocket===0 && spot.gross===2?Math.floor(stake/2):0;
}
export function sicGross(bet:string,faces:number[]) {
  const total=faces.reduce((a,b)=>a+b,0),triple=faces.every(n=>n===faces[0]);
  const n=Number(bet.match(/\d+/)?.[0]),count=faces.filter(v=>v===n).length;
  if(bet==='Small')return !triple && total<=10?2:0;
  if(bet==='Big')return !triple && total>=11?2:0;
  if(bet==='Any triple')return triple?25:0;
  if(bet.startsWith('Specific triple '))return count===3?151:0;
  if(bet.startsWith('Double '))return count>=2?9:0;
  if(bet.startsWith('Single number '))return count?count+1:0;
  if(bet.startsWith('Two-die combination '))return count && faces.includes(Number(bet.split('/')[1]))?6:0;
  return total===n?1+sic.totalProfitPays[n-4]!:0;
}
export const wheelAdapter:GameAdapter={
  spotBets:p=>p.bets,
  start(p,bet,stake,rng,state) {
    if(p.gameId==='big-six') {
      const index=rng.int(0,moneySegments.length-1),value=moneySegments[index]!;
      return spotReturns([{kind:'wheel',label:'Wheel stop',value,values:[String(index)]}],bet,stake,state.spots,
        (name,amount)=>value===name?amount*(1+wheel.profitPays[wheel.bets.indexOf(name)]!):0);
    }
    if(p.gameId==='sic-bo'){
      const faces=Array.from({length:3},()=>rng.int(1,6));
      return spotReturns(faces.map((n,i)=>({kind:'die',label:'Die '+(i+1),value:String(n)})),bet,stake,state.spots,
        (name,amount)=>sicGross(name,faces)*amount);
    }
    const pocket=rng.int(0,p.gameId==='roulette-double-zero'?37:36);
    const color=pocket===0||pocket===37?'Green':red.includes(pocket)?'Red':'Black';
    return spotReturns([{kind:'pocket',label:'Pocket · '+color,value:pocket===37?'00':String(pocket)}],bet,stake,state.spots,
      (name,amount)=>rouletteGross(p.gameId,name,amount,pocket));
  },
};
