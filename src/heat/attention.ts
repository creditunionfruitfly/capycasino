import lines from '../../data/heat-dialogue.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import type {RunSession} from '../main.ts';
import type {ResortAudio} from '../floor/resort-audio-controls.ts';

export function attention(session:RunSession,audio?:ResortAudio){
  const note=document.createElement('output');
  note.id='heat-call';note.hidden=true;note.setAttribute('role','status');
  document.getElementById('floor-hud')!.append(note);
  let last=session.current.data.pit?.history[0]?.tick,checks=session.current.data.pit?.checksAt,until=0;
  return ()=>{
    const {ticks,pit}=session.current.data;
    const signal=pit?.history[0];
    const message:string[]=[];
    if(checks!==pit?.checksAt){
      checks=pit?.checksAt;
      if(checks!==undefined){
        message.push('Dealer · “Checks play.”');
        audio?.playVoice('dealer','Checks play.');
      }
    }
    if(last!==signal?.tick){
      last=signal?.tick;
      if(signal)message.push('+'+signal.points+' Heat · '+lines.signals[signal.signal]);
    }
    if(message.length){
      note.textContent=message.join('  ');note.hidden=false;
      until=ticks+PlayClock.hz*3;
    }else if(!note.hidden && (ticks>=until||ticks===0))note.hidden=true;
  };
}
