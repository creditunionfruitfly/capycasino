import type {RunSession} from '../main.ts';
import {vipNotice} from '../debt/vip.ts';
import {stationZone,type Station,type resortSeating} from './resort-seating.ts';
import type {Walker} from './navigation.ts';
import {floorPlan} from './directory-map.ts';
import {pathLength} from './seat-path.ts';
import {programEntries} from './station-play.ts';
import type {ResolvedProfile} from '../games/floor-catalog.ts';
import {nextPokerEvent,pokerEventKey,pokerStartLabel} from '../games/poker-schedule.ts';

type Entry=ReturnType<typeof programEntries>[number];
type Seating=Pick<ReturnType<typeof resortSeating>,'go'|'routeTo'|'canVisit'>;
function wing(station: Station) {
  return station.id.startsWith('bank-') ? (station.target[0]<0?'West wing':'East wing') : 'Atrium';
}
function room({station,profile}: Entry) {
  return stationZone(station) ?? (profile.gameId==='poker-room'?'Poker Room':
    /^(salon-|vip-)/.test(profile.id)?'Hot Spring VIP Lounge':
    station.kind==='booth'?(station.label==='Keno'?'Keno Lounge':station.label):station.id==='big-six'?'Grand Lobby':'Main Pit');
}
// Match Hold’em, H.O.R.S.E. and Privé on keyboards without the printed marks.
const key=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu,'');
export function directoryMatches(list:Entry[],query:string) {
  const terms=query.split(/\s+/).map(key);
  return list.filter(entry=>{
    const {profile:p,station:s}=entry;
    const words=[p.title,p.id,p.gameId,room(entry),wing(s),s.kind,s.kind==='cabinet'?'':s.label,p.entryCents?'tournament':'',
      s.kind==='cabinet' && p.gameId!=='video-poker'?'slots':''].map(key);
    return terms.every(term=>words.some(w=>w.includes(term)));
  });
}

export function bindGameDirectory(stations:Station[],session:RunSession,open:(p:ResolvedProfile)=>boolean,
  seating:Seating,changed:()=>void,walker:Walker,cashiers:Station[]=[]) {
  const dialog=document.querySelector<HTMLDialogElement>('#floor-directory')!,select=dialog.querySelector('select')!;
  const show=document.querySelector<HTMLButtonElement>('#floor-directory-button')!,post=dialog.querySelector('p')!;
  const visit=document.querySelector<HTMLButtonElement>('#directory-go')!;
  const search=dialog.querySelector('input')!,count=document.getElementById('directory-count')!;
  const clear=document.getElementById('directory-clear')!;
  const cashier=document.getElementById('directory-cashier')!;
  cashier.hidden=!cashiers.length;
  const entries=()=>programEntries(stations,session.current.data.wagers,session.current.data.ticks,open,[walker.x,walker.z]);
  const locked=(e:Entry)=>!seating.canVisit(e.station.id,e.profile.id);
  let map:ReturnType<typeof floorPlan>|undefined;
  show.hidden=entries().length===0;
  show.onclick=()=>{
    const draw=map??=floorPlan(dialog.querySelector('svg')!,walker,stations);
    const list=entries(),selected=()=>list.find(e=>e.profile.id===select.value);
    cashier.onclick=()=>{
      const nearest=cashiers.flatMap(station=>{
        const route=seating.routeTo(station);
        return route?[{station,distance:pathLength(route)}]:[];
      }).sort((a,b)=>a.distance-b.distance)[0];
      if(nearest && seating.go(nearest.station))dialog.close();
      else post.textContent='There’s no clear path to the cashier from here.';
    };
    function update(){
      const e=selected(),route=e && seating.routeTo(e.station,e.profile.id);
      draw(e?.station,route);
      visit.disabled=!route || !!e?.occupied;
      if (!e) {
        visit.textContent='Go to station';
        post.textContent='No matching games. Try another name or clear the search.';
        return;
      }
      if(locked(e)){
        visit.textContent='VIP locked';
        post.textContent=vipNotice;
        return;
      }
      const {ticks,wagers}=session.current.data;
      const prior=Math.max(Number(wagers['floor-meters']?.memory[pokerEventKey(e.profile.id)]??0),
        Number(wagers[e.station.id]?.memory['event-'+e.profile.id]??0));
      const event=e.profile.entryCents?nextPokerEvent(e.profile.id,ticks,prior):undefined;
      const location=document.createElement('strong');
      const area=room(e);
      location.textContent=area===e.profile.title?wing(e.station):area;
      const stake=e.profile.entryCents?'Entry':'Min';
      const amount=(e.profile.entryCents??e.profile.minCents)/100;
      post.replaceChildren(location,' · '+stake+' CB$ '+amount.toLocaleString('en-US'),document.createElement('br'),
        !route?'This seat has no clear approach from here.':e.resume?'Your wager is in play':e.receipt?'Your ticket has settled':e.occupied?'Current round in progress':event?
        'Event '+event.number+' · '+pokerStartLabel(event.tick)+' · Start now':e.now?'Available now':
        e.queued?'Current shared draw closes in '+e.wait+'s':('Next session in '+Math.floor(e.wait/60)+'m '+e.wait%60+'s'));
      visit.textContent=e.resume?'Return to wager':e.receipt?'View ticket receipt':e.queued?'Wait at station':e.profile.entryCents?'Go to tournament':'Go to station';
    }
    function filter(){
      const matches=directoryMatches(list,search.value);
      count.textContent=matches.length+(matches.length===1?' game':' games');
      clear.hidden=!search.value;
      select.disabled=!matches.length;
      select.replaceChildren();
      const groupFor=(e: Entry)=>locked(e)?'VIP · locked':e.resume?'Your wagers':e.receipt?'Settled tickets':'Games';
      for (const label of ['Your wagers','Settled tickets','Games','VIP · locked']) {
        const games=matches.filter(e=>groupFor(e)===label);
        if (!games.length) continue;
        const group=document.createElement('optgroup');
        group.label=label;
        group.append(...games.map(e=>new Option(e.profile.title,e.profile.id)));
        select.append(group);
      }
      if (!search.value && !matches.some(e=>e.resume||e.receipt)) {
        const closest=matches.filter(e=>e.now&&!e.occupied&&!locked(e)).sort((a,b)=>a.distance-b.distance)[0];
        if (closest) select.value=closest.profile.id;
      }
      update();
    }
    select.onchange=update;
    search.value='';search.oninput=filter;
    search.onkeydown=e=>{
      if (e.isComposing || e.repeat || select.disabled || !['ArrowDown','Enter'].includes(e.key)) return;
      e.preventDefault();
      if (e.key==='Enter' && select.length===1 && !visit.disabled) visit.focus();
      else select.focus();
    };
    clear.onclick=()=>{search.value='';filter();search.focus();};
    const touch=matchMedia('(pointer:coarse)').matches;
    search.autofocus=!touch;select.autofocus=touch;
    filter();
    visit.onclick=()=>{
      const e=selected();
      if (!e || visit.disabled) return;
      if(locked(e)){update();return;}
      if(!seating.go(e.station,e.profile.id)){post.textContent='This seat has no clear approach from here.';return;}
      dialog.close();
    };
    dialog.showModal();changed();
  };
  document.getElementById('directory-close')!.onclick=()=>dialog.close();
  dialog.onclose=()=>{changed();document.querySelector<HTMLCanvasElement>('#view')!.focus();};
  return dialog;
}
