import cfg from '../../data/heat.json' with {type:'json'};
import {retainedSignals,type Pit} from './watch.ts';

function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
function natural(n:unknown,max=Number.MAX_SAFE_INTEGER):n is number{
  return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
}
function id(s:unknown):s is string{return typeof s==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(s);}
function amount(v:unknown,seat:boolean){
  return v===undefined||object(v)&&(!seat||id(v.station))&&id(v.profile)&&natural(v.cents)&&v.cents>0;
}

/** A v5 additive field. Earlier guest books have no observation history. */
export function validPit(v:unknown,ticks:number,heat:number):v is Pit{
  if(!object(v)||!natural(v.timeOuts)||!amount(v.bet,true)||!amount(v.flat,false))return false;
  const prior=(n:unknown)=>natural(n,ticks);
  for(const key of ['tipsAt','checksAt'])if(v[key]!==undefined&&!prior(v[key]))return false;
  if(v.warning!==undefined&&(typeof v.warning!=='string'||!['notice','watch','backoff','host'].includes(v.warning)))return false;
  const {hands,tables,passes,vacancies,history,turned,drop,custody}=v;
  const visits=(rows:unknown)=>Array.isArray(rows)&&rows.length<=512&&rows.every(row=>
    Array.isArray(row)&&row.length===2&&id(row[0])&&prior(row[1]));
  if(!visits(tables)||!visits(passes)||!visits(vacancies))return false;
  if(!Array.isArray(hands)||hands.length>cfg.signals.betTracksCount.window||!hands.every(pair=>
    Array.isArray(pair)&&pair.length===2&&natural(pair[0])&&pair[0]>0&&Number.isFinite(pair[1])))return false;
  if(!Array.isArray(history)||history.length>retainedSignals||!history.every(item=>object(item)&&
    typeof item.signal==='string'&&Object.hasOwn(cfg.signals,item.signal)&&prior(item.tick)&&natural(item.points,cfg.thresholds.surround)))return false;
  if(drop!==undefined&&(!object(drop)||!id(drop.station)||!natural(drop.age,cfg.signals.wonging.leaveRounds)))return false;
  if(turned!==undefined&&(!object(turned)||!id(turned.station)||!id(turned.profile)||!natural(turned.sequence)||
    !natural(turned.heat,cfg.thresholds.surround)||typeof turned.raised!=='boolean'||typeof turned.entering!=='boolean'))return false;
  if(custody===undefined)return true;
  return v.timeOuts>0&&v.warning===undefined&&object(custody)&&natural(custody.guards,cfg.scene.maxGuards)&&
    custody.guards>=cfg.scene.minGuards&&(custody.started===undefined||prior(custody.started))&&
    (custody.released===true?heat===cfg.timeOut.heatAfter&&prior(custody.started):
      custody.released===undefined&&heat===cfg.thresholds.surround);
}
