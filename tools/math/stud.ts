import programs from '../../data/floor-programs.json' with {type:'json'};
import {highFive, categoryOf} from '../../src/games/poker-hands.ts';
import {payName} from '../../src/games/dealer-carnival.ts';

const choose=Array.from({length:53},()=>Array<number>(6).fill(0));
for(let i=0;i<=52;i++){
  choose[i]![0]=1;
  for(let k=1;k<=Math.min(5,i);k++)choose[i]![k]=choose[i-1]![k-1]!+choose[i-1]![k]!;
}
const c=(n:number,k:number)=>choose[n]![k]!;
const primes=[2,3,5,7,11,13,17,19,23,29,31,37,41];
const cache=new Map<number,number>();
function rank(a:number,b:number,d:number,e:number,f:number){
  const flush=(a/13|0)===(f/13|0);
  const key=2*primes[a%13]!*primes[b%13]!*primes[d%13]!*primes[e%13]!*primes[f%13]!+Number(flush);
  let out=cache.get(key);
  if(out===undefined){out=highFive([a,b,d,e,f]);cache.set(key,out);}
  return out;
}
/** Dynamic programming over equally likely unordered visible cards; each future card counts exactly once. */
export function exactStud(ride:boolean){
  const pay:Record<string,number>=programs.profiles[ride?'let-it-soak':'pantanal-stud'].grossByRank;
  const fives=new Map<number,number>(),sum4=new Float64Array(c(52,4));
  let grossAll=0;
  for(let f=4;f<52;f++)for(let e=3;e<f;e++)for(let d=2;d<e;d++)for(let b=1;b<d;b++)for(let a=0;a<b;a++){
    const score=rank(a,b,d,e,f);
    let gross=fives.get(score);
    if(gross===undefined){
      const pair=Math.floor((score%15**5)/15**4)-1;
      gross=categoryOf(score)===1 ? pair>=(ride?8:9)?pay['Qualifying pair']!:!ride&&pair>=4?1:0 : pay[payName(score)]??0;
      fives.set(score,gross);
    }
    grossAll+=gross;
    const ie=c(e,4),iff=c(f,4),id=c(d,3),ie3=c(e,3),ib=c(b,2);
    for(const k of [a+ib+id+ie,a+ib+id+iff,a+ib+ie3+iff,a+c(d,2)+ie3+iff,b+c(d,2)+ie3+iff])sum4[k]=sum4[k]!+gross;
  }
  const sum3=Array.from({length:ride?1:5},()=>new Float64Array(c(52,3)));
  let rideOnFour=0;
  for(let e=3;e<52;e++)for(let d=2;d<e;d++)for(let b=1;b<d;b++)for(let a=0;a<b;a++){
    const mean=sum4[a+c(b,2)+c(d,3)+c(e,4)]!/48;
    rideOnFour+=Math.max(1,mean);
    const subs=[a+c(b,2)+c(d,3),a+c(b,2)+c(e,3),a+c(d,2)+c(e,3),b+c(d,2)+c(e,3)];
    for(let s=0;s<sum3.length;s++){
      const live=3+s;
      const value=ride?mean:Math.max(0,(live+1)*mean-1,(live+3)*mean-3);
      for(const sub of subs)sum3[s]![sub]=sum3[s]![sub]!+value;
    }
  }
  if(ride){
    const expectedGross=grossAll/c(52,5)+rideOnFour/c(52,4)+sum3[0]!.reduce((v,m)=>v+Math.max(1,m/49),0)/c(52,3);
    return {edgePerAnte:3-expectedGross};
  }
  const sum2=Array.from({length:3},()=>new Float64Array(c(52,2)));
  for(let d=2;d<52;d++)for(let b=1;b<d;b++)for(let a=0;a<b;a++){
    const tri=a+c(b,2)+c(d,3);
    for(let s=0;s<3;s++){
      const value=Math.max(0,...[1,2,3].map(k=>sum3[s+k-1]![tri]!/49-k));
      for(const sub of [a+c(b,2),a+c(d,2),b+c(d,2)])sum2[s]![sub]=sum2[s]![sub]!+value;
    }
  }
  let gross=0;
  for(let i=0;i<c(52,2);i++)gross+=Math.max(0,...[1,2,3].map(k=>sum2[k-1]![i]!/50-k));
  return {edgePerAnte:1-gross/c(52,2)};
}
if(import.meta.main) console.info(JSON.stringify({letItRide:exactStud(true),mississippiStud:exactStud(false)}));
