import type {Rng} from '../core/rng.ts';
import type {GameAdapter,GameStep,JsonObject,Piece,SpotStake,StationRound,StationState,TableProfile} from './station-types.ts';

const regular=[4,5,6,8,9,10],extended=[2,3,4,5,6,8,9,10,11,12];
const points=(p:TableProfile)=>p.gameId==='crapless-craps'?extended:regular;
export function crapsBets(p:TableProfile) {
  return p.bets.flatMap(b=>b==='Odds'?[]:b==='Place'?points(p).map(n=>'Place '+n):[b]);
}
const placeRatio:Record<number,[number,number]>={2:[11,2],3:[11,4],4:[9,5],5:[7,5],6:[7,6],8:[7,6],9:[7,5],10:[9,5],11:[11,4],12:[11,2]};
interface Contract extends JsonObject {name:string;unit:number;point:number;odds:number}
const contract=(name:string,unit:number,point=0,odds=0):Contract=>({name,unit,point,odds});

function contracts(r:StationRound) {
  const {bets,unit,point,odds}=r.privateState;
  return (bets as Contract[]|undefined)??[contract(r.bet,Number(unit),Number(point),Number(odds))];
}
const atRisk=(bets:Contract[])=>bets.reduce((n,b)=>n+b.unit+b.odds,0);

/** Public exposure remaining on this roll and on a particular odds position. */
export function crapsRoom(p:TableProfile,s?:StationState){
  const r=s?.round,live=r&&r.grossCents===undefined?contracts(r):[];
  const available=p.maxCents-atRisk(live);
  return {available,limit(name:string){
    if(!name.startsWith('Odds '))return available;
    const b=live[Number(name.slice(5))-1];
    return b?Math.min(available,b.unit-b.odds):0;
  }};
}

/** The table point governs new line bets; each existing contract has its own odds limit. */
export function crapsSpotOptions(p:TableProfile,s?:StationState):string[] {
  const r=s?.round,live=r&&r.grossCents===undefined?contracts(r):[];
  if(atRisk(live)+p.minCents>p.maxCents)return [];
  const point=Number(s?.memory.tablePoint??0);
  const names=crapsBets(p).filter(name=>name.startsWith('Place ') ||
    (point?name==='Come'||name==='Don’t come':name==='Pass'||name==='Don’t pass'));
  for(const [i,b] of live.entries())if(b.point && !b.name.startsWith('Place ') && b.unit-b.odds>=p.minCents)
    names.push('Odds '+(i+1));
  return names;
}
function placeSpots(p:TableProfile,bets:Contract[],spots:SpotStake[]) {
  const total=atRisk(bets)+spots.reduce((sum,s)=>sum+s.stakeCents,0);
  if(total>p.maxCents)throw Error('Working wagers exceed the posted table maximum.');
  for(const {bet,stakeCents} of spots){
    if(bet.startsWith('Odds ')){
      const b=bets[Number(bet.slice(5))-1];
      if(!b || !b.point || b.odds+stakeCents>b.unit)throw Error('Odds exceed the underlying line stake.');
      b.odds+=stakeCents;
    }else{
      const active=bet.startsWith('Place ')?bets.find(b=>b.name===bet):undefined;
      if(active)active.unit+=stakeCents;
      else bets.push(contract(bet,stakeCents));
    }
  }
}

