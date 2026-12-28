import {buildChipLayout,chipGame,isCraps} from './chip-layout.ts';
import {vipEnabled,vipNotice,vipVisitAllowed} from '../debt/vip.ts';
import {tableComp} from '../heat/watch.ts';
import collectionLines from '../../data/enforcers.json' with {type:'json'};
import heatRules from '../../data/heat.json' with {type:'json'};
import indices from '../../data/heat-indices.json' with {type:'json'};
import {miniHands} from './mini-hands.ts';
import flags from '../../data/flags.json' with {type:'json'};
import returns from '../../data/floor-returns.json' with {type:'json'};
import machines from '../../data/machine-rules.json' with {type:'json'};
import sessions from '../../data/floor-sessions.json' with {type:'json'};
import catalog from '../../data/floor-programs.json' with {type:'json'};
import {drawPokerProfiles} from '../games/draw-poker.ts';
import {adapterFor,profileForStation,rawAdapterFor,resolveProfile,stadiumRules,stationPrograms,type ResolvedProfile} from '../games/floor-catalog.ts';
import {visibleRound,type Piece,type PublicRound} from '../games/station-types.ts';
import type {RunSession} from '../main.ts';
import type {Station} from './resort-seating.ts';
import {bindTicketControls} from './ticket-controls.ts';
import {nextDueTicket} from '../games/due-tickets.ts';
import {liveTableBoard} from '../games/shared-table.ts';
import {sourceFor} from '../games/floor-catalog.ts';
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
function rulesContent(p:ResolvedProfile,posted:ResolvedProfile,watching:boolean) {
  const result: {basis:string;rtp:number|null;lower95?:number;upper95?:number;notes?:string}=returns.profiles[p.id as keyof typeof returns.profiles];
  const nodes:HTMLElement[]=[line('h2',posted.title+' · Rules & Odds'),...(p.id===posted.id?[]:[line('h3','Live source · '+p.title)]),line('p',p.rules),
    line('p','Wagers '+money(posted.minCents)+'–'+money(posted.maxCents)+' in increments of '+money(posted.stepCents)+'.')];
  if(watching && heatRules.blackjackGames.includes(p.gameId)){
    const {gross,stakeDivisor}=indices.insurance;
    nodes.push(line('h3','Insurance'),line('p','Against an ace, you may put up 1/'+stakeDivisor+
      ' of the main bet before the peek. Dealer blackjack pays '+(gross-1)+' to 1. Stand declines insurance and stands. The main return below excludes this optional bet.'));
  }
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
  const pay=(heading:string,rows:Record<string,number>,suffix:string)=>{
    nodes.push(line('h3',heading),...Object.entries(rows).map(([name,n])=>line('p',name+' · '+n+suffix)));
  };
  if('stopCounts' in source)nodes.push(line('h3','54 wheel stops'),...source.bets.map((name,i)=>line('p',name+' · '+source.stopCounts[i]+' stops · '+source.profitPays[i]+':1')));
  if('bonus21' in source)pay('Unsplit, undoubled 21 bonus',source.bonus21,':1');
  if('grossByRank' in source)pay('Gross return per unit',source.grossByRank,'×');
  if('tripsGross' in source)pay('Trips gross return',source.tripsGross,'×');
  if('blindGross' in source)pay('Blind gross return',source.blindGross,'×');
  if('sixCardBonusGross' in source)pay('Six-card bonus gross return',source.sixCardBonusGross,'×');
  if('sideBets' in source){
    nodes.push(line('h3','Optional side wagers'),...Object.entries(source.sideBets).map(([name,v])=>line('p',name+' · '+money(v.minCents)+'–'+money(v.maxCents))));
    if('pairGrossPay' in source)nodes.push(line('p','Yuzu Pair returns '+source.pairGrossPay+'× the side wager on matched ranks.'));
    if('Progressive' in source.sideBets){
      const meter=sessions.studProgressive;
      nodes.push(line('p','Progressive reset '+money(meter.resetCents)+' · '+money(meter.contributionCents)+' from each side bet funds the meter.'),
        line('p','Royal flush takes the meter. Straight flush takes '+meter.straightFlushBps/100+'%.'),
        ...Object.entries(meter.fixedCents).map(([name,v])=>line('p',name+' · '+money(v))));
    }
  }
  if('entryCents' in source)nodes.push(line('p','Entry '+money(source.entryCents)+' · '+source.startingChips+' tournament chips · levels every '+source.levelHands+' hands.'));
  if('promotions' in source)nodes.push(line('p','Promotions · '+source.promotions.join(' · ')));
  nodes.push(line('h3','Return calculation'),line('p',result.basis));
  if(result.rtp!==null)nodes.push(line('p',(result.rtp*100).toFixed(3)+'%'+
    (result.lower95!==undefined && result.upper95!==undefined?' · 95% interval '+(100*result.lower95).toFixed(3)+'–'+(100*result.upper95).toFixed(3)+'%':'')));
  if(result.notes)nodes.push(line('p',result.notes));
  nodes.push(line('p','Rules version '+p.version));return nodes;
}
function pieceLine(piece:Piece,tournament=false) {
  const span=document.createElement('span');span.textContent=piece.label+' '+(piece.kind==='chips' && Number.isFinite(Number(piece.value)) ?
    tournament?piece.value+' chips':money(Number(piece.value)):piece.value);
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
  preview(stacks?:ReadonlyMap<string,number[]>,take?:(name:string,value:number)=>void):void;
  seat(station?:Station,index?:number):void;
  show(station:Station,p:ResolvedProfile,round:PublicRound|undefined,fresh:boolean,board:Piece[],lever:boolean):string|undefined;
}
export function bindStationPlay(session:RunSession, overrides:string[], view:TableView, chipSound?:()=>void) {
  let focusedCard:string|undefined;
  let layout:ReturnType<typeof buildChipLayout>|undefined;
  const pads=el('chip-board'),tray=el('chip-tray'),total=el('chip-total');
  const panel=el('station-game'),heading=el('station-title'),readout=el('station-result'),receipt=el('station-receipt');
  const actions=el('station-actions'),controls=el('station-betting'),stake=el<HTMLInputElement>('station-stake');
  const bet=el<HTMLSelectElement>('station-bet'),side=el('station-sides'),extras=el('station-extra'),notice=el('station-notice');
  const rulebook=el<HTMLDialogElement>('station-rules');
  let station:Station|undefined,profile:ResolvedProfile|undefined,ticket:ReturnType<typeof bindTicketControls>|undefined;
  const countdown=document.createElement('span');
  let serviceOpen=true;
  let leverRequest=false,dueTick=0,readyTick=0,busy=false,settling=false, requested:string|undefined,lastDraw='',lastBoard='',lastTick=-1;
  const data=()=>session.current.data;
  const guard=vipEnabled(overrides);
  const barred=()=>guard && !!station && !vipVisitAllowed(data(),station.id,profile?.id);
  let blocked=false;
  const open=(p:ResolvedProfile)=>isGameOpen(p,overrides);
  const selected=(s:Station)=>profileForStation(s,data().ticks,data().wagers,requested);
  function rules(){if(!profile||!station)return;rulebook.replaceChildren(...rulesContent(stadiumRules(profile,data().ticks,data().wagers,station.id),profile,!!session.heat),button('Close',()=>rulebook.close()));rulebook.showModal();}
  el('station-rules-button').onclick=rules;
  function syncActions(){
    const remaining=Math.max(0,Math.ceil((dueTick-data().ticks)/30));
    countdown.textContent=remaining?' · Draw in '+remaining+'s':'';
    const locked=busy||data().ticks<readyTick||remaining>0;
    actions.inert=locked;
    actions.querySelectorAll<HTMLButtonElement>('button:not([data-low-hand])').forEach(b=>b.disabled=locked||!!layout?.problem());
    pads.inert=tray.inert=busy;
    readout.inert=locked;
    if(!locked&&focusedCard){
      if(document.activeElement===document.body&&!panel.hidden)readout.querySelector<HTMLButtonElement>('[data-card-index="'+focusedCard+'"]')?.focus();
      focusedCard=undefined;
    }
  }
  function display(round?:PublicRound,fresh=false,lever=false) {
    if(!station||!profile)return;
    blocked=barred();
    const pending=round && round.grossCents===undefined;
    const source=sourceFor(profile);
    const board=source?liveTableBoard(data().wagers['floor-meters']?.memory??{},source,data().ticks):[];
    const pieces=round?.pieces??board;
    panel.classList.toggle('empty-layout',chipGame(station,profile)&&!round&&!pieces.length);
    const hasCards=pieces.some(piece=>piece.kind==='card');
    readout.classList.toggle('has-hands',hasCards);
    if(!hasCards)readout.replaceChildren(...pieces.map(piece=>pieceLine(piece,!!profile?.entryCents)));
    if(!round&&!pieces.length&&!panel.classList.contains('empty-layout'))readout.textContent='Place your wager.';
    receipt.textContent=round?'Stake '+money(round.stakeCents)+(pending?' · In play':' · Gross '+money(round.grossCents!)+' · Net '+money(round.grossCents!-round.stakeCents)):'';
    dueTick=pending?Number(data().wagers[station.id]?.round?.privateState.dueTick??0):0;
    if(dueTick)receipt.append(countdown);
    receipt.dataset.result=pending?'pending':!round?'':round.grossCents!>round.stakeCents?'win':round.grossCents===round.stakeCents?'push':'loss';
    const label=profile.entryCents?'Start next session':profile.gameId==='poker-room'?'Buy in':profile.decisions.includes('Roll')?'Roll':profile.decisions.includes('Spin')?'Spin':ticket?'Buy ticket':'Deal';
    const revision=data().wagers[station.id];
    const physical=chipGame(station,profile);
    const editable=physical&&!blocked&&(!pending||isCraps(profile));
    controls.hidden=blocked||physical||Boolean(pending);
    pads.hidden=tray.hidden=total.hidden=!editable;
    if(!editable||fresh||!layout)view.preview();
    if(!editable)layout=undefined;
    else if(!layout||fresh||lastDraw!==(round?round.id+'/'+round.step:'')){
      layout=buildChipLayout(profile,revision,()=>data().balanceCents,(error,play)=>{
        if(play){
          chipSound?.();
          view.preview(layout?.stacks,(name,n)=>{if(!busy)layout?.take(name,n);});
        }
        notice.textContent=error||(layout?.cost()?layout.problem():'');
        syncActions();
      });
    }
    const choose=(name:string)=>void command(pending?name:undefined,revision?.sequence??0,revision?.round?.step??0);
    serviceOpen=!session.heat||session.current.compsAvailable;
    const options=pending&&!serviceOpen?round.actions.filter(id=>id!==tableComp):round?.actions;
    const offered=blocked?[]:pending?(editable?['Roll']:options!):[label];
    const hands=hasCards?miniHands(readout,pieces,offered,choose,el<HTMLInputElement>('four-color-deck').checked):undefined;
    const available=hands?.remaining??offered;
    if(hasCards){
      const chips=pieces.filter(p=>p.kind==='chips'||(p.kind==='message' && ['Insurance','Dealer flash'].includes(p.label)));
      if(chips.length)readout.append(...chips.map(v=>pieceLine(v,!!profile?.entryCents)));
    }
    const compact=available.length>6;
    actions.replaceChildren(...(compact?available.slice(0,2):available).map(name=>button(name,()=>choose(name))));
    if(hands?.confirm){
      hands.confirm.dataset.lowHand='';
      actions.append(hands.confirm);
    }
    if(compact){
      const other=document.createElement('select');other.setAttribute('aria-label','Additional decisions');
      for(const name of available.slice(2))other.add(new Option(name,name));
      actions.append(other,button('Confirm',()=>choose(other.value)));
    }
    syncActions();
    const caption=view.show(station,profile,round&&visibleRound(round),fresh,board,lever);
    lastBoard=JSON.stringify(board);
    if(blocked){
      notice.textContent=vipNotice;
      if(session.heat?.seat)void session.heat.sit();
    }
    else if(caption)notice.textContent=caption;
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
  function flatStake(){
    const terms=data().pit?.flat;
    const agreed=!!session.heat && !!profile && terms?.profile===profile.id && data().heat>=heatRules.thresholds.backedOff;
    if(agreed && !stake.readOnly){
      stake.value=String(terms.cents/100);
      side.querySelectorAll('input').forEach(i=>i.value='0');
    }
    stake.readOnly=agreed;
    side.inert=agreed;
    if(agreed)el<HTMLDetailsElement>('station-side-options').open=false;
  }
  function setProgram(p:ResolvedProfile){
    layout=undefined;ticket?.destroy();ticket=undefined;el<HTMLDetailsElement>('station-side-options').open=false;profile=p;panel.hidden=false;heading.textContent=p.title;
    stake.min=String(p.minCents/100);stake.max=String(p.maxCents/100);stake.step=String(p.stepCents/100);stake.value=stake.min;
    const main=p.bets.filter(b=>!p.sideBets || !Object.hasOwn(p.sideBets,b));
    bet.replaceChildren(...main.map(b=>new Option(b,b)));bet.parentElement!.hidden=main.length<=1;
    buildSides();bet.onchange=buildSides;notice.textContent='';
    if(['keno','sportsbook-and-racebook'].includes(p.gameId)){
      ticket=bindTicketControls(extras,p.id,data().seed,()=>data().ticks);bet.parentElement!.hidden=true;
    }
    if(station && session.heat && !barred()){
      const table=station.kind==='table'||station.kind==='rail';
      void session.heat.sit({station:station.id,profile:p,table,played:false});
    }
    stake.readOnly=false;
    flatStake();
    const prior=data().wagers[station!.id]?.round;
    display(prior?.profileId===p.id?prior:undefined);
  }
  async function command(action:string|undefined,sequence:number,step:number) {
    if(!station||!profile||busy || data().ticks<readyTick || data().ticks<dueTick)return;
    if(barred()){notice.textContent=vipNotice;return;}
    const currentStation=station,p=profile,adapter=adapterFor(p),lever=leverRequest;
    if(!adapter)return;
    if(!action){
      const live=selected(currentStation);
      if(live && live.id!==p.id){setProgram(live);notice.textContent='The posted program has changed.';return;}
    }
    if(layout?.problem())return;
    if(!layout&&!action && !stake.reportValidity())return;
    if(!layout&&!action && Array.from(side.querySelectorAll('input')).some(input=>!input.reportValidity()))return;
    const sideBets=Object.fromEntries(Array.from(side.querySelectorAll('input')).filter(i=>i.valueAsNumber>0).map(i=>[i.dataset.side!,Math.round(i.valueAsNumber*100)]));
    focusedCard=(document.activeElement as HTMLElement|null)?.dataset.cardIndex;
    const draft=layout?.wager(),nerve=data().ledger?.nerve;
    busy=true;notice.textContent='';syncActions();
    try{
      const round=await session.wager({station:station.id,profileId:p.id,bet:ticket?.bet??bet.value,selection:ticket?.selection,
        sideBets:action?undefined:sideBets,stakeCents:Math.round(stake.valueAsNumber*100),...draft,sequence,step,action},p,adapter,(_station,_ticks,pinned)=>{
        const source=pinned&&resolveProfile(pinned),dealer=source&&rawAdapterFor(source);
        return source&&dealer?{profile:source,adapter:dealer}:undefined;
      });
      busy=false;el<HTMLDetailsElement>('station-side-options').open=false;
      const count=round.pieces.filter(v=>v.kind==='reel').length,width=machines.titles[p.id as keyof typeof machines.titles]?.strips.length??0;
      const delay=el<HTMLInputElement>('reduce-motion').checked?4:width&&count?54*(count/width-1)+26+width*3:
        round.pieces.some(v=>v.kind==='pocket'||v.kind==='wheel')?96:round.pieces.some(v=>v.kind==='die')?54:14;
      readyTick=data().ticks+delay;
      if(currentStation===station && p===profile){
        display(round,true,lever);
        const after=data().ledger?.nerve;
        if(!blocked&&after!==undefined&&nerve!==undefined&&after>nerve){
          notice.textContent=[notice.textContent,collectionLines.counters.drink,'+'+(after-nerve)+' Nerve.'].filter(Boolean).join(' ');
        }
      }
    }catch(e){if(currentStation===station)notice.textContent=e instanceof Error?e.message:'The wager could not be saved.';}
    finally{busy=false;syncActions();}
  }
  function seat(s?:Station,index?:number,request?:string){
    focusedCard=undefined;ticket?.destroy();ticket=undefined;el<HTMLDetailsElement>('station-side-options').open=false;requested=request;dueTick=0;readyTick=0;station=s;profile=undefined;panel.hidden=true;
    view.seat(s,index);if(!s){void session.heat?.sit();return false;}
    const p=selected(s);
    if(!p||!open(p)){void session.heat?.sit();return false;}
    setProgram(p);
    if(request && p.id!==request)notice.textContent='Requested '+(resolveProfile(request)?.title??request)+' after the current draw.';
    return true;
  }
  function step(ticks:number) {
    if(station && profile && !busy && blocked!==barred()){
      if(blocked)setProgram(profile);
      else display(data().wagers[station.id]?.round);
    }
    if(profile && !busy && session.heat && (stake.readOnly||data().pit?.flat))flatStake();
    if(readyTick && ticks>=readyTick){readyTick=0;syncActions();}
    if(ticks%30 || ticks===lastTick)return;
    lastTick=ticks;ticket?.update();if(dueTick)syncActions();
    const due=nextDueTicket(data().wagers,ticks);
    if(due&&!busy&&!settling){
      settling=true;
      void session.wager(due.command,due.profile,ticketAdapter).then(r=>{
        if(station?.id===due.command.station)display(r,true);
      }).catch(e=>{if(station?.id===due.command.station)notice.textContent=String(e.message??e);}).finally(()=>{settling=false;});
    }
    if(!due && !busy && !settling){
      for(const [id,s] of Object.entries(data().wagers)){
        if(id.startsWith('npc-'))continue;
        const pending=s.round;
        if(!pending || pending.grossCents!==undefined || !pending.actions.includes('Reveal') || Number(pending.privateState.dueTick)>ticks)continue;
        const p=resolveProfile(pending.profileId);
        if(!p)continue;
        settling=true;
        void session.wager({station:id,profileId:p.id,sequence:s.sequence,step:pending.step,bet:pending.bet,
          stakeCents:pending.stakeCents,action:'Reveal'},p,adapterFor(p)!).then(r=>{if(station?.id===id)display(r,true);}).catch(e=>{if(station?.id===id)notice.textContent=String(e.message??e);}).finally(()=>{settling=false;});
        break;
      }
    }
    if(!station||!profile||busy||blocked)return;
    const r=data().wagers[station.id]?.round;
    if(!r || r.grossCents!==undefined){
      const live=selected(station);
      if(live && live.id!==profile.id && data().ticks>=readyTick){setProgram(live);return;}
    }
    const serviceChanged=session.heat && r?.actions.includes(tableComp) && serviceOpen!==session.current.compsAvailable;
    if(r && r.profileId===profile.id && (serviceChanged || lastDraw!==r.id+'/'+r.step))display(r);
    else if(!r && sourceFor(profile)){
      const board=liveTableBoard(data().wagers['floor-meters']?.memory??{},sourceFor(profile)!,ticks);
      if(JSON.stringify(board)!==lastBoard)display();
    }
  }
  el('four-color-deck').onchange=()=>{
    document.body.dataset.fourColor=String(el<HTMLInputElement>('four-color-deck').checked);
    if(profile && station)display(data().wagers[station.id]?.round);
  };
  function shortcut(e:KeyboardEvent){
    if(!profile||!station||busy||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return false;
    if(layout?.shortcut(e.key))return true;
    const label=({h:'Hit',s:'Stand',d:'Double'} as Record<string,string>)[e.key.toLowerCase()];
    const control=Array.from(actions.querySelectorAll('button')).find(b=>b.textContent===label && !b.disabled);
    if(control){control.click();return true;}return false;
  }
  return {shortcut,flatStake,
    get ready(){return !busy && !settling && !rulebook.open && data().ticks>=readyTick;},
    enabled:Object.keys(catalog.profiles).some(id=>open(resolveProfile(id)!)),open,seat,step,posted(s:Station){const p=profileForStation(s,data().ticks,data().wagers);return p&&open(p)?p:undefined;},spin(){
      const spin=Array.from(actions.querySelectorAll('button')).find(b=>b.textContent==='Spin'&&!b.disabled);
      if(!spin||panel.hidden)return;
      leverRequest=true;try{spin.click();}finally{leverRequest=false;}
    },
    title(s:Station){const p=selected(s);return p&&open(p)?p.title:s.label;},get visible(){return !panel.hidden;}};
}
function directoryPriority(occupied:boolean,resume:boolean,receipt:boolean,now:boolean) {
  if(occupied)return 0;
  if(resume)return 4;
  if(now && receipt)return 3;
  return now?2:1;
}
export function programEntries(stations:Station[],wagers:RunSession['current']['data']['wagers'],ticks:number,open:(p:ResolvedProfile)=>boolean,from?:[number,number]){
  const entries=new Map<string,{profile:ResolvedProfile;station:Station;now:boolean;occupied:boolean;queued:boolean;resume:boolean;receipt:boolean;priority:number;wait:number;distance:number}>();
  for(const station of stations){
    const distance=from?Math.min(...station.seats.map(seat=>Math.hypot(seat.exit[0]-from[0],seat.exit[1]-from[1]))):0;
    const choices=stationPrograms(station),live=profileForStation(station,ticks,wagers);
    const round=wagers[station.id]?.round;
    for(const [index,id] of choices.entries()){
      const p=resolveProfile(id);if(!p||!open(p))continue;
      const occupied=!!round&&round.grossCents===undefined&&round.profileId!==id;
      const resume=round?.profileId===id && round.grossCents===undefined;
      const receipt=round?.profileId===id && round.grossCents!==undefined && (p.gameId==='keno'||p.gameId==='sportsbook-and-racebook');
      const shared=wagers['floor-meters']?.memory['live-table/'+station.id];
      const lockedUntil=shared && typeof shared==='object'&&!Array.isArray(shared) && typeof shared.dueTick==='number' && shared.profileId!==id?shared.dueTick:0;
      const queued=!occupied && lockedUntil>ticks;
      const now=live?.id===id;
      const until=((index-Math.floor(ticks/catalog.rotationTicks)%choices.length+choices.length)%choices.length)*catalog.rotationTicks-ticks%catalog.rotationTicks;
      const priority=directoryPriority(occupied,resume,receipt,now);
      const next={profile:p,station,now,occupied,queued,resume,receipt,priority,distance,wait:Math.ceil(Math.max(0,queued?lockedUntil-ticks:until)/30)};
      const existing=entries.get(id);
      if(!existing || priority>existing.priority || (priority===existing.priority && distance<existing.distance))entries.set(id,next);
    }
  }
  return Array.from(entries.values()).sort((a,b)=>a.profile.title.localeCompare(b.profile.title));
}
