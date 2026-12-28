import lines from '../../data/enforcers.json' with {type:'json'};
import contract from '../../data/debt.json' with {type:'json'};
import economy from '../../data/economy.json' with {type:'json'};
import cast from '../../data/cast.json' with {type:'json'};
import {debtCaption,type DebtSound} from '../audio/debt-score.ts';
import {voiceLineTiming} from '../audio/dialogue.ts';
import {battleView,type BattleAction,type Enforcer} from '../battle/engine.ts';
import {felt} from '../battle/felt.ts';
import type {ResortAudio} from '../floor/resort-audio-controls.ts';
import type {RunSession} from '../main.ts';
import {act,approach,deal,dueActor,meeting,settle} from './collection.ts';
import {cash} from './format.ts';
import {frontPage,gazette} from './gazette.ts';
import type {DebtCue} from './staging.ts';
import './encounters.css';

interface Floor {
  freeze():void;
  resume():void;
  exit(fresh:boolean):void;
  chair():DebtCue['seat'];
  freeSpring():boolean;
}
type Command=BattleAction|'settle';
type Phase='approach'|'fight'|'resolution'|'ending';
const name=(foe:Enforcer)=>cast.cast.find(c=>c.id===foe)!.displayName;

/** All money and decisions are committed by the guest lock. This director
 * advances presentation ticks only. It cannot count down a poker decision. */
