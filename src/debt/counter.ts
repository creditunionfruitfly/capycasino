import terms from '../../data/ledger.json' with {type:'json'};
import economy from '../../data/economy.json' with {type:'json'};
import games from '../../data/games.json' with {type:'json'};
import type {SaveData} from '../core/player-run.ts';
import type {StationRound} from '../games/station-types.ts';
import {compsAllowed,tableComp} from '../heat/watch.ts';
import {borrow,minute,recordPlay,repay,type Ledger} from './ledger.ts';
import {cheeseBooth,vipAllowed,type Booth} from './vip.ts';

export type Site='cashier-main'|'cashier-vip'|`booth-${Booth}`|keyof typeof terms.sites;
export type Item=keyof typeof terms.bar;
export type Service={kind:'read'|'spot'}|{kind:'pay';cents:number}|{kind:'order';item:Item|'plate';comp:boolean};
export const bars=Object.keys(terms.bar) as Item[];
export const price=(item:Item|'plate')=>100*(item==='plate'?economy.platePrice:terms.bar[item].price);
export function atDesk(g:SaveData,site:Site,guard=true){
  if(guard && site.endsWith('-vip') && !vipAllowed(g))return false;
  if(site.startsWith('booth-'))return site==='booth-'+cheeseBooth(g.ticks);
  return site==='cashier-main'||site==='cashier-vip'||Object.hasOwn(terms.sites,site);
}

/** The floor supplies a site only from a completed walk or conversation at
 * that booth. Recheck schedule, admission, terms and stock at commit. */
export function serve(g:SaveData,site:Site|undefined,request:Service,guard=true){
  const b=g.ledger;
  if(!b||g.collection)return false;
  if(request.kind==='read'){
    if(!b.unread)return false;
    b.unread=false;return true;
  }
  if(!site||!atDesk(g,site,guard))return false;
  const booth=site.startsWith('booth-');
  if(request.kind==='spot')return booth && borrow(g);
  if(request.kind==='pay')return (booth||site.startsWith('cashier-')) && repay(g,request.cents);
  if(request.kind!=='order')return false;
  const {item,comp}=request;
  if(item==='plate'){
    if(site!=='grazing-garden'||b.nerve>=100)return false;
  }else if(site!=='citrus-bar'||!bars.includes(item)||b.items.includes(item))return false;
  const cost=price(item);
  if(comp){
    if(!compsAllowed(g)||b.compCents<cost)return false;
    b.compCents-=cost;
  }else{
    if(g.balanceCents<cost)return false;
    g.balanceCents-=cost;
  }
  if(item==='plate')restore(b,economy.plateNerve);
  else b.items.push(item);
  return true;
}
function restore(b:Ledger,n:number){
  b.nerve=Math.min(100,b.nerve+n);
  if(b.nerve===100)b.soak=0;
}

const edges=new Map(games.games.map(game=>[game.id,game.targetEdge]));
interface Room {tournament:boolean;seats:{stack:number;paid:number}[]}
function pokerHand(b:Ledger,action:string|undefined,prior:StationRound|undefined,r:StationRound){
  if(action===tableComp||action==='Cash out')return;
  const after=r.privateState.room as unknown as Room|undefined;
  if(!r.actions.includes('Next hand')&&r.grossCents===undefined)return;
  const before=action?prior?.privateState.room as unknown as Room|undefined:undefined;
  // Between-hand stacks are real cents only in a cash game. An invitation
  // is for a single pot net of that hand's contribution, never the buy-in,
  // a sum of many small wins or tournament chips.
  if((after??before)?.tournament){
    recordPlay(b,r.stakeCents,r.grossCents??0);
    return;
  }
  const seat=before?.seats[0];
  const start=seat?seat.stack+(action==='Next hand'?0:seat.paid):r.stakeCents;
  recordPlay(b,start,after?.seats[0]?.stack??0);
}
/** Apply exactly once, alongside an accepted guest reservation. No NPCs,
 * updated meters, timed draws still in flight or table buy-ins qualify. */
export function receipt(g:SaveData,game:string,action:string|undefined,prior:StationRound|undefined,r:StationRound){
  const b=g.ledger;
  if(!b)return;
  const before=b.hands;
  if(game==='poker-room')pokerHand(b,action,prior,r);
  else recordPlay(b,r.stakeCents,r.grossCents);
  if(!compsAllowed(g))return;
  if(b.hands>before){
    const rebate=Math.round(r.stakeCents*(edges.get(game)??0)*economy.compShare);
    b.compCents=Math.min(Number.MAX_SAFE_INTEGER,b.compCents+rebate);
  }
  if((action===tableComp || (b.hands>before && g.ticks>=b.drinksAt)) && b.nerve<100){
    restore(b,economy.drinkNerve);
    b.drinksAt=Math.min(Number.MAX_SAFE_INTEGER,g.ticks+terms.freeDrinkMinutes*minute);
  }
}
