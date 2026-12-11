const scale=15**5;
export const categoryOf=(score:number)=>Math.floor(score/scale);
const rankNames=['High card','Pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush'];
export function highName(score:number){return rankNames[categoryOf(score)]!;}
function pack(ranks:number[]){return ranks.reduce((value,r,i)=>value+(r+1)*15**(4-i),0);}
function counts(ranks:number[]){
  const groups=new Map<number,number>();
  for(const r of ranks)groups.set(r,(groups.get(r)??0)+1);
  return [...groups.entries()].sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
}
export function highFive(cards:number[]) {
  const ranks=cards.map(c=>c%13),groups=counts(ranks),order=groups.map(g=>g[0]);
  const flush=cards.every(c=>Math.floor(c/13)===Math.floor(cards[0]!/13));
  const wheel=order.join(',')==='12,3,2,1,0';
  const straight=groups.length===5 && (wheel||order[0]! - order[4]! === 4);
  let category=0;
  if(straight && flush)category=8;
  else if(groups[0]![1]===4)category=7;
  else if(groups[0]![1]===3 && groups[1]![1]===2)category=6;
  else if(flush)category=5;
  else if(straight)category=4;
  else if(groups[0]![1]===3)category=3;
  else if(groups[1]![1]===2)category=2;
  else if(groups[0]![1]===2)category=1;
  return category*scale+pack(straight?[wheel?3:order[0]!]:order);
}
export function lowFive(cards:number[],qualifier=13){
  const ranks=cards.map(c=>(c%13+1)%13),groups=counts(ranks);
  if(Math.max(...ranks)>=qualifier)return -Infinity;
  const pattern=groups.map(g=>g[1]).join('');
  const order=['11111','2111','221','311','32','41'].indexOf(pattern);
  return -(order*scale+pack(groups.map(g=>g[0])));
}
export function combinations<T>(items:T[],size:number):T[][]{
  if(size===0)return [[]];
  return items.slice(0,items.length-size+1).flatMap((item,i)=>combinations(items.slice(i+1),size-1).map(s=>[item,...s]));
}
export function bestHigh(cards:number[]){return Math.max(...combinations(cards,5).map(highFive));}
export type Discipline='holdem'|'limit-holdem'|'omaha'|'omaha-eight'|'razz'|'stud'|'stud-eight'|'triple-draw';
export function showdown(game:Discipline,hole:number[],board:number[]){
  const hands=game.startsWith('omaha')?combinations(hole,2).flatMap(h=>combinations(board,3).map(b=>[...h,...b])):combinations([...hole,...board],5);
  const aceLow=game==='razz';
  // Deuce-to-seven counts straights, flushes and aces high. A-5 is an ace-high hand.
  const high=game==='triple-draw'?-highDeuceSeven(hole):Math.max(...hands.map(h=>aceLow?lowFive(h):highFive(h)));
  const low=game==='omaha-eight'||game==='stud-eight'?Math.max(...hands.map(h=>new Set(h.map(c=>c%13)).size===5?lowFive(h,8):-Infinity)):-Infinity;
  return {high,low};
}
function highDeuceSeven(hand:number[]) {
  const ranks=hand.map(c=>c%13).sort((a,b)=>b-a);
  if(ranks.join(',')!=='12,3,2,1,0')return highFive(hand);
  const flush=hand.every(c=>Math.floor(c/13)===Math.floor(hand[0]!/13));
  return (flush?5*scale:0)+pack(ranks);
}
export function cardGlyph(c:number){return ['2','3','4','5','6','7','8','9','10','J','Q','K','A'][c%13]!+['♣','♦','♥','♠'][Math.floor(c/13)]!;}

/** The exposed card selects the forced bring-in. Razz uses ace-low order, high stud uses ace-high. */
export function studBringIn(game:Discipline,players:{seat:number;door:number}[]) {
  const mark=(c:number)=>(game==='razz'?(c%13+1)%13:c%13)*4+Math.floor(c/13);
  const best=players.reduce((a,b)=>(game==='razz'?mark(a.door)>=mark(b.door):mark(a.door)<=mark(b.door))?a:b);
  return best.seat;
}
