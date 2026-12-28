import cfg from '../../data/debt.json' with {type:'json'};
import economy from '../../data/economy.json' with {type:'json'};
import {agents,minute,tier,interestPeriod,spotCents,vigCents,type Ledger} from './ledger.ts';

const integer=(n:unknown,max=Number.MAX_SAFE_INTEGER):n is number=>
  typeof n==='number' && Number.isSafeInteger(n) && n>=0 && n<=max;
const actor=(id:string)=>agents.includes(id);
const obj=(v:unknown)=>!!v && typeof v==='object' && !Array.isArray(v);
const sum=(a:number,b:number)=>Math.min(Number.MAX_SAFE_INTEGER,a+b);

/** Reconcile the signed entries before accepting a new revision. Never
 * treat a damaged book as a paid account or a free second advance. */
export function validBook(raw:unknown,t:number):raw is Ledger {
  if(!obj(raw))return false;
  const b=raw as Ledger;
  if(!integer(b.owed)||!integer(b.spotAt)||!integer(b.drinksAt)||!integer(b.compCents)
    ||!integer(b.nerve,100)||!integer(b.soak,minute-1)||!integer(b.hands)||!integer(b.biggest)
    ||!integer(b.sequence)||!integer(b.wins,b.sequence)||!Array.isArray(b.entries)
    ||typeof b.unread!=='boolean'||b.unread&&!b.invited||b.invited!==(b.biggest>=economy.inviteWin*100)
    ||!Array.isArray(b.items)||new Set(b.items).size!==b.items.length
    ||!b.items.every(k=>['spritzer','cigar','yuzu'].includes(k))
    ||!obj(b.rest)||!Object.entries(b.rest).every(([k,v])=>actor(k)&&integer(v))
    ||b.lastOpponent!==undefined&&!actor(b.lastOpponent))return false;
  let balance=0,last=0,next=0,since:number|undefined,interest:number|undefined;
  const cost=()=>Math.min(Number.MAX_SAFE_INTEGER-balance,Math.round(balance*cfg.juice.rate));
  // A cent may round to no interest for many hours. No other boundary
  // can be skipped, duplicated, or moved behind a same-tick payment.
  function skipZero(until:number){
    if(interest===undefined || interest>until || cost())return;
    const count=1+Math.floor((until-interest)/interestPeriod);
    interest=sum(interest,count*interestPeriod);
  }
  for(const [i,line] of b.entries.entries()){
    if(!obj(line)||!integer(line.tick,t)||line.tick<last||!integer(line.balance)||!Number.isSafeInteger(line.cents))return false;
    last=line.tick;
    skipZero(last);
    if(interest!==undefined && interest<=last && line.kind!=='juice')return false;
    if(!balance){
      since=last;
      interest=sum(last,interestPeriod);
    }
    switch(line.kind){
      case 'opening':if(i!==0||line.cents<=0)return false;break;
      case 'spot':
        if(line.cents!==spotCents+vigCents||last<next)return false;
        next=sum(last,cfg.spot.everyMinutes*minute);
        break;
      case 'repay':if(line.cents>=0)return false;break;
      case 'juice':
        if(!balance||line.cents<=0||line.cents!==cost()||last!==interest)return false;
        interest=sum(last,interestPeriod);
        break;
      default:return false;
    }
    balance+=line.cents;
    if(line.balance!==balance)return false;
    if(!balance){since=undefined;interest=undefined;}
  }
  skipZero(t);
  if(interest!==undefined && interest<=t && t!==Number.MAX_SAFE_INTEGER)return false;
  if(b.owed!==balance||b.since!==since||b.spotAt!==next||b.interestAt!==interest)return false;
  const level=tier(b,t),o=b.order;
  if(!level)return o===undefined;
  return !!o && b.sequence>0 && o.tier===level && actor(o.actor) && integer(o.from,t) && integer(o.due)
    && o.due>=sum(o.from,cfg.enforcers.everyMinutes[0]!*minute)
    && o.due>=(b.rest[o.actor]??0)
    && Object.values(cfg.enforcers.tiers).slice(0,level).some(ids=>ids.includes(o.actor));
}
