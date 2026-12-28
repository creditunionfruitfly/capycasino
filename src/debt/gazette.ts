import script from '../../data/enforcers.json' with {type:'json'};
import cast from '../../data/cast.json' with {type:'json'};
import {enforcers} from '../battle/types.ts';
import type {SaveData} from '../core/player-run.ts';
import {PlayClock} from '../core/clock.ts';
import {debtCaption} from '../audio/debt-score.ts';
import {cash,countdown} from './format.ts';
import {pond} from './pond.ts';
import './gazette.css';

export function frontPage(g:SaveData){
  const b=g.ledger,foe=enforcers.find(k=>k===b?.lastOpponent);
  if(!b||!foe)return;
  const name=cast.cast.find(c=>c.id===foe)!.displayName;
  return {foe,name,headline:g.name.toUpperCase()+' SLEEPS WITH THE KOI',
    quote:script.enforcers[foe].last,report:script.enforcers[foe].headline,
    byline:script.endings[g.runNumber%script.endings.length]!,
    facts:[['Hands played',String(b.hands)],['Biggest win',cash(b.biggest)],
      ['Time outs served',String(g.pit?.timeOuts??0)],['Debt owed',cash(b.owed)],
      ['Final enforcer',name],['Play time',countdown(g.ticks)]] as const};
}

/** Hold the last dealt frame for half a second before going to water.
 * A reprint starts at the front page. It never replays a collection. */
export function gazette(host:HTMLDialogElement,g:SaveData,again:()=>void,end:()=>void,reprint=false){
  const edition=frontPage(g)!;
  const pondShot=document.createElement('div');
  pondShot.className='pond-scene';
  pondShot.innerHTML=`
    <canvas aria-hidden="true"></canvas>
    <article aria-label="Final edition" hidden>
      <div class="extra"><span>Resort edition</span><b>◆</b><span></span></div>
      <h2>Capy Gazette</h2>
      <h3 dir="auto"></h3><strong></strong>
      <dl></dl>
      <blockquote></blockquote>
      <div class="extra"><span></span><span>Evening press</span></div>
      <footer><button type="button">Start a new game</button><button type="button">Return to title</button></footer>
    </article>
    <small></small>`;
  const article=pondShot.querySelector('article')!,buttons=Array.from(pondShot.querySelectorAll('button'));
  const spans=pondShot.querySelectorAll('.extra span');
  spans[1]!.textContent='Run № '+g.runNumber;spans[2]!.textContent=edition.byline;
  article.querySelector('h3')!.textContent=edition.headline;
  article.querySelector('strong')!.textContent=edition.report;
  article.querySelector('blockquote')!.textContent='“'+edition.quote+'”  — '+edition.name;
  const summary=article.querySelector('dl')!;
  for(const [k,value] of edition.facts){
    const entry=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=k;dd.textContent=value;entry.append(dt,dd);summary.append(entry);
  }
  buttons[0]!.onclick=again;buttons[1]!.onclick=end;
  const canvas=pondShot.querySelector('canvas')!,paint=pond(canvas);
  let seen=false,printed=false,last:HTMLElement|undefined;
  return (ticks:number,reduced:boolean)=>{
    const water=reprint?0:ticks-PlayClock.hz*.5;
    if(water<0)return;
    if(!seen){
      seen=true;
      if(!reprint&&!reduced){
        last=host.querySelector<HTMLElement>('.duel')??undefined;
        last?.classList.add('last-frame');
        host.append(pondShot);
      }else host.replaceChildren(pondShot);
      host.dataset.scene='pond';
      host.setAttribute('aria-label','Capy Gazette');
      if(!reprint)pondShot.querySelector('small')!.textContent=debtCaption('ending');
    }
    if(last){
      last.style.filter='sepia('+Math.min(1,water/8)+')';
      last.style.opacity=String(Math.min(1,Math.max(0,(16-water)/10)));
      if(reduced||water>=16){last.remove();last=undefined;}
    }
    paint(water,reduced);
    if(!printed&&(reduced||reprint||water>=PlayClock.hz*1.65)){
      printed=true;
      article.hidden=false;
      if(!reduced&&!reprint)article.classList.add('fresh-ink');
      buttons[0]!.focus({preventScroll:true});
    }
  };
}
