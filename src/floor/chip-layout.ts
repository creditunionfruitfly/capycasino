import {chipDenominations,chipPalette} from './piece-motion.ts';
import type {ResolvedProfile} from '../games/floor-catalog.ts';
import type {StationState} from '../games/station-types.ts';
import {crapsSpotOptions,crapsRoom} from '../games/floor-craps.ts';
import type {Station} from './resort-seating.ts';
import catalog from '../../data/floor-programs.json' with {type:'json'};
import poker from '../../data/poker-room.json' with {type:'json'};

export const chipGame=(s:Station,p:ResolvedProfile)=>s.kind==='table'||s.kind==='rail'||(s.kind==='cabinet'&&p.gameId==='video-poker');
export const isCraps=(p:ResolvedProfile)=>p.gameId==='craps'||p.gameId==='crapless-craps';
const amount=(n:number)=>(n/100).toLocaleString('en-US');
const cash=(n:number)=>'CB$ '+amount(n);
function limits(p:ResolvedProfile,name:string){
  const side=p.sideBets?.[name];
  if(side)return side;
  const source=catalog.profiles[p.id as keyof typeof catalog.profiles];
  if('stakes' in source){
    const mixed=Object.hasOwn(poker.rotations,p.id);
    const blind=source.stakes[p.bets.indexOf(name)]![mixed?0:1]!*100;
    return {minCents:blind*poker.minBuyInBlinds,maxCents:blind*poker.maxBuyInBlinds,stepCents:p.stepCents};
  }
  return p;
}
function family(p:ResolvedProfile,spot:string){
  if(p.gameId.startsWith('roulette-'))return spot.match(/^(Straight|Split|Corner|Street|Six line|Column|Dozen) /)?.[1]??'Outside';
  if(p.gameId==='sic-bo')return spot.match(/^(Specific triple|Double|Single number|Two-die combination|Total) /)?.[1]??'Main';
  return '';
}

// Draft chips keep their denominations. Only aggregate cents cross the save boundary.
export function chipDraft(p:ResolvedProfile,station?:StationState){
  const stacks=new Map<string,number[]>(),craps=isCraps(p);
  const room=craps?crapsRoom(p,station):undefined;
  const names=craps?crapsSpotOptions(p,station):p.bets;
  const continuing=craps&&!!station?.round&&station.round.grossCents===undefined;
  const main=()=>Array.from(stacks,([bet,values])=>({bet,stakeCents:values.reduce((a,b)=>a+b,0)})).filter(s=>!p.sideBets?.[s.bet]);
  const total=()=>main().reduce((a,v)=>a+v.stakeCents,0);
  const sides=()=>Object.fromEntries([...stacks].filter(([n])=>!!p.sideBets?.[n]).map(([n,c])=>[n,c.reduce((a,b)=>a+b,0)]));
  const matching=p.gameId==='let-it-ride'?3:p.gameId==='ultimate-texas-hold-em'?2:1;
  const cost=()=>total()*matching+Object.values(sides()).reduce((a,b)=>a+b,0);
  function remove(name:string,value:number){
    const stack=stacks.get(name),index=stack?.lastIndexOf(value);
    if(!stack||index===undefined||index<0)return;
    stack.splice(index,1);if(!stack.length)stacks.delete(name);
  }
  function add(name:string,value:number,balance:number){
    if(!names.includes(name)||!chipDenominations.includes(value)||value%p.stepCents)return 'Choose a legal chip.';
    if(p.gameId==='poker-room'&&stacks.size&&!stacks.has(name))return 'Remove the other buy-in first.';
    const stack=stacks.get(name)??[],limit=limits(p,name);
    const max=room?.limit(name)??limit.maxCents;
    if(value+stack.reduce((a,b)=>a+b,0)>max)return name+' maximum '+cash(max);
    if(room&&total()+value>room.available)return 'Remaining table limit '+cash(room.available);
    if(!p.sideBets?.[name]&&total()+value>p.maxCents)return 'Table maximum '+cash(p.maxCents);
    stacks.set(name,stack);stack.push(value);
    if(cost()>balance){remove(name,value);return 'Insufficient CB$.';}
    return '';
  }
  function problem(){
    if(!main().length&&(!continuing||stacks.size))return 'Place a main wager.';
    for(const [name,stack] of stacks){
      const limit=limits(p,name),sum=stack.reduce((a,b)=>a+b,0);
      if(sum<limit.minCents||(sum-limit.minCents)%limit.stepCents)return name+' minimum '+cash(limit.minCents);
    }
    return '';
  }
  function wager(){
    const spots=main();
    return {bet:spots[0]?.bet??station?.round?.bet??'',stakeCents:total(),sideBets:sides(),
      spots:spots.length>1||(craps&&spots.length)?spots:undefined};
  }
  return {names,stacks,add,remove,problem,cost,wager,continuing};
}

