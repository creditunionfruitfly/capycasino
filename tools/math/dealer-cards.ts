/** Enumerate ordered eight-deck baccarat point values with exact depletion at every pick. */
export function baccaratReturns() {
  const remaining = [128, ...Array<number>(9).fill(32)];
  let player = 0, banker = 0, ties = 0, dragon = 0;
  function pick(depth:number, probability:number, visit:(value:number, p:number)=>void) {
    for (let v=0;v<10;v++) {
      const n=remaining[v]!;
      remaining[v]=n-1;
      visit(v, probability*n/(416-depth));
      remaining[v]=n;
    }
  }
  function score(p:number,b:number,weight:number,third:boolean) {
    if(p>b) player+=weight;
    else if(b>p) { banker+=weight; if(third && b===7) dragon+=weight; }
    else ties+=weight;
  }
  const hit = ['0123456789','0123456789','0123456789','012345679','234567','4567','67',''];
  pick(0,1,(p1,a)=>pick(1,a,(b1,b)=>pick(2,b,(p2,c)=>pick(3,c,(b2,d)=>{
    const p=(p1+p2)%10, bank=(b1+b2)%10;
    if(p>=8 || bank>=8) return score(p,bank,d,false);
    if(p>=6) {
      if(bank>=6) return score(p,bank,d,false);
      return pick(4,d,(card,e)=>score(p,(bank+card)%10,e,true));
    }
    pick(4,d,(card,e)=>{
      const pt=(p+card)%10;
      if(hit[bank]!.includes(String(card))) pick(5,e,(last,f)=>score(pt,(bank+last)%10,f,true));
      else score(pt,bank,e,false);
    });
  }))));
  return {banker:banker*1.95+ties,player:player*2+ties,tie:ties*9,ezBanker:banker*2+ties-dragon};
}

export function alwaysWarReturn(decks:number) {
  const sameRank=decks*4, cards=sameRank*13, tie=(sameRank-1)/(cards-1);
  const tieAgain=((sameRank-2)*(sameRank-3)+12*sameRank*(sameRank-1))/((cards-2)*(cards-3));
  const netAtWar=(1+tieAgain)/2-2*(1-tieAgain)/2;
  return 1+tie*netAtWar;
}
