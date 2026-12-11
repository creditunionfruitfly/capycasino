/** Exact marginal five-card categories for five, six or seven dealt cards from a 52-card deck. */
const choose4=[1,4,6,4,1],choose3=[1,3,3,1,0];
function straight(mask:number){
  for(let high=12;high>=4;high--)if(((mask>>(high-4))&31)===31)return high;
  return (mask&4111)===4111?3:-1;
}
export function categoryCounts(n:5|6|7) {
  const freq:Record<string,number>={},counts=Array<number>(13).fill(0);
  function add(label:string,ways:number){freq[label]=(freq[label]??0)+ways;}
  function finish(total:number){
    let mask=0,pairs=0,trips=0,quads=0;
    for(let r=0;r<13;r++)if(counts[r]){
      mask|=1<<r;
      if(counts[r]===2)pairs++;
      if(counts[r]===3)trips++;
      if(counts[r]===4)quads++;
    }
    let base='High card';
    if(quads)base='Four of a kind';
    else if(trips>=2 || (trips && pairs))base='Full house';
    else if(straight(mask)>=0)base='Straight';
    else if(trips)base='Three of a kind';
    else if(pairs>=2)base='Two pair';
    else if(pairs)base='Pair';
    // Enumerate which ranks occur in one distinguished suit. For <=7 cards two flush suits cannot coexist.
    let other=total;
    for(let subset=mask;subset;subset=(subset-1)&mask){
      let bits=0;
      for(let x=subset;x;x&=x-1)bits++;
      if(bits<5)continue;
      let ways=4;
      for(let r=0;r<13;r++)if(counts[r])ways*=choose3[counts[r]!-Number(Boolean(subset&(1<<r)))]!;
      if(!ways)continue;
      const high=straight(subset);
      add(high===12?'Royal flush':high>=0?'Straight flush':'Flush',ways);other-=ways;
    }
    add(base,other);
  }
  function ranks(r:number,left:number,ways:number) {
    if(r===13){ if(left===0)finish(ways); return; }
    const limit=Math.min(4,left);
    for(let k=Math.max(0,left-4*(12-r));k<=limit;k++){counts[r]=k;ranks(r+1,left-k,ways*choose4[k]!);}
  }
  ranks(0,n,1);
  return freq;
}
export function paidReturn(counts:Record<string,number>,grossPay:Record<string,number>) {
  const combos=Object.values(counts).reduce((a,b)=>a+b,0);
  return Object.entries(counts).reduce((sum,[key,n])=>sum+n*(grossPay[key]??0),0)/combos;
}
