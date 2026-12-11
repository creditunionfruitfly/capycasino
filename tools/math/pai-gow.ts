import {createRng} from '../../src/core/rng.ts';
import {aceHighPush,houseWay,paiHigh,paiNet,settings} from '../../src/games/dealer-pai-gow.ts';
import {sampleRounds} from './roulette.ts';

/** Rank products encode the five-card multiset uniquely. Scoring also depends on flush eligibility. */
const primes=[2,3,5,7,11,13,17,19,23,29,31,37,41];
const scores=new Map<number,number>();
function cached(cards:number[]) {
  let product=1,suit=-1,flush=true;
  for(const c of cards){
    if(c===52)product*=43;
    else{
      product*=primes[c%13]!;
      const next=Math.floor(c/13);
      if(suit<0)suit=next; else if(suit!==next)flush=false;
    }
  }
  const key=2*product+Number(flush);
  let value=scores.get(key);
  if(value===undefined){value=paiHigh(cards);scores.set(key,value);}
  return value;
}
export function samplePai(n:number,seed:string){
  const rng=createRng(seed),deck=Array.from({length:53},(_,i)=>i);
  const results=Array.from({length:3},()=>({sum:0,squares:0}));
  for(let round=0;round<n;round++){
    for(let i=0;i<14;i++){const j=rng.int(i,52);[deck[i],deck[j]]=[deck[j]!,deck[i]!];}
    const player=settings(deck.slice(0,7),cached), opp=settings(deck.slice(7,14),cached);
    const p=houseWay(player), d=houseWay(opp), push=aceHighPush(opp);
    const h=paiNet(p,d,push,true);
    const nets=[paiNet(p,d,false,false),h,player.reduce((best,s)=>Math.max(best,paiNet(s,d,push,true)),h)];
    for(let i=0;i<3;i++){const e=results[i]!,net=nets[i]!;e.sum+=net;e.squares+=net*net;}
  }
  return results.map(({sum,squares})=>{
    const mean=sum/n, se=Math.sqrt((squares/n-mean*mean)/(n-1));
    return {rtp:1+mean, lower95:1+mean-1.96*se, upper95:1+mean+1.96*se};
  });
}
if(import.meta.main){
  const rounds=sampleRounds(), seed='floor-v1/pai-gow/house-way';
  const [standard,openHouseWay,openBestResponse]=samplePai(rounds,seed);
  console.info(JSON.stringify({rounds,seed,standard,openHouseWay,openBestResponse},null,2));
}
