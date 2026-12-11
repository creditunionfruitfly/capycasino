import { type PerspectiveCamera } from 'three';
import cast from '../../data/cast.json' with { type:'json' };
import gamesCatalog from '../../data/games.json' with { type:'json' };
import { games, roles, sampleCue } from './cast-cues.ts';
import type { CastPose, Roster } from './staff-schedule.ts';
import type { Station } from './resort-seating.ts';
import type { CueMark } from './cast-props.ts';

const names=new Map([...cast.cast,...gamesCatalog.games].map(item=>[item.id,item.displayName]));
const label=(s:string)=>names.get(s)??s.replaceAll('-',' ').replace(/^./,c=>c.toUpperCase());
function options(select: HTMLSelectElement, rows: [string,string][]) {
  select.replaceChildren(...rows.map(([value,name])=>new Option(name,value)));
}
export function castRehearsal(roster:Roster, layout:Station[], roleOf:(id:string)=>string) {
  const panel=document.createElement('section'); panel.id='cast-rehearsal';
  panel.setAttribute('aria-label','Cast rehearsal');
  const select=(name:string)=>{
    const el=document.createElement('select'), label=document.createElement('label');
    el.setAttribute('aria-label',name);label.append(name,el); panel.append(label); return el;
  };
  const subject=select('Station or actor'), game=select('Repertoire'), action=select('Action');
  const hold=document.createElement('button'), replay=document.createElement('button'), shift=document.createElement('button'), booth=document.createElement('button');
  hold.textContent='Hold contact';replay.textContent='Replay'; shift.textContent='Next handoff'; booth.textContent='Next booth departure';
  const note=document.createElement('output'); note.setAttribute('aria-live','polite');
  const clock=document.createElement('span');clock.className='cast-clock';panel.append(replay,hold,shift,booth,note,clock);
  document.getElementById('floor-hud')!.append(panel);
  panel.onkeydown=e=>e.stopPropagation();
  const cabinetNames:Record<string,string>={
    'video-slots-and-steppers':'Watermelon Sevens','must-hit-by-progressive':'Lily Pad Link',
    'persistence-slot':'Yuzu Fever','video-poker':'Video Poker','electronic-tables':'Electronic Tables',
  };
  const cabinets=Object.entries(cabinetNames);
  options(subject,[
    ...roster.stations.map((s):[string,string]=>[s.id,(layout.find(p=>p.id===s.id)?.label??label(s.id))+' · '+label(s.actor)]),
    ...cabinets.map(([id]):[string,string]=>[id,label(id)+' · self-service']),
    ...['you',...roster.residents.map(r=>r.actor)].map((id):[string,string]=>[id,label(id)]),
  ]);
  const selectedPost=()=>roster.stations.find(s=>s.id===subject.value);
  const resident=()=>roster.residents.find(r=>r.actor===subject.value);
  const role=()=>subject.value in cabinetNames?'crowd':games[subject.value]?.role??roleOf(selectedPost()?.actor??resident()?.appearance??subject.value);
  function actions() {
    const list=game.value==='electronic-tables'?['button-slap','ticket-out']:games[game.value]?.actions??roles[game.value]??[];
    options(action,list.map(a=>[a,label(a)]));
  }
  function repertoires() {
    const post=selectedPost(), electronic=subject.value in cabinetNames;
    const groups=[...(post?.gameIds??(electronic?[subject.value]:[])),role()];
    if (role()!=='bird') groups.push('shared');
    options(game,groups.map(g=>[g,label(g)])); actions();
  }
  let start:number|undefined, now=0, advance=0, followHandoff=false, holding=false,watchExchange=false;
  let playback=0;
  const marks:CueMark['type'][]=[];
  function play(){ playback++;marks.length=0;watchExchange=false;holding=false;start=now; note.textContent=label(action.value); }
  subject.onchange=()=>{repertoires();play();}; game.onchange=()=>{actions();play();}; action.onchange=replay.onclick=play;
  hold.onclick=()=>{play();holding=true;note.textContent='Contact pose';};
  const slot=roster.handoffSeconds*30;
  shift.onclick=()=>{
    advance+=slot-(now+120)%slot; start=undefined;followHandoff=watchExchange=true; note.textContent='Dealer handoff';
  };
  const journey=roster.cheeseRoute.slice(1).reduce((sum,stop,i)=>{
    const origin=roster.cheeseRoute[i]!.position;return sum+Math.hypot(stop.position[0]!-origin[0]!,stop.position[1]!-origin[1]!)/.8;
  },0);
  booth.onclick=()=>{
    const leg=(roster.boothSeconds+journey)*30;
    const departure=roster.boothSeconds*30-90;
    advance+=Math.ceil(((departure-now)%leg+leg)%leg)||Math.round(leg);
    watchExchange=false;subject.value='the-big-cheese';repertoires();start=undefined;note.textContent='Booth departure';
  };
  repertoires();
  return {
    get playback(){return playback;},
    marks,
    record(mark:CueMark){if(start!==undefined)marks.push(mark.type);},
    tick:(live:number)=>live+advance,
    frame(poses:CastPose[],tick:number,schedule:(ticks:number)=>CastPose[],camera:PerspectiveCamera,clipTime:(p:CastPose,action:string)=>{duration:number;contact:number;hand:string}) {
      now=tick;
      if(followHandoff){
        const after=schedule(tick+150);
        const post=poses.find(p=>p.station && after.find(other=>other.station===p.station)?.actor!==p.actor)?.station;
        if(post){subject.value=post;repertoires();followHandoff=false;}
      }
      const electronic=subject.value in cabinetNames;
      let focus=poses.find(p=>p.station===subject.value || p.actor===subject.value);
      if (electronic || subject.value==='you') {
        const cab=layout.find(s=>s.label===cabinetNames[subject.value])??layout.find(s=>s.kind==='cabinet')!, seat=cab.seats[0]!;
        focus={actor:'rehearsal-guest',appearance:electronic?'regulars':'you',
          fixture:electronic?cab.id:undefined,position:electronic?seat.position:[0,21],yaw:electronic?seat.yaw:Math.PI,height:electronic?.18:0,action:electronic?'seated-idle':'idle',time:tick/30};
        poses.push(focus);
      }
      if (!focus) return;
      const stamp=Math.floor(tick/30);
      const status=label(focus.actor)+' · '+Math.floor(stamp/60)+'m '+stamp%60+'s';
      if(clock.textContent!==status)clock.textContent=status;
      if (start!==undefined) {
        const clip=clipTime(focus,action.value),t=holding?clip.contact:(tick-start)/30;
        if (t>=0 && t<clip.duration) {
          const post=selectedPost();
          if(post && games[game.value]) sampleCue({station:post.id,game:game.value,action:action.value,tick:start},post,focus,start+t*30,clip.duration);
          else {focus.action=action.value; focus.time=t;}
        }
        else if (t>=0) {start=undefined;note.textContent='Ready';}
      }
      const hand=clipTime(focus,focus.action).hand==='l'?1:-1;
      const [x,z]=focus.position, y=focus.height, angle=focus.yaw+(electronic?hand*2.16:focus.station?hand*.91:.25);
      const distance=focus.appearance==='bird'?1.4:focus.station?(watchExchange?3.05:1.95):2.65;
      camera.position.set(x+Math.sin(angle)*distance,y+(focus.station?2.25:1.62),z+Math.cos(angle)*distance);
      if(watchExchange && subject.value.startsWith('craps-')){
        camera.position.set(6.7,3.05,12.8);camera.lookAt(9.55,1.06,9.38);
      } else if(subject.value==='big-six'){
        camera.position.set(-5.75,2.55,20.7);camera.lookAt(-4.05,1.73,17.05);
      } else camera.lookAt(x+Math.sin(focus.yaw)*.13,y+(focus.appearance==='bird'?.19:focus.station?1.13:.94),z+Math.cos(focus.yaw)*.13); camera.updateMatrixWorld();
      return focus.actor;
    },
  };
}
