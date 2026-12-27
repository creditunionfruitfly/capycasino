import catalog from '../../data/jobs.json' with { type:'json' };
import { assetUrl } from '../core/assets.ts';
import type { RunSession } from '../main.ts';
import type { ResortAudio } from '../floor/resort-audio-controls.ts';
import { laborCaption } from '../audio/labor-foley.ts';
import { shift,duration,rounds,maxMarks,type Shift,type JobId } from './shift.ts';
import { roundTicks,type Cue } from './round.ts';
import { workshop } from './canvas.ts';
import { announce,guide,prompt } from './guide.ts';
import { bindWorkshopInput } from './input.ts';
import './work.css';

type Job=typeof catalog.jobs[number];
type View='intro'|'options'|'loading'|'playing'|'paused'|'saving'|'failed'|'paid'|'error';
type Live={
  game:Shift;
  art:Awaited<ReturnType<typeof workshop>>;
  controls:ReturnType<typeof bindWorkshopInput>;
  pay:NonNullable<ReturnType<RunSession['beginLabor']>>;
};
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById('work-'+id) as T;
const write=(node:Element,s:string)=>{if(node.textContent!==s)node.textContent=s;};
const amount=(n:number)=>'CB$ '+n.toLocaleString('en-US');

export function createWorkshop(session:RunSession,audio:ResortAudio|undefined,reduce:HTMLInputElement,
  playing:(state:boolean)=>void,back:()=>void) {
  const dialog=document.querySelector<HTMLDialogElement>('#work')!;
  const canvas=el<HTMLCanvasElement>('sheet'),bar=el('pad');
  const primary=el<HTMLButtonElement>('primary'),secondary=el<HTMLButtonElement>('secondary');
  const assist=el<HTMLInputElement>('assist'),toggle=el<HTMLInputElement>('toggle');
  const left=el<HTMLInputElement>('left'),size=el<HTMLSelectElement>('size');
  const title=el('title'),rail=el('rail'),stamp=el('stamp'),copy=el('copy'),note=el('note');
  const time=el('time'),number=el('round'),marks=el('marks'),goals=el('goals').children;
  const progress=el('progress').firstElementChild as HTMLElement;
  const request=el('request'),spoken=el('readout'),caption=el('caption');
  let job:Job,id:JobId,live:Live|undefined,view:View='intro',portrait=false,lost=false;
  const blocked=()=>portrait||lost;
  const pauseNote=()=>portrait?'Turn to landscape to resume.':lost?'Waiting for the casino display to recover.':'Abandoning pays nothing and uses no shift.';
  let loading:AbortController|undefined;
  let captionEnd=0,drawn=-1;
  const active=()=>view==='playing'&&dialog.open;
  function screen(next:View){
    view=next;dialog.dataset.view=view;
    el('card').hidden=active();el('bench').hidden=!active();
    el('settings').hidden=view!=='intro';
    el('options').hidden=view!=='intro';el('access').hidden=view!=='options';
    stamp.hidden=view!=='paid';
    primary.hidden=false;secondary.hidden=false;
    primary.disabled=blocked()||view==='loading'||view==='saving';
    secondary.disabled=view==='saving';
    dialog.scrollTop=0;
    playing(active());
    const focus=active()?canvas:view==='options'?left:primary;
    focus.focus({preventScroll:true});
    if(focus.getBoundingClientRect().bottom>dialog.getBoundingClientRect().bottom)
      focus.scrollIntoView({block:'nearest'});
  }
  function instructions(){
    const how=id==='seedling-squad'&&toggle.checked?
      'Press the can or Space to pour. Press again inside the bracket. Water both pots.':guide[id].how;
    copy.textContent=how;
    canvas.setAttribute('aria-label',job.displayName+' · '+how);
  }
  toggle.onchange=instructions;
  function intro(){
    rail.textContent=rounds+' rounds · '+catalog.shiftSeconds+' seconds';
    title.textContent=job.displayName;instructions();
    el('help').textContent=guide[id].assist;
    toggle.parentElement!.hidden=id!=='seedling-squad';
    const {saveStatus,saveWritable}=document.body.dataset;
    const uncertain=saveWritable==='false'||saveWritable===undefined&&(saveStatus==='future'||saveStatus==='unavailable');
    note.textContent=uncertain?'Saving is unavailable. You can play, but your wage needs a successful save.':
      'Earn '+amount(catalog.wages.D)+'–'+catalog.wages.S.toLocaleString('en-US')+' for a full shift.';
    primary.textContent='Start shift';secondary.textContent='Back to board';
    screen('intro');
  }
  function sound(cue:Cue){
    caption.textContent=laborCaption(cue);
    captionEnd=(live?.game.elapsed??0)+42;
    audio?.playLabor(cue);
  }
  function paint(force=false){
    if(!active()||!live)return;
    const {art,game,controls}=live,r=game.order;
    if(!force&&drawn===game.elapsed)return;
    drawn=game.elapsed;
    controls.sync();art.draw(r);
    const left=Math.ceil((duration-game.elapsed)/30);
    write(time,Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));
    write(number,game.number+' / '+rounds);
    write(marks,game.marks+' / '+maxMarks);
    if(number.ariaLabel!=='Round '+game.number+' of '+rounds)number.ariaLabel='Round '+game.number+' of '+rounds;
    if(marks.ariaLabel!==game.marks+' of '+maxMarks+' marks')marks.ariaLabel=game.marks+' of '+maxMarks+' marks';
    for(const i of [0,1] as const){
      const goal=goals[i] as HTMLElement,success=r.marks[i];
      if(goal.dataset.mark!==String(success))goal.dataset.mark=String(success);
      write(goal,(success===undefined?'○ ':success?'✓ ':'× ')+guide[id].goals[i]);
    }
    const waiting='turnEnd' in r&&r.age<0&&!r.done;
    const hint=waiting?'Next in '+Math.ceil(-r.age/30)+'s':prompt(r);
    const countdown=(game.number===rounds?'Pay':'Next')+' in '+Math.ceil((roundTicks-r.tick)/30)+'s';
    write(request,r.done?hint+' · '+countdown:hint);
    if(game.elapsed>=captionEnd)write(caption,'');
    write(spoken,'Round '+game.number+'. '+(waiting?'Next item soon':announce(r))+' '+caption.textContent);
    progress.style.transform='scaleX('+(1-r.tick/roundTicks)+')';
  }
  function dispose(){
    live?.controls.dispose();
    live?.art.dispose();
    live=undefined;
    audio?.setLabor();
    caption.textContent='';captionEnd=0;drawn=-1;
  }
  function exit(){
    if(view==='saving')return;
    loading?.abort();loading=undefined;
    live?.pay.abandon();dispose();dialog.close();back();
  }
  function resume(){
    if(blocked()||document.hidden||!live)return;
    screen('playing');paint(true);
  }
  function pause(){
    if(!active())return;
    live?.controls.cancel();
    rail.textContent='Paused · '+number.textContent;
    instructions();
    note.textContent=pauseNote();
    primary.textContent='Resume';secondary.textContent='Abandon shift';
    screen('paused');
  }
  async function start(){
    if(blocked()||document.hidden)return;
    screen('loading');note.textContent='Preparing your station…';
    let art:Live['art'];
    const task=loading=new AbortController();
    const timeout=window.setTimeout(()=>task.abort(),15000);
    try { art=await workshop(id,canvas,reduce.checked,task.signal); }
    catch{
      if(loading!==task)return;
      intro();note.textContent='The sprite sheet could not load. Check your connection and try again.';return;
    } finally {
      clearTimeout(timeout);
      if(loading===task)loading=undefined;
    }
    const pay=session.beginLabor(id);
    if(!pay){
      art.dispose();screen('error');primary.hidden=true;secondary.focus();
      note.textContent='This run cannot start a shift right now. Return to the board to check your break.';return;
    }
    const {seed,ticks}=session.current.data;
    const game=shift(id,seed,ticks,{assist:assist.checked,toggle:toggle.checked},sound);
    const controls=bindWorkshopInput(canvas,bar,game,active,()=>paint(true),()=>audio?.stopLabor());
    live={game,art,pay,controls};audio?.setLabor(job.musicCue);
    screen('playing');paint(true);
    if(document.hidden||blocked()||!document.hasFocus())pause();
  }
  async function settle(){
    if(!live?.game.result)return;
    const {rank,marks:earned,wage,score:percentage}=live.game.result;
    rail.textContent='Shift complete';copy.textContent=earned+' of '+maxMarks+' marks · '+percentage+'%';
    note.textContent='Saving your wage…';primary.textContent='Saving…';secondary.textContent='Back to board';
    screen('saving');
    if(!await live.pay.complete(earned).catch(()=>false)){
      screen('failed');
      note.textContent='Wage not saved. Retry before leaving. If another tab changed this run, reopen the saved game there.';
      primary.textContent='Retry wage';secondary.textContent='Leave unpaid';return;
    }
    dispose();
    const count=session.current.data.consecutiveLaborGigs,limit=catalog.workLimit;
    rail.textContent=job.displayName+' · Rank '+rank;
    stamp.textContent=rank;
    title.textContent='+'+amount(wage);
    note.textContent=count===limit.maxConsecutiveGigs?'Break time · '+limit.cooldownMinutes+' minutes of active play.':
      'Paid · '+count+' of '+limit.maxConsecutiveGigs+' shifts before break.';
    primary.textContent='Work again';secondary.textContent='Back to board';
    screen('paid');
    if(session.current.laborCooldownTicks){primary.hidden=true;secondary.focus();}
  }
  el('options').onclick=()=>{
    rail.textContent=job.displayName;title.textContent='Shift options';
    copy.textContent='Put Pause and the bike bell on the left. The lanes stay in order.';
    note.textContent='Applies to every gig during this visit.';
    primary.textContent='Done';screen('options');
  };
  left.onchange=()=>{dialog.dataset.left=String(left.checked);};
  size.onchange=()=>{
    dialog.style.setProperty('--size',String(Number(size.value)/100));
    dialog.dataset.large=String(size.value!=='100');
  };
  primary.onclick=()=>{
    if(view==='intro')void start();
    else if(view==='paused')resume();
    else if(view==='paid'||view==='options')intro();
    else if(view==='failed')void settle();
  };
  secondary.onclick=exit;
  el('pause').onclick=pause;
  dialog.oncancel=e=>{
    e.preventDefault();
    if(active())pause();
    else if(view==='paused')resume();
    else if(view==='options')intro();
    else if(view!=='failed')exit();
  };
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  return {
    dialog,pause,paint,
    open(selected:Job){
      job=selected;id=selected.id as JobId;dialog.dataset.job=id;
      el<HTMLImageElement>('image').src=assetUrl(job.thumbnail.replace(/^assets\//,''));
      el('verb').textContent=guide[id].verb;
      number.title='Round';marks.title='Marks earned';
      dialog.showModal();intro();
    },
    environment(vertical:boolean,contextLost:boolean){
      portrait=vertical;lost=contextLost;
      if(!dialog.open)return;
      if(blocked())pause();
      if(view==='paused')note.textContent=pauseNote();
      primary.disabled=blocked()||view==='loading'||view==='saving';
    },
    step(){
      if(!active()||!live)return;
      const {game,controls}=live;
      game.step(controls.direction());
      if(game.result){
        playing(false);view='saving';controls.cancel();audio?.setLabor();
        // Resort advances the saved run immediately after this 30 Hz step.
        queueMicrotask(()=>void settle());
      }
    }
  };
}
