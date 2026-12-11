import {createRng} from '../../src/core/rng.ts';
import {sampleRounds} from './roulette.ts';
import programs from '../../data/floor-programs.json' with {type:'json'};

const scale=15**5, base=[15**4,15**3,15**2,15,1];
const straight=new Int8Array(8192).fill(-1);
for(let mask=0;mask<8192;mask++){
  for(let hi=12;hi>=4;hi--)if(((mask>>(hi-4))&31)===31){straight[mask]=hi;break;}
  if(straight[mask]===-1 && (mask&4111)===4111)straight[mask]=3;
}
/** Direct seven-card evaluation by suit bitmasks, independently of the five-card combination evaluator. */
function pack(category:number,ranks:number[]) {
  return ranks.slice(0,5).reduce((sum,r,i)=>sum+(r+1)*base[i]!,category*scale);
}
function ranks(mask:number){
  const result:number[]=[];
  for(let r=12;r>=0;r--)if(mask&(1<<r))result.push(r);
  return result;
}
export function bestFast(cards:number[]) {
  let pair=0,trips=0,quads=0,seen=0;
  const suits=[0,0,0,0],n=[0,0,0,0];
  for(const c of cards){
    const s=(c/13)|0, bit=1<<(c%13);
    quads|=trips&bit;trips|=pair&bit;pair|=seen&bit;seen|=bit;
    suits[s]=suits[s]!|bit;n[s]=n[s]!+1;
  }
  const flush=n.findIndex(i=>i>=5);
  if(flush!==-1 && straight[suits[flush]!]!>=0)return pack(8,[straight[suits[flush]!]!]);
  if(quads)return pack(7,[...ranks(quads),ranks(seen&~quads)[0]!]);
  if(trips && (pair & ~(1<<ranks(trips)[0]!))) {
    const t=ranks(trips)[0]!;
    return pack(6,[t,ranks(pair&~(1<<t))[0]!]);
  }
  if(flush!==-1)return pack(5,ranks(suits[flush]!));
  if(straight[seen]!>=0)return pack(4,[straight[seen]!]);
  if(trips)return pack(3,[ranks(trips)[0]!,...ranks(seen&~trips).slice(0,2)]);
  if(pair){
    const rp=ranks(pair);
    if(rp.length>=2)return pack(2,[rp[0]!,rp[1]!,ranks(seen&~(1<<rp[0]!)&~(1<<rp[1]!))[0]!]);
    return pack(1,[rp[0]!,...ranks(seen&~pair).slice(0,3)]);
  }
  return pack(0,ranks(seen));
}
const category=(s:number)=>Math.floor(s/scale);
/** Four-times raises follow a fixed starting-hand chart. On the river, count single-card outs at the board. */
export function sampleUltimate(n:number,seed:string) {
  const rng=createRng(seed),deck=Array.from({length:52},(_,i)=>i);
  const pay=programs.profiles['hot-spring-holdem'].blindGross;
  let net=0,squared=0,staked=0,raisedEarly=0;
  for(let hand=0;hand<n;hand++){
    for(let i=0;i<9;i++){const j=rng.int(i,51);[deck[i],deck[j]]=[deck[j]!,deck[i]!];}
    const a=deck[0]!,b=deck[1]!,hi=Math.max(a%13,b%13),lo=Math.min(a%13,b%13),suited=Math.floor(a/13)===Math.floor(b/13);
    const flop=deck.slice(4,7),board=deck.slice(4,9),player=[a,b,...board],p=bestFast(player);
    let raise=0;
    if((hi===lo && hi>=1)||hi===12||(hi===11 && (suited || lo>=3))||
      (hi===10 && lo>=(suited?4:6))||(hi===9 && lo>=(suited?6:8))) {raise=4;raisedEarly++;}
    else {
      const flopCards=[a,b,...flop],strength=category(bestFast(flopCards));
      const ownPair=hi===lo || flop.some(x=>x%13===hi||x%13===lo);
      const flushDraw=[a,b].some(c=>c%13>=8 && flopCards.filter(x=>(x/13|0)===(c/13|0)).length===4);
      if(strength>=4 || (ownPair && strength>=1) || flushDraw)raise=2;
      else {
        // Dealer single-card outs to beat the player's final hand, ignoring its unseen partner.
        let outs=0;
        const mask=new Set(player);
        for(let c=0;c<52 && outs<21;c++)if(!mask.has(c) && bestFast([...board,c])>p)outs++;
        if(outs<21)raise=1;
      }
    }
    const dealer=bestFast([deck[2]!,deck[3]!,...board]),pc=category(p);
    let profit=-2;
    if(raise){
      const blind=pc===8?(Math.floor((p%scale)/base[0]!)===13?pay['Royal flush']:pay['Straight flush']):pc===7?pay['Four of a kind']:
        pc===6?pay['Full house']:pc===5?pay.Flush:pc===4?pay.Straight:1;
      const compare=Math.sign(p-dealer);
      profit=raise*compare + (category(dealer)>0?compare:0) + (compare===1?blind-1:compare);
    }
    net+=profit;squared+=profit*profit;staked+=2+raise;
  }
  const avg=net/n, ci=1.96*Math.sqrt((squared/n-avg*avg)/(n-1));
  return {edgePerAnte:-avg,lower95:-avg-ci,upper95:-avg+ci,rtpAllStakes:1+net/staked,raisedEarly};
}
if(import.meta.main){
  const n=sampleRounds(),seed='floor-v1/ultimate/fixed-policy';
  console.info(JSON.stringify({n,seed,...sampleUltimate(n,seed)}));
}