export function buildChipLayout(p:ResolvedProfile,state:StationState|undefined,balance:()=>number,changed:(message:string,play:boolean)=>void){
  const draft=chipDraft(p,state);
  const board=document.getElementById('chip-board')!,tray=document.getElementById('chip-tray')!;
  const summary=document.getElementById('chip-total')!;
  const field=document.createElement('div');field.className='felt-spots';
  const groups=[...new Set(draft.names.map(n=>family(p,n)))];
  const filter=document.createElement('select');filter.setAttribute('aria-label','Betting area');
  for(const g of groups)filter.add(new Option(g,g));
  if(groups.length>1)filter.add(new Option('Placed chips','placed'));
  board.replaceChildren(...(groups.length>1?[filter]:[]),field);tray.replaceChildren();
  const values=chipDenominations.filter(n=>n<=p.maxCents&&n%p.stepCents===0).reverse();
  let value=values.filter(n=>n<=p.minCents).at(-1)??values[0]!;
  function button(label:string,fn:()=>void){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
  }
  function chip(n:number,fn:()=>void){
    const b=button(n>=100000?String(n/100000)+'k':amount(n),fn);
    b.className='clay-chip';b.dataset.cents=String(n);
    b.style.setProperty('--clay',chipPalette[chipDenominations.indexOf(n)]!);
    return b;
  }
  for(const n of values){
    const b=chip(n,()=>{value=n;selectChip();});
    b.setAttribute('aria-label','Select '+cash(n)+' chip');tray.append(b);
  }
  function selectChip(){
    for(const b of tray.querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.cents)===value));
  }
  function take(name:string,n:number){
    draft.remove(name,n);refresh();changed('',true);
  }
  function refresh(){
    const cost=draft.cost();
    summary.textContent=cost?cash(cost):'Min '+cash(p.minCents);
    if(filter.value==='placed'&&!cost)filter.selectedIndex=0;
    if(groups.length>1)filter.options[groups.length]!.disabled=!cost;
    field.replaceChildren();
    const names=filter.value==='placed'?[...draft.stacks.keys()]:draft.names.filter(n=>family(p,n)===filter.value);
    for(const name of names){
      const spot=document.createElement('div');spot.className='felt-spot';
      const stack=draft.stacks.get(name)??[];
      const title=name==='Main'?'Main bet':name==='Hand'?'Bet':name==='Enter'?'Entry':name;
      const plus=button(title.replace(/^(Straight|Split|Street|Corner|Six line|Double|Single number|Specific triple|Two-die combination|Total) /,' '),()=>{
        const error=draft.add(name,value,balance());
        if(!error)refresh();
        changed(error,!error);
      });
      plus.dataset.spot=name;plus.setAttribute('aria-label','Place chip on '+title);
      spot.append(plus);
      for(const n of new Set(stack)){
        const count=stack.filter(v=>v===n).length;
        const pop=chip(n,()=>take(name,n));
        pop.dataset.remove=name;
        pop.setAttribute('aria-label','Remove '+cash(n)+' from '+title+' ('+count+' placed)');
        if(count>1)pop.dataset.count=String(count);
        spot.append(pop);
      }
      field.append(spot);
    }
  }
  // Keep the current keyboard target and scroll position stable as stacks change.
  field.addEventListener('click',e=>{
    const target=(e.target as HTMLElement).closest('button');
    if(!target)return;
    const {spot,remove,cents}=target.dataset;
    const buttons=Array.from(field.querySelectorAll('button'));
    (buttons.find(b=>remove&&b.dataset.remove===remove&&b.dataset.cents===cents)
      ??buttons.find(b=>b.dataset.spot===(spot??remove))??filter).focus({preventScroll:true});
  });
  filter.onchange=()=>{field.scrollLeft=0;refresh();};
  selectChip();refresh();
  return {...draft,take,shortcut(key:string){
    const b=tray.querySelectorAll('button')[Number(key)-1];if(!b||tray.closest('[hidden]'))return false;
    b.click();b.scrollIntoView({block:'nearest',inline:'nearest'});return true;
  }};
}
