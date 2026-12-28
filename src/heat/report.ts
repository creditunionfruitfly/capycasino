import cfg from '../../data/heat.json' with {type:'json'};
import lines from '../../data/heat-dialogue.json' with {type:'json'};
import indices from '../../data/heat-indices.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import {ticksPerMinute} from '../core/player-run.ts';
import type {RunSession} from '../main.ts';
import {reportNotes} from './help.ts';
import {readMeters} from './banks.ts';
import {turnedBack} from './cards.ts';
import type {HeatDesk} from './desk.ts';
import type {Service} from './play.ts';
import {tipWait} from './watch.ts';
import './report.css';

const money=(cents:number)=>'CB$ '+(cents/100).toLocaleString('en-US',{minimumFractionDigits:cents%100?2:0});
const points=cfg.signals,levels=cfg.thresholds,cooling=cfg.cooling;
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById('heat-'+id) as T;
const ladder=[
  [levels.noticed,'Noticed','Earlier cuts. The boss follows you.'],
  [levels.watched,'Watched','No entry mid-shoe. A raise starts a new shoe. Comps stop.'],
  [levels.backedOff,'Backed off','Flat bets only. Primrose clears the slots.'],
  [levels.surround,'Time out','Security escorts you off the floor.'],
] as const;

export function heatReport(session:RunSession,desk:HeatDesk,allowed:()=>boolean,change:()=>void) {
  const launch=get<HTMLButtonElement>('open');
  const report=document.createElement('dialog');
  report.id='heat-report';report.setAttribute('aria-labelledby','heat-title');
  report.innerHTML=`
    <header><div><small>Pit office</small><h2 id="heat-title">Heat <b id="heat-total"></b></h2></div>
      <button type="button" id="heat-close" autofocus>Back</button></header>
    <div class="report-body">
      <section><h3 id="heat-terms"></h3>
        <div id="heat-service"></div>
        <output id="heat-answer" role="status"></output>
        <h3>Recent attention</h3><ol id="heat-record"></ol>
      </section>
      <section><h3>The ladder</h3><ol id="heat-ladder"></ol>
        <details><summary>Cooling off</summary><p id="heat-cooling"></p></details>
        <details><summary id="heat-rules">What the pit sees</summary><ol id="heat-signals"></ol>
          <p>The pit sees public play. Heat never changes a drawn result. Poker pots are exempt.</p></details>
      </section>
    </div>`;
  document.getElementById('resort')!.append(report);
  const close=get<HTMLButtonElement>('close'),answer=get('answer'),service=get('service');
  const card=document.createElement('div');
  card.id='heat-back';card.setAttribute('aria-hidden','true');
  answer.after(card);card.hidden=true;
  let busy=false;
  get('cooling').textContent='Lose '+cooling.perMinute+' Heat per quiet play minute, '+cooling.onsenMultiplier+
    '× as fast at the onsen. At a dealer table a tip removes '+cooling.tip+' once every '+cooling.tipEveryMinutes+
    ' minutes. Play a plain game such as keno or Big Six for '+cooling.plainGameMinutes+' minutes to lose another '+cooling.plainGame+'.';
  function row(amount:string,text:string) {
    const li=document.createElement('li'),mark=document.createElement('b');
    mark.textContent=amount;li.append(mark,document.createTextNode(text));return li;
  }
  function clue(back:string){
    answer.textContent=back;card.hidden=false;
    card.dataset.high=String(back.startsWith('▲'));
  }
  async function ask(which:Service){
    if(busy)return;
    busy=close.disabled=service.inert=true;
    let result:Awaited<ReturnType<HeatDesk['request']>>;
    try{result=await desk.request(which);}finally{busy=close.disabled=service.inert=false;}
    refresh();
    if(!result){answer.textContent='Request unavailable. Check your seat, balance and save status.';return;}
    if(result.tipped)answer.textContent='The dealer thanks you. Heat is now '+session.current.data.heat+'.';
    if(result.back)clue(result.back);
    if(result.meters)answer.textContent=result.meters.map(m=>m.fruit?m.label+' · '+m.value+' / '+m.limit+' fruit':
      m.label+' · '+money(m.value)+(m.limit?'  /  '+money(m.limit):'')).join('\n');
    if(session.current.data.pit?.custody)report.close();
  }
  function option(which:Service,label:string,disabled=false){
    const b=document.createElement('button');
    b.type='button';b.id='heat-'+which;b.textContent=label;b.disabled=disabled;
    b.onclick=()=>void ask(which);
    service.append(b);
  }
  function refresh(){
    const {data:g}=session.current,{heat,ticks}=g,s=desk.serviceSeat;
    const terms=g.pit?.flat;
    get('total').textContent=heat+' / '+levels.surround;
    const stage=ladder.filter(([value])=>heat>=value).at(-1);
    get('terms').textContent=(s?.profile.title??stage?.[1]??'Under the radar')+
      (terms?' · Flat '+money(terms.cents):'');
    get('ladder').replaceChildren(...ladder.map(([value,title,detail])=>{
      const item=row(String(value),title+' · '+detail);
      if(stage?.[0]===value)item.setAttribute('aria-current','step');
      return item;
    }));
    get('rules').textContent=s?'What the pit sees here':'What the pit sees';
    get('signals').replaceChildren(...reportNotes(s).map(([n,t])=>row(n>0?'+'+n:String(n),t)));
    const history=g.pit?.history??[];
    get('record').replaceChildren(...history.map(item=>{
      const age=Math.floor((ticks-item.tick)/ticksPerMinute);
      return row('+'+item.points,lines.signals[item.signal]+' · '+(age?age+'m ago':'Just now'));
    }));
    if(!history.length)get('record').textContent='No reports this run.';
    service.replaceChildren();card.hidden=true;
    const blocked=g.pit?.warning||g.pit?.custody;
    answer.textContent=blocked?'The pit is waiting. Go back to respond.':'';
    if(blocked)return;
    if(!s){answer.textContent='Take a seat to see dealer or machine options.';return;}
    const {station,profile}=s;
    if(profile.gameId==='poker-room'){answer.textContent='Winning against other players draws no Heat.'+(session.current.compsAvailable?'':' Complimentary tea is on hold.');return;}
    const hand=g.wagers[station]?.round;
    const pending=!!hand && hand.grossCents===undefined;
    if(s.table){
      const wait=Math.ceil(tipWait(g)/PlayClock.hz);
      option('tip','Tip dealer · '+money(cooling.tipCost*100)+'  /  −'+cooling.tip+
        (wait?' · '+wait+'s left':''),!!wait||!heat||g.balanceCents<cooling.tipCost*100||pending);
    }
    if(indices.turnedBack.profiles.includes(profile.id)){
      option('turn','Turn a card · +'+points.edgeSortRequest.heat,pending);
      const quote=g.pit?.turned;
      if(quote?.station===station && quote.profile===profile.id && quote.sequence===(hand?.id??0)){
        const back=turnedBack(g.seed,g.wagers,station,profile,quote);
        if(back)clue(back);
      }
    }
    if(readMeters(g.wagers,station,profile).length)option('inspect','Inspect meters · +'+points.slotScouting.heatPerPass);
    if(!service.children.length)answer.textContent='No dealer or meter here.';
    else if(pending&&!answer.textContent)answer.textContent='Finish this hand before asking the dealer.';
  }
  get('guide').hidden=get('hint').hidden=false;
  launch.hidden=false;
  launch.onclick=()=>{
    if(report.open || !allowed() || desk.waiting)return;
    refresh();report.showModal();report.scrollTop=0;change();
  };
  report.oncancel=e=>{if(busy)e.preventDefault();};
  close.onclick=()=>report.close();
  report.onclose=change;
  return report;
}
