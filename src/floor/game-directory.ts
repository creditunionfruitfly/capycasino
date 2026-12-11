import type {RunSession} from '../main.ts';
import type {Station} from './resort-seating.ts';
import {programEntries} from './station-play.ts';
import type {ResolvedProfile} from '../games/floor-catalog.ts';

export function bindGameDirectory(stations:Station[],session:RunSession,open:(p:ResolvedProfile)=>boolean,
  go:(id:string,program:string)=>boolean,changed:()=>void,position:()=>[number,number]) {
  const dialog=document.querySelector<HTMLDialogElement>('#floor-directory')!,select=dialog.querySelector('select')!;
  const show=document.querySelector<HTMLButtonElement>('#floor-directory-button')!,post=dialog.querySelector('p')!;
  const visit=document.querySelector<HTMLButtonElement>('#directory-go')!;
  const entries=()=>programEntries(stations,session.current.data.wagers,session.current.data.ticks,open,position());
  show.hidden=entries().length===0;
  show.onclick=()=>{
    const list=entries();select.replaceChildren(...list.map(e=>new Option(e.profile.title,e.profile.id)));
    function update(){
      const e=list.find(e=>e.profile.id===select.value)!;
      const location=e.station.zone??(e.station.kind==='cabinet'?e.station.label+' bank':e.station.label);
      post.textContent=location+' · '+(e.occupied?'Current round in progress':e.now?'Available now':
        e.queued?'Current shared draw closes in '+e.wait+'s':e.profile.entryCents?'Next advertised tournament':('Next session in '+Math.floor(e.wait/60)+'m '+e.wait%60+'s'));
      visit.disabled=e.occupied;visit.textContent=e.queued?'Wait at station':e.profile.entryCents?'Go to tournament':'Go to station';
    }
    update();select.onchange=update;
    visit.onclick=()=>{
      const e=list.find(e=>e.profile.id===select.value)!;
      if(!go(e.station.id,e.profile.id)){post.textContent='This seat has no clear approach from here.';return;}
      dialog.close();
    };
    dialog.showModal();changed();
  };
  document.getElementById('directory-close')!.onclick=()=>dialog.close();
  dialog.onclose=()=>{changed();document.querySelector<HTMLCanvasElement>('#view')!.focus();};
  return dialog;
}