export function collections(session:RunSession,audio:ResortAudio|undefined,reduce:HTMLInputElement,
  colors:HTMLInputElement,floor:Floor){
  const host=document.createElement('dialog'),label=document.createElement('p');
  host.id='collection';host.oncancel=e=>e.preventDefault();
  label.id='debt-wait';label.hidden=true;label.setAttribute('role','status');
  document.getElementById('floor-hud')!.append(label);
  document.getElementById('resort')!.append(host);
  const data=()=>session.current.data;
  const sound=(what:DebtSound)=>audio?.playDebt(what)??debtCaption(what);
  let phase:Phase='approach',clock=0,won=false,busy=false,foe:Enforcer='mudslide';
  let table:ReturnType<typeof felt>|undefined,paper:ReturnType<typeof gazette>|undefined;
  let type:(()=>void)|undefined,waiting:Enforcer|undefined;
  function enter(next:Phase){
    audio?.stopVoice();type=undefined;clock=0;phase=next;
    host.dataset.scene=phase;host.scrollTop=0;
    if(!host.open)host.showModal();
  }
  function close(fresh?:boolean){
    audio?.stopVoice();audio?.setDebt(0,0,'floor');
    table?.dispose();table=paper=type=undefined;
    host.replaceChildren();host.close();
    if(fresh===undefined)floor.resume();else floor.exit(fresh);
  }
  function ending(reprint=false){
    const g=data();
    if(!session.current.ended||g.cashOut||!frontPage(g))return false;
    enter('ending');audio?.setDebt(0,0,reprint?'quiet':'ending');
    paper=gazette(host,g,()=>close(true),()=>close(false),reprint);
    if(reprint)paper(0,true);
    return true;
  }
  function say(text:string,reply:string,action:()=>void,caption:string,receipt=''){
    const speaker=name(foe);
    host.setAttribute('aria-label',speaker+' · Collection');
    host.innerHTML=`<section class="collector"><div><h2></h2><b></b></div>
      <p></p><small role="status"></small><button type="button"></button></section>`;
    const words=host.querySelector('p')!,button=host.querySelector('button')!;
    host.querySelector('h2')!.textContent=speaker;
    host.querySelector('b')!.textContent=receipt||'Debt '+cash(data().ledger!.owed);
    words.setAttribute('aria-label',text);button.textContent=reply;button.onclick=action;
    button.focus({preventScroll:true});
    const {reveals}=voiceLineTiming(foe,text);
    let start=clock,pos=0;
    const begin=()=>{
      start=clock;
      type=()=>{
        while(pos<reveals.length&&reveals[pos]!.atMs<=(clock-start)*1000/30)pos++;
        if(reduce.checked||pos>=reveals.length){words.textContent=text;type=undefined;}
        else if(pos)words.textContent=text.slice(0,reveals[pos-1]!.end);
      };
      type();
    };
    const syllables=audio?.playVoice(foe,text,begin);
    if(!audio)begin();
    host.querySelector('small')!.textContent=[syllables,caption].filter(Boolean).join(' ');
    words.onclick=()=>{audio?.stopVoice();type=undefined;words.textContent=text;};
  }
  // A loss can leave the guest below the next ante with no cash. Offer
  // the public walk explicitly, without gifting Nerve or skipping the trip.
  function recovery(nerve:number){
    const row=document.createElement('div'),tip=document.createElement('span'),walk=document.createElement('button');
    row.className='recover-nerve';
    const need=nerve<contract.battle.ante?' · Need '+contract.battle.ante+' to ante':'';
    tip.textContent='Nerve '+nerve+need+' · Soak for +'+economy.onsenNervePerMinute+' per minute.';
    walk.type='button';walk.textContent='Walk to free spring';
    walk.onclick=()=>{
      if(floor.freeSpring())close();
      else{tip.setAttribute('role','alert');tip.textContent='Step into the aisle, then choose Public spring in your ledger.';}
    };
    row.append(tip,walk);host.querySelector('.collector')!.append(row);
  }
  function failure(retry:()=>void){
    host.innerHTML='<section class="collector"><h2>Save interrupted</h2><p role="alert"></p><button type="button">Try again</button></section>';
    host.querySelector('p')!.textContent=document.getElementById('save-notice')?.textContent||'Nothing was charged. Check storage and try again.';
    const button=host.querySelector('button')!;button.onclick=retry;button.focus();
  }
  function publicView(assist:boolean){return battleView(data().collection!.game!,assist);}
  function showTable(restored=false){
    enter('fight');host.setAttribute('aria-label','Poker challenge · '+name(foe));
    audio?.setDebt(0,0,'battle');
    const root=document.createElement('div');host.replaceChildren(root);
    table=felt(root,data().name,colors.checked,reduce.checked,m=>void choose(m),publicView);
    table.update((restored?'':sound('start')+' ')+debtCaption('battle'));
  }
  async function openCards(){
    if(busy)return;
    const number=data().collection!.visit;
    busy=true;
    const ok=await session.ledger(g=>deal(g,number));
    busy=false;
    if(ok)showTable();
    else failure(()=>void openCards());
  }
  async function greet(){
    if(busy)return;
    const g=data();
    if(g.collection?.game){showTable(true);return;}
    busy=true;
    const ok=g.collection||await session.ledger(next=>approach(next,foe));
    busy=false;
    if(!ok){
      if(data().pit?.custody||data().pit?.warning||!dueActor(data())){close();return;}
      failure(()=>void greet());return;
    }
    const line=lines.enforcers[foe],level=data().ledger!.order!.tier;
    audio?.setDebt(level,1,'approach');
    say(line.approach[level-1]!,line.reply,()=>{
      audio?.stopVoice();
      say(line.punch,'Deal me in',()=>void openCards(),'Heads-up Hold’em · No timer');
    },sound('approach'));
  }
  async function choose(move:Command){
    if(busy||!table)return;
    const g=data(),{game,visit}=g.collection!;
    const balance=g.balanceCents;
    busy=true;
    const ok=await session.ledger(next=>move==='settle'?settle(next,visit):act(next,visit,game!.history.length,move));
    busy=false;
    if(!ok){
      table.update(document.getElementById('save-notice')?.textContent||'That choice did not save. Nothing was charged. Try again.');
      return;
    }
    const line=lines.enforcers[foe];
    if(move!=='settle'){
      const v=publicView(false);
      const cue=sound(['spritzer','cigar','yuzu'].includes(move)?'item':v.last?'reveal':'card');
      const quip=move==='callIt'?(v.last?.reason==='caught'?lines.enforcers.lefty.caught:lines.enforcers.lefty.wrong)
        :v.last?.winner==='tie'?line.push:v.last?.reason==='fold'&&v.last.winner==='player'?line.fold:'';
      if(quip)audio?.playVoice(foe,quip);
      table.update([quip,cue].filter(Boolean).join(' '));return;
    }
    won=game!.outcome==='win';
    if(ending())return;
    table.dispose();table=undefined;
    enter('resolution');audio?.setDebt(0,0,'approach');
    const loss=balance-data().balanceCents;
    say(won?line.won:line.lost,'Back to the floor',()=>close(),sound(won?'won':'lost'),
      won?'Win · Poker Face '+Math.round(game!.pokerFace*100)+'%':'Collected '+cash(loss)+' · Debt unchanged');
    if(!won)recovery(data().ledger!.nerve);
  }

  function frame(enabled:boolean,ready:boolean,dt:number,x:number,z:number,station?:string):DebtCue|undefined{
    const g=data(),order=g.ledger?.order;
    clock+=dt;
    if(host.open){
      if(phase==='ending'){
        paper?.(clock,reduce.checked);
        if(table&&clock>=31){table.dispose();table=undefined;}
        return;
      }
      if(phase==='fight'){table?.frame(clock);return;}
      type?.();
      return {phase,actor:foe,elapsed:clock,won};
    }
    const level=order?.tier??0;
    const near=order?(g.ticks-order.from)/Math.max(1,order.due-order.from):0;
    audio?.setDebt(level,near,level&&!enabled?'quiet':'floor');
    const found=enabled&&order?meeting(g,x,z,station):undefined;
    if(!found||!found.wait){
      if(waiting)label.hidden=true;
      waiting=undefined;
      if(!enabled||!order)return;
      // A saved decision takes precedence even if the entry point changed.
      const actor=g.collection?dueActor(g):found?.foe;
      if(!actor||!ready)return;
      foe=actor;floor.freeze();enter('approach');void greet();
      return {phase:'approach',actor,elapsed:0};
    }
    if(waiting!==found.foe){
      waiting=found.foe;clock=0;label.hidden=false;
      const text=lines.enforcers[waiting].wait;
      label.textContent=name(waiting)+' · '+text+' '+sound('approach');
      audio?.playVoice(waiting,text);
    }
    return {phase:'waiting',actor:waiting,elapsed:clock,seat:floor.chair()};
  }
  return {ending,frame,get open(){return host.open;},
    get covered(){return host.open&&(phase==='fight'||phase==='ending');}};
}
