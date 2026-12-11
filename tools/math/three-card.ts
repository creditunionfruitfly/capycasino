import {threeCard} from '../../src/games/dealer-carnival.ts';

/** Count qualifying dealer comparisons after excluding each possible player's three cards. */
export function exactThreeCard(){
  const all:number[]=[],byCard=Array.from({length:52},()=>[] as number[]);
  const byPair=Array.from({length:52*52},()=>[] as number[]);
  const hands:{a:number;b:number;c:number;score:number}[]=[];
  for(let c=2;c<52;c++)for(let b=1;b<c;b++)for(let a=0;a<b;a++){
    const s=threeCard([a,b,c]);all.push(s);hands.push({a,b,c,score:s});
    for(const i of [a,b,c])byCard[i]!.push(s);
    for(const k of [52*a+b,52*a+c,52*b+c])byPair[k]!.push(s);
  }
  for(const list of [all,...byCard,...byPair])list.sort((a,b)=>a-b);
  function below(sorted:number[],x:number) {
    let lo=0,hi=sorted.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(sorted[mid]!<x)lo=mid+1;else hi=mid;}
    return lo;
  }
  let profit=0,raised=0,disagreements=0;
  const possible=49*48*47/6, qualify=11*256,q64=11*256+5*16+3;
  for(const {a,b,c,score} of hands){
    const count=(x:number)=>below(all,x)-below(byCard[a]!,x)-below(byCard[b]!,x)-below(byCard[c]!,x)
      +below(byPair[52*a+b]!,x)+below(byPair[52*a+c]!,x)+below(byPair[52*b+c]!,x)-Number(score<x);
    const unqualified=count(qualify),low=count(score);
    const wins=Math.max(0,low-unqualified),ties=score>=qualify?count(score+1)-low:0;
    const anteBonus=[0,0,0,1,4,5][Math.floor(score/4096)]!;
    const playNet=3*unqualified+4*wins+2*ties+(anteBonus-2)*possible;
    const raise=playNet>=-possible;
    if(raise!== (score>=q64))disagreements++;
    if(raise)raised++;
    profit+=Math.max(-possible,playNet);
  }
  return {edgePerAnte:-profit/(possible*hands.length),raised,disagreements};
}
if(import.meta.main)console.info(JSON.stringify(exactThreeCard()));
