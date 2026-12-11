import {spanishBonus} from '../../src/games/dealer-blackjack.ts';
import {count,total,type DealerProfile} from '../../src/games/dealer-shoe.ts';
import type {GameStep} from '../../src/games/station-types.ts';
import {blackjackReport} from './blackjack.ts';
import {sampleRounds} from './roulette.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};

const pack=Array.from({length:52},(_,c)=>c).filter(c=>c%13!==8);
const ranks=Array.from({length:12},(_,r)=>r<8?r:r+1);
function dealerFinish(up:number) {
  const result=new Float64Array(23);
  function play(low:number,ace:boolean,p:number){
    const t=low+Number(ace&&low<=11)*10;
    if(t>=17){const v=Math.min(t,22);result[v]=result[v]!+p;return;}
    for(const c of ranks)play(low+count(c),ace||count(c)===1,p/12);
  }
  const low=count(up),holes=ranks.filter(c=>low+count(c)!==11 || (low!==1 && count(c)!==1));
  for(const c of holes)play(low+count(c),low===1||count(c)===1,1/holes.length);
  return result;
}
/** Composition-independent EV policy. The initial peek excludes dealer naturals. Later card probabilities
 * use an infinite Spanish pack; simulation still draws from the real saved six-deck shoe. */
export function spanishPolicy(profile:DealerProfile){
  const dealer=new Map<number,Float64Array>(), cache=new Map<string,number>(),plans=new Map<string,Record<string,number>>();
  function stand(hand:number[],up:number,bonus:boolean){
    const p=total(hand).value;
    if(p>21)return -1;
    if(p===21)return bonus?spanishBonus(hand,profile.bonus21!):1;
    let dist=dealer.get(up);
    if(!dist){dist=dealerFinish(up);dealer.set(up,dist);}
    let ev=dist[22]!;
    for(let d=17;d<=21;d++)ev+=Math.sign(p-d)*dist[d]!;
    return ev;
  }
  function key(hand:number[],up:number,bonus:boolean) {
    const low=hand.reduce((t,c)=>t+count(c),0);
    if(bonus && hand.length<=2)return up+'/b/'+hand.slice().sort((a,b)=>a-b).join(',');
    return up+'/'+Number(bonus)+'/'+Math.min(hand.length,7)+'/'+low+'/'+Number(hand.some(c=>count(c)===1));
  }
  function value(hand:number[],up:number,bonus:boolean):number {
    if(total(hand).value>=21)return stand(hand,up,bonus);
    const k=key(hand,up,bonus),saved=cache.get(k);
    if(saved!==undefined)return saved;
    const a=values(hand,up,bonus),best=Math.max(a.Stand!,a.Hit!,a.Double!);
    cache.set(k,best);return best;
  }
  function values(hand:number[],up:number,bonus:boolean):Record<string,number> {
    const k=key(hand,up,bonus),old=plans.get(k);
    if(old)return old;
    // Only suit-sensitive three-card bonus completions require summing individual suits.
    const possible=bonus && hand.length===2?pack:ranks;
    let hit=0,double=0;
    for(const c of possible){
      const next=[...hand,c],t=total(next).value;
      hit+=value(next,up,bonus);
      double+=t>21?-2:t===21?2:Math.max(-1,2*stand(next,up,false));
    }
    const result={Stand:stand(hand,up,bonus),Hit:hit/possible.length,Double:double/possible.length};
    plans.set(k,result);
    return result;
  }
  return (_profile:DealerProfile,s:GameStep)=>{
    const d=s.privateState!,hands=d.hands as {cards:number[]}[],h=hands[Number(d.seat)]!.cards;
    const up=(d.dealer as number[])[0]!%13,actions=s.actions!;
    if(actions.includes('Rescue'))return 2*stand(h,up,false)<-1?'Rescue':'Stand';
    const ev:Record<string,number>={...values(h,up,hands.length===1),Surrender:-.5};
    if(actions.includes('Split')){
      const ace=count(h[0]!)===1;
      ev.Split=2*ranks.reduce((sum,c)=>sum+(ace?stand([h[0]!,c],up,false):value([h[0]!,c],up,false)),0)/12;
    }
    return actions.reduce((best,a)=>ev[a]!>ev[best]!?a:best,'Stand');
  };
}
if(import.meta.main){
  const p=programs.profiles['yuzu-21'],seed='floor-v1/spanish/bonus-aware',n=sampleRounds();
  console.info(JSON.stringify({rounds:n,seed,...blackjackReport(p,n,seed,spanishPolicy(p))}));
}
