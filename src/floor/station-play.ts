import flags from '../../data/flags.json' with {type:'json'};
import games from '../../data/games.json' with {type:'json'};
import machines from '../../data/machine-rules.json' with {type:'json'};
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {drawPokerProfiles} from '../games/draw-poker.ts';
import {adapterFor,profileForStation,resolveProfile,stationPrograms,type ResolvedProfile} from '../games/floor-catalog.ts';
import type {Piece,StationRound} from '../games/station-types.ts';
import type {RunSession} from '../main.ts';
import type {Station} from './resort-seating.ts';
import {bindTicketControls} from './ticket-controls.ts';
import {nextDueTicket} from '../games/due-tickets.ts';
import {ticketAdapter} from '../games/tickets.ts';

const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const money=(v:number)=>'CB$ '+fmt.format(v/100);
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
export function isGameOpen(p:ResolvedProfile,overrides:string[]) {
  return !!adapterFor(p) && (overrides.includes('playable-floor') || overrides.includes(p.gameId) ||
    flags.flags.some(f=>f.id===p.gameId && f.enabled));
}
function button(name:string,fn:()=>void) {
  const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;return b;
}
function line(tag:'p'|'h2'|'h3',content:string) {
  const node=document.createElement(tag);node.textContent=content;return node;
}
function rulesContent(p:ResolvedProfile) {
  const entry=games.games.find(g=>g.id===p.gameId)!;
  const nodes:HTMLElement[]=[line('h2',p.title+' · Rules & Odds'),line('p',p.rules),
    line('p','Wagers '+money(p.minCents)+'–'+money(p.maxCents)+' in increments of '+money(p.stepCents)+'.')];
  const source=catalog.profiles[p.id as keyof typeof catalog.profiles];
  const title=machines.titles[p.id as keyof typeof machines.titles];
  if(title){
    nodes.push(line('h3','Three matching symbols'),...title.symbols.map((s,i)=>line('p',s+' · '+title.triplePays[i]+'× the line stake')),
      line('p','Free spins on reel one stop zero · '+title.freeSpins),line('h3','Paylines'));
    const lines=title.strips.length===3?machines.paylines.slice(0,1):machines.paylines;
    for (const [i,route] of lines.entries()) nodes.push(line('p',String(i+1)+' · '+route.slice(0,title.strips.length).map(n=>['Top','Center','Bottom'][n]).join(' · ')));
  }
  if('grossPays' in source) {
    const names=drawPokerProfiles[p.id as keyof typeof drawPokerProfiles];
    nodes.push(...names.map((s,i)=>line('p',s+' · '+source.grossPays[i]+'×')));
  }
  if('grossByHits' in source){
    nodes.push(line('h3','Keno gross returns'),...source.grossByHits.map((row,i)=>line('p',(i+1)+' spots · '+row.map((v,h)=>v?h+' hits '+v+'×':'').filter(Boolean).join(' · '))));
  }
  if('totalProfitPays' in source)nodes.push(line('p','Totals 4–17 profit odds · '+source.totalProfitPays.join(', ')+' to one.'));
  const rate='targetRtp' in source?'Total RTP '+fmt.format(source.targetRtp*100)+'%':entry.edgeBasis;
  nodes.push(line('p',rate+' · Rules version '+p.version));return nodes;
}
function pieceLine(piece:Piece) {
  const span=document.createElement('span');span.textContent=piece.label+' '+piece.value;
  if(piece.kind==='card'){
    span.className='station-card';
    const suits:Record<string,string>={'♣':'clubs','♦':'diamonds','♥':'hearts','♠':'spades'};
    const suit=suits[piece.value.slice(-1)];
    span.dataset.suit=suit??'hidden';
    if(suit)span.setAttribute('aria-label',piece.label+' '+piece.value.slice(0,-1)+' of '+suit);
  }
  return span;
}
export interface TableView {
  seat(station?:Station,index?:number):void;
  show(station:Station,p:ResolvedProfile,round:StationRound|undefined,fresh:boolean):string|undefined;
}
export function bindStationPlay(session:RunSession, overrides:string[], view:TableView) {
  const panel=el('station-game'),heading=el('station-title'),readout=el('station-result'),receipt=el('station-receipt');
  const actions=el('station-actions'),controls=el('station-betting'),stake=el<HTMLInputElement>('station-stake');
  const bet=el<HTMLSelectElement>('station-bet'),side=el('station-sides'),extras=el('station-extra'),notice=el('station-notice');
  const rulebook=el<HTMLDialogElement>('station-rules');
  let station:Station|undefined,profile:ResolvedProfile|undefined,ticket:ReturnType<typeof bindTicketControls>|undefined;
  let readyTick=0,busy=false, requested:string|undefined,lastDraw='',lastTick=-1;
  const data=()=>session.current.data;
  const open=(p:ResolvedProfile)=>isGameOpen(p,overrides);
  const selected=(s:Station)=>profileForStation(s,data().ticks,data().wagers,requested);
  function rules(){if(!profile)return;rulebook.replaceChildren(...rulesContent(profile),button('Close',()=>rulebook.close()));rulebook.showModal();}
  el('station-rules-button').onclick=rules;
  function display(round?:StationRound,fresh=false) {
    if(!station||!profile)return;
    const pending=round && round.grossCents===undefined;
    const pieces=round?.pieces??[];
    readout.replaceChildren(...pieces.map(pieceLine));
    if(!round)readout.textContent='Place your wager.';
    receipt.textContent=round?'Stake '+money(round.stakeCents)+(pending?' · In play':' · Gross '+money(round.grossCents!)+' · Net '+money(round.grossCents!-round.stakeCents)):'';
    receipt.dataset.result=pending?'pending':!round?'':round.grossCents!>round.stakeCents?'win':round.grossCents===round.stakeCents?'push':'loss';
    const label=profile.entryCents?'Start next session':profile.gameId==='poker-room'?'Buy in':profile.decisions.includes('Roll')?'Roll':profile.decisions.includes('Spin')?'Spin':ticket?'Buy ticket':'Deal';
    controls.hidden=Boolean(pending);
    const revision=data().wagers[station.id];
    actions.replaceChildren(...(pending?round.actions:[label]).map(name=>button(name,()=>void command(pending?name:undefined,revision?.sequence??0,revision?.round?.step??0))));
    for(const b of actions.querySelectorAll('button'))b.disabled=busy;
    const caption=view.show(station,profile,round,fresh);
    if(caption)notice.textContent=caption;
    lastDraw=round?round.id+'/'+round.step:'';
  }
  function buildSides(){
    side.replaceChildren();
    const options=Object.entries(profile!.sideBets??{}).filter(([name])=>name!==bet.value);
    for(const [name,limit] of options){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='number';input.min='0';input.step=String(limit.stepCents/100);
      input.max=String(limit.maxCents/100);input.value='0';input.dataset.side=name;
      label.append(name+' CB$ ',input);side.append(label);
    }
    el('station-side-options').hidden=options.length===0;
  }
  function setProgram(p:ResolvedProfile){
    ticket?.destroy();ticket=undefined;profile=p;panel.hidden=false;heading.textContent=p.title;
    stake.min=String(p.minCents/100);stake.max=String(p.maxCents/100);stake.step=String(p.stepCents/100);stake.value=stake.min;
    bet.replaceChildren(...p.bets.map(b=>new Option(b,b)));bet.parentElement!.hidden=p.bets.length<=1;
    buildSides();bet.onchange=buildSides;notice.textContent='';
    if(['keno','sportsbook-and-racebook'].includes(p.gameId)){
      ticket=bindTicketControls(extras,p.id,data().seed,()=>data().ticks);bet.parentElement!.hidden=true;
    }
    const prior=data().wagers[station!.id]?.round;
    display(prior?.profileId===p.id?prior:undefined);
  }
  async function command(action:string|undefined,sequence:number,step:number) {
    if(!station||!profile||busy || (!action&&data().ticks<readyTick))return;
    const currentStation=station,p=profile,adapter=adapterFor(p);
    if(!adapter)return;
    if(!action && !stake.reportValidity())return;
    if(!action && Array.from(side.querySelectorAll('input')).some(input=>!input.reportValidity()))return;
    const sideBets=Object.fromEntries(Array.from(side.querySelectorAll('input')).filter(i=>i.valueAsNumber>0).map(i=>[i.dataset.side!,Math.round(i.valueAsNumber*100)]));
    busy=true;notice.textContent='';actions.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const round=await session.wager({station:station.id,profileId:p.id,bet:ticket?.bet??bet.value,selection:ticket?.selection,
        sideBets:action?undefined:sideBets,stakeCents:Math.round(stake.valueAsNumber*100),sequence,step,action},p,adapter);
      busy=false;readyTick=data().ticks+12;
      if(currentStation===station && p===profile)display(round,true);
    }catch(e){if(currentStation===station)notice.textContent=e instanceof Error?e.message:'The wager could not be saved.';}
    finally{busy=false;actions.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  function seat(s?:Station,index?:number,request?:string){
    ticket?.destroy();ticket=undefined;requested=request;readyTick=0;station=s;profile=undefined;panel.hidden=true;
    view.seat(s,index);if(!s)return false;
    const p=selected(s);
    if(!p||!open(p))return false;
    setProgram(p);return true;
  }
  function step(ticks:number) {
    if(ticks%30 || ticks===lastTick)return;
    lastTick=ticks;ticket?.update();
    const due=nextDueTicket(data().wagers,ticks);
    if(due&&!busy)void session.wager(due.command,due.profile,ticketAdapter).then(r=>{
      if(station?.id===due.command.station)display(r,true);
    }).catch(()=>{});
    if(!station||!profile||busy)return;
    const r=data().wagers[station.id]?.round;
    if(r && r.profileId===profile.id && lastDraw!==r.id+'/'+r.step)display(r);
  }
  return {enabled:Object.keys(catalog.profiles).some(id=>open(resolveProfile(id)!)),open,seat,step,posted(s:Station){const p=profileForStation(s,data().ticks,data().wagers);return p&&open(p)?p:undefined;},spin(){if(!panel.hidden)actions.querySelector<HTMLButtonElement>('button')?.click();},
    title(s:Station){const p=selected(s);return p&&open(p)?p.title:s.label;},get visible(){return !panel.hidden;}};
}
export function programEntries(stations:Station[],wagers:RunSession['current']['data']['wagers'],ticks:number,open:(p:ResolvedProfile)=>boolean){
  const entries=new Map<string,{profile:ResolvedProfile;station:Station;now:boolean;occupied:boolean;wait:number}>();
  for(const station of stations){
    const choices=stationPrograms(station),live=profileForStation(station,ticks,wagers);
    const round=wagers[station.id]?.round;
    for(const [index,id] of choices.entries()){
      const p=resolveProfile(id);if(!p||!open(p))continue;
      const occupied=!!round&&round.grossCents===undefined&&round.profileId!==id;
      const now=live?.id===id;
      const until=((index-Math.floor(ticks/catalog.rotationTicks)%choices.length+choices.length)%choices.length)*catalog.rotationTicks-ticks%catalog.rotationTicks;
      const next={profile:p,station,now,occupied,wait:Math.ceil(Math.max(0,until)/30)};
      const existing=entries.get(id);
      if(!existing || existing.occupied&&!occupied || !existing.now&&now)entries.set(id,next);
    }
  }
  return Array.from(entries.values()).sort((a,b)=>a.profile.title.localeCompare(b.profile.title));
}
