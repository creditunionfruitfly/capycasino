import cfg from '../../data/heat.json' with {type:'json'};
import type {ResortAudio} from '../floor/resort-audio-controls.ts';
import type {RunSession} from '../main.ts';
import type {HeatDesk} from './desk.ts';
import {bindHeatEncounter,heatBoss,type HeatAction,type HeatBoss} from './encounter.ts';
import {flatOffer,warningReply} from './play.ts';
import type {HeatCue} from './scene.ts';
import {custodyAt,release} from './watch.ts';

interface Controls {
  freeze():void;
  stand():void;
  returnToFloor():void;
  refresh():void;
}
type Write=Exclude<HeatAction,'pause'|'resume'|'retry'>|'start'|'expiry';

/** One native modal guards every stage. The room's play clock advances
 * separately from input. The order itself lives in the guest book. */
export function director(session:RunSession,desk:HeatDesk,audio:ResortAudio|undefined,
  reduce:HTMLInputElement,controls:Controls){
  const view=bindHeatEncounter(audio,reduce,choose);
  let paused=false,busy=false,failed:Write|undefined,boss:HeatBoss|undefined;
  let escorted=false,available=true,moving=false,openedAt=0;
  const data=()=>session.current.data;
  const open=()=>view.dialog.open;
  const running=()=>available && open() && !busy && !failed && !paused && moving;

  function close(){
    view.update();
    boss=failed=undefined;
    paused=escorted=moving=false;
    controls.refresh();
  }
  function choose(action:HeatAction){
    if(!open() || !available || busy)return;
    if(action==='retry'){
      // A failed paid skip returns to a fresh quote. Never replay a charge
      // from a button that does not display its price.
      if(failed==='skip')failed=undefined;
      else if(failed)void write(failed);
    }else if(action==='pause'||action==='resume'){
      paused=action==='pause';
      if(paused)controls.freeze();
    }else void write(action);
  }
  async function write(action:Write){
    if(busy)return;
    busy=true;failed=undefined;
    controls.freeze();
    const returning=data().pit?.custody?.released===true;
    let saved=false;
    try{
      saved=await desk.book(g=>{
        const order=g.pit?.custody;
        if(action==='start'){
          if(!order || order.started!==undefined)return false;
          order.started=g.ticks;return true;
        }
        if(action==='skip'||action==='expiry')return release(g,action==='skip');
        if(order){
          if(!order.released || action!=='continue')return false;
          g.pit!.custody=undefined;return true;
        }
        return warningReply(g,desk.seat,action);
      });
    }finally{
      busy=false;
      if(!saved)failed=action;
    }
    if(!saved)return;
    paused=false;
    if(action==='leave')controls.stand();
    if(returning)controls.returnToFloor();
    if(action!=='start' && action!=='expiry' && action!=='skip')close();
  }

  function frame(enabled:boolean,ready:boolean):HeatCue|undefined {
    available=enabled;
    const g=data(),{heat,ticks}=g,order=g.pit?.custody;
    const state=custodyAt(g);
    const phase=state?.phase??g.pit?.warning;
    if(!phase || (!open() && (!enabled || !ready || desk.waiting))){
      if(!phase && open() && !busy)close();
      if(enabled){
        audio?.setHeat(heat);
        if(heat>=cfg.thresholds.noticed)return {phase:'ambient',heat,seated:!!desk.seat};
      }
      return;
    }
    if(!open()){openedAt=ticks;controls.freeze();}
    if(order && !escorted){
      escorted=true;
      controls.stand();
    }
    boss??=heatBoss(order?.started??ticks);
    if(order && !busy && !failed && enabled){
      if(order.started===undefined)void write('start');
      else if(state?.phase==='room' && state.remaining===0)void write('expiry');
    }
    const elapsed=state?.elapsed??ticks-openedAt;
    moving=state?state.phase!=='release'||elapsed<state.duration:!reduce.checked && elapsed<cfg.scene.surroundTicks;
    const seat=desk.seat?.profile.gameId==='poker-room'?undefined:desk.seat;
    view.update({
      heat,ticks,phase,boss,busy,paused,disabled:!enabled,repeat:(g.pit?.timeOuts??0)>1,
      error:failed?'The guest book could not be saved. No payment was taken.':undefined,
      signal:g.pit?.history[0]?.signal,seated:!!seat,
      remainingTicks:state?.remaining,balanceCents:g.balanceCents,
      flatCents:seat && phase==='backoff'?flatOffer(g,seat):undefined,
    });
    return {phase,heat,speaker:boss,guards:order?.guards,elapsed,
      remaining:state?.remaining,duration:state?.duration,seated:!!seat};
  }
  return {frame,get open(){return open();},get running(){return running();}};
}
