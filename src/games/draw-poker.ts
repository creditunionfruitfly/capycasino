import type { GameAdapter, Piece } from './station-types.ts';
import type { Rng } from '../core/rng.ts';
import catalog from '../../data/floor-programs.json' with {type:'json'};

const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const suits=['♣','♦','♥','♠'];
const ordinary=['Royal flush','Straight flush','Four of a kind','Full house','Flush','Straight','Three of a kind','Two pair','Jacks or better'];
const bonus=[...ordinary.slice(0,2),'Four aces','Four twos to fours','Four fives to kings',...ordinary.slice(3)];
const wild=['Natural royal flush','Four deuces','Wild royal flush','Five of a kind','Straight flush','Four of a kind','Full house','Flush','Straight','Three of a kind'];
export const drawPokerProfiles={'jacks-or-better':ordinary,'bonus-poker':bonus,'deuces-wild':wild};
export type DrawPokerId=keyof typeof drawPokerProfiles;

export function drawDeck(rng:Rng) {
  const deck=Array.from({length:52},(_,i)=>i);
  for (let i=deck.length-1;i>0;i--) {
    const j=rng.int(0,i);
    [deck[i],deck[j]]=[deck[j]!,deck[i]!];
  }
  return deck;
}
export function evaluateDraw(id:DrawPokerId,hand:number[]) {
  const natural=hand.filter(c=>id!=='deuces-wild' || c%13!==0);
  const values=natural.map(c=>c%13), distinct=new Set(values);
  const groups=Array.from(distinct,r=>({rank:r,count:values.filter(v=>v===r).length})).sort((a,b)=>b.count-a.count||b.rank-a.rank);
  const w=5-natural.length, high=groups[0]!, same=high.count+w;
  const flush=natural.every(c=>Math.floor(c/13)===Math.floor(natural[0]!/13));
  const unique=distinct.size===values.length;
  const royal=unique && values.every(r=>r>=8);
  const straight=unique && (Math.max(...values)-Math.min(...values)<=4 || values.every(r=>r===12 || r<=3));
  const full=groups.length===2 && groups[0]!.count<=3 && groups[1]!.count<=2;
  let name='';
  if (flush && royal && w===0) name=id==='deuces-wild'?'Natural royal flush':'Royal flush';
  else if (w===4) name='Four deuces';
  else if (flush && royal) name='Wild royal flush';
  else if (same===5) name='Five of a kind';
  else if (flush && straight) name='Straight flush';
  else if (same===4) name=id!=='bonus-poker'?'Four of a kind':high.rank===12?'Four aces':high.rank<=2?'Four twos to fours':'Four fives to kings';
  else if (full) name='Full house';
  else if (flush) name='Flush';
  else if (straight) name='Straight';
  else if (same===3) name='Three of a kind';
  else if (groups[1]?.count===2) name='Two pair';
  else if (same===2 && high.rank>=9) name='Jacks or better';
  const index=drawPokerProfiles[id].indexOf(name);
  return {name:index<0?'No paying hand':name,multiplier:catalog.profiles[id].grossPays[index]??0};
}
function show(hand:number[],hold:number) {
  return hand.map((c,i):Piece=>({kind:'card',label:'Card '+(i+1),value:ranks[c%13]!+suits[Math.floor(c/13)]!,values:[hold&(1<<i)?'Held':'Unheld']}));
}
function decisions(hold:number) {
  return [...Array.from({length:5},(_,i)=>(hold&(1<<i)?'Release ':'Hold ')+(i+1)),'Draw'];
}
export const drawPokerAdapter:GameAdapter={
  start(_profile,_bet,_stake,rng) {
    const deck=drawDeck(rng),hand=deck.splice(0,5);
    return {pieces:show(hand,0),actions:decisions(0),privateState:{hand,deck,hold:0}};
  },
  act(profile,round,action) {
    const deck=round.privateState.deck as number[], hand=round.privateState.hand as number[];
    const hold=Number(round.privateState.hold);
    if(action==='Draw'){
      const final=hand.map((c,i)=>hold&(1<<i)?c:deck.shift()!);
      const result=evaluateDraw(profile.id as DrawPokerId,final);
      return {pieces:[...show(final,hold),{kind:'message',label:'Final hand',value:result.name}],grossCents:round.stakeCents*result.multiplier};
    }
    const i=decisions(hold).indexOf(action);
    if(i<0 || i>4)throw Error('Invalid hold decision.');
    const next=hold^(1<<i);
    return {pieces:show(hand,next),actions:decisions(next),privateState:{hand,deck,hold:next}};
  },
};
