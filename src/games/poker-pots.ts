export interface Contender {paid:number; folded:boolean; high:number; low:number}
export interface Pot {amount:number; eligible:number[]; awards:number[]; rake:number}
export function splitPots(players:Contender[],button:number,rakeBps:number,cap:number) {
  const levels=[...new Set(players.map(p=>p.paid).filter(p=>p>0))].sort((a,b)=>a-b);
  const awards=players.map(()=>0),pots:Pot[]=[];
  let previous=0,rake=0,contested=0;
  const divide=(amount:number,winners:number[],layer:number[])=>{
    const order=[...winners].sort((a,b)=>(a-button-1+players.length)%players.length-(b-button-1+players.length)%players.length);
    for(const [i,p] of order.entries()){
      const share=Math.floor(amount/order.length)+Number(i<amount%order.length);
      awards[p]!+=share;layer[p]!+=share;
    }
  };
  for(const level of levels) {
    const paid=players.flatMap((p,i)=>p.paid>=level?[i]:[]);
    const amount=(level-previous)*paid.length;previous=level;
    const layer=players.map(()=>0);
    const eligible=paid.filter(i=>!players[i]!.folded);
    // An unmatched raise returns to its owner before rake, even if everyone else folded.
    if(paid.length===1){divide(amount,paid,layer);pots.push({amount,eligible:paid,awards:layer,rake:0});continue;}
    if(!eligible.length)throw Error('No eligible player for a contested pot');
    contested+=amount;
    const take=Math.min(cap,Math.floor(contested*rakeBps/10000))-rake;rake+=take;
    const bestHigh=Math.max(...eligible.map(i=>players[i]!.high)),bestLow=Math.max(...eligible.map(i=>players[i]!.low));
    const half=Number.isFinite(bestLow)?Math.floor((amount-take)/2):0;
    divide(amount-take-half,eligible.filter(i=>players[i]!.high===bestHigh),layer);
    if(half)divide(half,eligible.filter(i=>players[i]!.low===bestLow),layer);
    pots.push({amount,eligible,awards:layer,rake:take});
  }
  return {awards,pots,rake};
}
