import type { Rng } from '../core/rng.ts';
import type { GameAdapter, GameStep, JsonObject, Piece, TableProfile } from './station-types.ts';

const regular=[4,5,6,8,9,10],extended=[2,3,4,5,6,8,9,10,11,12];
const points=(p:TableProfile)=>p.gameId==='crapless-craps'?extended:regular;
export function crapsBets(p:TableProfile) {
  return p.bets.flatMap(b=>b==='Odds'?[]:b==='Place'?points(p).map(n=>'Place '+n):[b]);
}
const placeRatio:Record<number,[number,number]>={2:[11,2],3:[11,4],4:[9,5],5:[7,5],6:[7,6],8:[7,6],9:[7,5],10:[9,5],11:[11,4],12:[11,2]};
function play(p:TableProfile,bet:string,unit:number,rng:Rng,memory:JsonObject,point:number,odds:number,extra=0):GameStep {
  const faces=[rng.int(1,6),rng.int(1,6)],sum=faces[0]!+faces[1]!;
  const pieces:Piece[]=faces.map((n,i)=>({kind:'die',label:'Die '+(i+1),value:String(n)}));
  const tablePoint=Number(memory.tablePoint??0);
  const nextPoint=tablePoint ? sum===7 || sum===tablePoint?0:tablePoint : points(p).includes(sum)?sum:0;
  const state={...memory,tablePoint:nextPoint};
  pieces.push({kind:'message',label:'Table point',value:String(nextPoint||'Off')});
  const place=bet.startsWith('Place '),dont=bet.startsWith('Don’t'),target=place?Number(bet.slice(6)):point;
  let grossCents:number|undefined;
  if(place){
    if(sum===target){const [n,d]=placeRatio[target]!;grossCents=unit+Math.floor(unit*n/d);}
    if(sum===7)grossCents=0;
  }else if(!point){
    if(!points(p).includes(sum)){
      const natural=sum===7||sum===11,bar=dont&&sum===12;
      grossCents=bar?unit:(dont?!natural:natural)?unit*2:0;
    }else point=sum;
  }else if(sum===7 || sum===point){
    const win=dont?sum===7:sum===point;
    const ways=6-Math.abs(7-point);
    grossCents=win?2*unit+odds+Math.floor(odds*(dont?ways:6)/(dont?6:ways)):0;
  }
  if(grossCents!==undefined)return {pieces,grossCents,state,extraStakeCents:extra};
  pieces.push({kind:'message',label:'Your wager',value:place?bet:bet+' · '+point});
  return {pieces,state,extraStakeCents:extra,actions:!place&&!odds?['Roll','Add odds and roll']:['Roll'],
    privateState:{unit,point,odds}};
}
export const crapsAdapter:GameAdapter={
  start(p,bet,unit,rng,s){
    if((bet==='Come'||bet==='Don’t come') && !s.memory.tablePoint) throw Error('Come wagers open when the table has a point.');
    if((bet==='Pass'||bet==='Don’t pass') && s.memory.tablePoint)throw Error('Line wagers open on the come-out. Choose Come or Place.');
    return play(p,bet,unit,rng,s.memory,0,0);
  },
  act(p,r,action,rng,s){
    const unit=Number(r.privateState.unit),extra=action==='Add odds and roll'?unit:0;
    return play(p,r.bet,unit,rng,s.memory,Number(r.privateState.point),Number(r.privateState.odds)+extra,extra);
  },
};