/** Settle one contract or carry its point into the next roll. */
function award(p:TableProfile,b:Contract,sum:number) {
  const {name,unit,odds}=b,dont=name.startsWith('Don’t');
  if(name.startsWith('Place ')){
    const target=Number(name.slice(6)),[n,d]=placeRatio[target]!;
    if(sum===target)return unit+Math.floor(unit*n/d);
    return sum===7?0:undefined;
  }
  if(!b.point) {
    if(points(p).includes(sum)){b.point=sum;return;}
    if(dont && sum===12)return unit;
    return (dont?sum!==7&&sum!==11:sum===7||sum===11)?2*unit:0;
  }
  if(sum!==7 && sum!==b.point)return;
  const won=dont?sum===7:sum===b.point,ways=6-Math.abs(7-b.point);
  return won?2*unit+odds+Math.floor(odds*(dont?ways:6)/(dont?6:ways)):0;
}
function choices(p:TableProfile,bets:Contract[],tablePoint:number) {
  const actions=['Roll'];
  for(const [i,b] of bets.entries()){
    if(b.point&&!b.odds&&!b.name.startsWith('Place '))actions.push(bets.length===1?'Add odds and roll':'Odds '+(i+1)+' and roll');
  }
  if(tablePoint) {
    const names=['Come',...(p.gameId==='crapless-craps'?[]:['Don’t come']),...points(p).map(n=>'Place '+n)];
    for(const name of names)if(!name.startsWith('Place ')||!bets.some(b=>b.name===name))actions.push('Add '+name+' and roll');
  }
  return actions;
}
function play(p:TableProfile,unit:number,rng:Rng,memory:JsonObject,bets:Contract[],collected:number,extra=0,layout=false):GameStep {
  const faces=[rng.int(1,6),rng.int(1,6)],sum=faces[0]!+faces[1]!;
  const pieces:Piece[]=faces.map((n,i)=>({kind:'die',label:'Die '+(i+1),value:String(n)}));
  const tablePoint=Number(memory.tablePoint??0);
  const nextPoint=tablePoint ? sum===7 || sum===tablePoint?0:tablePoint : points(p).includes(sum)?sum:0;
  const state={...memory,tablePoint:nextPoint};
  pieces.push({kind:'message',label:'Table point',value:String(nextPoint||'Off')});
  const remaining:Contract[]=[];
  for(const b of bets){
    const gross=award(p,b,sum);
    if(gross===undefined){
      remaining.push(b);pieces.push({kind:'message',label:b.name,value:(b.point?'Point '+b.point:'Working')+(b.odds?' + odds':'')});
    }else {collected+=gross;pieces.push({kind:'chips',label:b.name+' gross',value:String(gross)});}
  }
  if(!remaining.length)return {pieces,grossCents:collected,state,extraStakeCents:extra};
  return {pieces,state,extraStakeCents:extra,actions:layout?['Roll']:choices(p,remaining,nextPoint),
    privateState:{unit,point:remaining[0]!.point,odds:remaining[0]!.odds,bets:remaining,collected}};
}
export const crapsAdapter:GameAdapter={
  spotBets:crapsSpotOptions,
  start(p,bet,unit,rng,s){
    if(s.spots){
      const bets:Contract[]=[];
      placeSpots(p,bets,s.spots);
      return play(p,s.spots[0]!.stakeCents,rng,s.memory,bets,0,0,true);
    }
    if((bet==='Come'||bet==='Don’t come') && !s.memory.tablePoint)throw Error('Come wagers open when the table has a point.');
    if((bet==='Pass'||bet==='Don’t pass') && s.memory.tablePoint)throw Error('Line wagers open on the come-out. Choose Come or Place.');
    return play(p,unit,rng,s.memory,[contract(bet,unit)],0);
  },
  act(p,r,action,rng,s){
    const unit=Number(r.privateState.unit);
    const bets=contracts(r).map(b=>({...b}));
    let extra=0;
    if(s.spots)placeSpots(p,bets,s.spots);
    else if(action!=='Roll'){
      extra=unit;
      if(action==='Add odds and roll')bets[0]!.odds=unit;
      else if(action.startsWith('Odds '))bets[Number(action.split(' ')[1])-1]!.odds=unit;
      else bets.push(contract(action.slice(4,-9),unit));
    }
    return play(p,unit,rng,s.memory,bets,Number(r.privateState.collected??0),extra,Boolean(s.spots||r.spots));
  },
};
