import {PlayClock} from '../core/clock.ts';

const full=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const compact=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
export function cash(cents:number,exact=true){
  return (cents<0?'−':'')+'CB$ '+(exact?full:compact).format(Math.abs(cents)/100);
}

export function countdown(ticks:number){
  const seconds=Math.max(0,Math.ceil(ticks/PlayClock.hz));
  return Math.floor(seconds/60)+'∶'+String(seconds%60).padStart(2,'0');
}

export function parsePayment(raw:string){
  const parts=/^(\d{1,14})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  if(!parts)return;
  const n=Number(parts[1])*100+Number((parts[2]??'').padEnd(2,'0'));
  if(Number.isSafeInteger(n)&&n>0)return n;
}
