import {voiceLineTiming} from '../audio/dialogue.ts';
import {assetUrl} from '../core/assets.ts';
import type {RunSession} from '../main.ts';
import type {ResortAudio} from './resort-audio-controls.ts';
import type {CastPose} from './staff-schedule.ts';
import cast from '../../data/cast.json' with {type:'json'};
import lines from '../../data/conversations.json' with {type:'json'};

type Speaker=keyof typeof lines;
const names=new Map(cast.cast.map(c=>[c.id,c.displayName]));
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
export function conversations(session:RunSession,audio:ResortAudio|undefined,reduced:HTMLInputElement,change:()=>void,books?:()=>void){
  const prompt=get<HTMLButtonElement>('talk-prompt'),dialog=get<HTMLDialogElement>('conversation');
  const pie=get('pie-menu'),name=get('speaker'),next=get<HTMLButtonElement>('dialogue-next');
  const line=get('dialogue-line'),transcript=get('dialogue-transcript');
  let nearby:Speaker|undefined,animation=0,phrase='',revision=0;
  function cancel(){
    revision++;cancelAnimationFrame(animation);audio?.stopVoice();
  }
  function speak(id:Speaker,text:string){
    cancel();
    phrase=text.replace('{balance}','CB$ '+(session.current.data.balanceCents/100).toLocaleString('en-US'));
    line.textContent=reduced.checked?phrase:'';
    const token=revision,timing=voiceLineTiming(id,phrase);
    const begin=()=>{
      if(token!==revision||reduced.checked){if(token===revision)line.textContent=phrase;return;}
      const start=performance.now();let cursor=0;
      function advance(now:number){
        if(token!==revision)return;
        const before=cursor;
        while(cursor<timing.reveals.length&&timing.reveals[cursor]!.atMs<=now-start)cursor++;
        if(before!==cursor)line.textContent=phrase.slice(0,timing.reveals[cursor-1]!.end);
        if(cursor<timing.reveals.length&&!reduced.checked)animation=requestAnimationFrame(advance);
        else line.textContent=phrase;
      }
      animation=requestAnimationFrame(advance);
    };
    const caption=audio?.playVoice(id,phrase,begin);
    if(!audio)begin();
    transcript.textContent=[name.textContent,caption,phrase].filter(Boolean).join(' ');
    next.setAttribute('aria-label','Finish line or return to choices');
  }
  function close(){
    cancel();if(dialog.open)dialog.close();
  }
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclose=()=>{if(!document.querySelector('dialog[open]'))cancel();change();if(!prompt.hidden&&!document.querySelector('dialog[open]'))prompt.focus({preventScroll:true});};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open){cancel();line.textContent=phrase;}});
  next.onclick=()=>{cancel();line.textContent=phrase;pie.querySelector('button')?.focus();};
  function open(){
    const id=nearby;
    if(!id||dialog.open||prompt.hidden)return false;
    const entry=lines[id];
    name.textContent=names.get(id)!;
    dialog.style.setProperty('--cloud','url("'+assetUrl('art/ui/dialogue-cloud.png')+'")');
    const directory=get<HTMLButtonElement>('floor-directory-button');
    const options:[string,()=>void][]=[
      [entry.topic,()=>speak(id,entry.reply)],
      ['Chat',()=>speak(id,entry.aside)],
      ['Goodbye',close],
      id==='the-big-cheese'&&books?['Ledger',()=>{close();books();}]:
      directory.hidden?['Hello',()=>speak(id,entry.greeting)]:['Directory',()=>{close();directory.click();}],
    ];
    const buttons=options.map(([label,act])=>{
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.onclick=()=>{audio?.playInteraction('pie-choose');act();};
      return b;
    });
    pie.replaceChildren(...buttons);
    dialog.onkeydown=e=>{
      const index=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.key);
      if(index>=0){e.preventDefault();buttons[index]!.focus();}
    };
    dialog.showModal();change();buttons[0]!.focus();
    audio?.playInteraction('pie-open');speak(id,entry.greeting);return true;
  }
  prompt.onclick=open;
  function update(poses:CastPose[],x:number,z:number,enabled:boolean){
    let speaker:Speaker|undefined,distance=1.55;
    if(enabled)for(const pose of poses){
      if(!Object.hasOwn(lines,pose.actor))continue;
      const d=Math.hypot(x-pose.position[0],z-pose.position[1]);
      if(d<=distance){speaker=pose.actor as Speaker;distance=d;}
    }
    if(speaker===nearby)return;
    nearby=speaker;prompt.hidden=!speaker;
    prompt.textContent=speaker?'Talk to '+names.get(speaker):'';
  }
  return {update,open,close,dialog,get speaker(){return dialog.open?nearby:undefined;}};
}
