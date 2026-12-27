import catalog from '../../data/jobs.json' with { type: 'json' };
import { ticksPerMinute } from '../core/player-run.ts';
import { assetUrl } from '../core/assets.ts';
import features from '../../data/flags.json' with {type:'json'};
import type { RunSession } from '../main.ts';
import type { ResortAudio } from './resort-audio-controls.ts';
import type { createWorkshop } from '../labor/modal.ts';

type Job=typeof catalog.jobs[number];
const enabled=(id:string)=>features.flags.some(f=>f.id===id&&f.enabled);

export function bindLaborBoard(session:RunSession,audio:ResortAudio|undefined,reduce:HTMLInputElement,playing:(value:boolean)=>void) {
  const flags=new URLSearchParams(location.search).get('flags')?.split(',')??[];
  const playable=(job:Job)=>flags.includes('labor')||flags.includes(job.id)||
    (enabled('labor')&&enabled(job.id)&&job.status==='playable');
  const play=document.querySelector<HTMLButtonElement>('#labor-play')!;
  let workshop:ReturnType<typeof createWorkshop>|undefined;
  let chosen:Job|undefined;
  let vertical=false,contextLost=false;
  const dialog = document.querySelector<HTMLDialogElement>('#labor-board')!;
  const grid = dialog.querySelector<HTMLElement>('#labor-gigs')!;
  const name = dialog.querySelector<HTMLElement>('#labor-name')!;
  const status = dialog.querySelector<HTMLElement>('#labor-status')!;
  const prompt = dialog.querySelector<HTMLElement>('#labor-prompt')!;
  const limit = dialog.querySelector<HTMLElement>('#labor-limit')!;
  const instruction = catalog.jobs.some(playable)?'Choose a gig to see how to play. A full shift takes two minutes.':prompt.textContent;
  function refresh(){
    const {maxConsecutiveGigs,cooldownMinutes}=catalog.workLimit;
    const cooldown=session.current.laborCooldownTicks;
    limit.textContent='After '+maxConsecutiveGigs+' shifts, take a '+cooldownMinutes+'-minute break in play time.';
    if(cooldown)limit.textContent+=' '+Math.ceil(cooldown/ticksPerMinute)+' min remaining.';
    play.hidden=!chosen||!playable(chosen)||cooldown>0;
    if(!chosen)return;
    name.textContent=chosen.displayName;
    prompt.textContent=chosen.prompt;
    const count=session.current.laborStreak;
    status.hidden=!play.hidden&&!count;
    status.textContent=!playable(chosen)?'Coming soon':cooldown?'On break':count+'/'+maxConsecutiveGigs+' shifts';
  }
  play.onclick=async()=>{
    if(!chosen||!playable(chosen)||play.disabled||session.current.laborCooldownTicks)return;
    const job=chosen;
    play.disabled=true;
    try{
      if(!workshop){
        const module=await import('../labor/modal.ts');
        workshop=module.createWorkshop(session,audio,reduce,playing,()=>{
          if(!document.getElementById('rotate')!.hidden){dialog.close();document.getElementById('rotate-return')!.focus();return;}
          refresh();selected?.focus();
        });
      }
      workshop.environment(vertical,contextLost);
      if(dialog.open&&chosen===job)workshop.open(job);
    }catch{
      prompt.textContent='Could not open this gig. Check the connection and try again.';
    }finally{play.disabled=false;}
  };
  let selected: HTMLButtonElement | undefined;
  dialog.querySelector<HTMLButtonElement>('#close-labor')!.onclick = () => dialog.close();

  function createCards() {
    for (const job of catalog.jobs) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      const art = document.createElement('img');
      art.alt = '';
      art.width = 256;
      art.height = 192;
      art.src = assetUrl(job.thumbnail.replace(/^assets\//, ''));
      const label = document.createElement('span');
      label.textContent = job.displayName;
      button.append(art, label);
      button.onclick = () => {
        if(chosen===job&&!play.hidden){play.click();return;}
        chosen=job;
        selected?.setAttribute('aria-pressed', 'false');
        selected = button;
        button.setAttribute('aria-pressed', 'true');
        refresh();
      };
      grid.append(button);
    }
  }

  return { dialog,
    get workshop(){return workshop?.dialog.open?workshop:undefined;},
    environment(portrait:boolean,lost:boolean){
      vertical=portrait;contextLost=lost;
      workshop?.environment(portrait,lost);
    },
    open() {
    chosen=undefined;refresh();
    if (!grid.childElementCount) createCards();
    selected?.setAttribute('aria-pressed', 'false');
    selected = undefined;
    name.textContent = '';
    status.hidden = true;
    prompt.textContent = instruction;
    dialog.showModal();
    grid.querySelector('button')!.focus();
  } };
}
