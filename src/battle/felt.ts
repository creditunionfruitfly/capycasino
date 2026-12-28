import {portrait,type PortraitAction} from './portraits.ts';
import type {BattleAction,BattleView} from './types.ts';
import terms from '../../data/ledger.json' with {type:'json'};
import cast from '../../data/cast.json' with {type:'json'};
import rules from '../../data/battle.json' with {type:'json'};
import './felt.css';

const slots=['spritzer','cigar','yuzu'] as const;
const labels={
  fold:'Fold',check:'Check',call:'Call',raise10:'Raise 10',raise20:'Raise 20',
  bluff:'Bluff',callIt:'Call it',next:'Next hand',settle:'Finish challenge',
  spritzer:terms.bar.spritzer.name,yuzu:terms.bar.yuzu.name,cigar:terms.bar.cigar.name,
};
const shortcuts:Record<string,BattleAction>={
  '1':'raise10','2':'raise20',f:'fold',b:'bluff',i:'callIt',
};
const suitName:Record<string,string>={'♦':'diamonds','♥':'hearts','♣':'clubs','♠':'spades'};
const streets={preflop:'Preflop',flop:'Flop',turn:'Turn',river:'River'};
const percent=(chance:number)=>Math.round(chance*100)+'%';
type Command=BattleAction|'settle';
function hand(group:HTMLElement,values:string[],size:number,backs=false){
  const cards=Array.from({length:size},(_,i)=>{
    const card=document.createElement('span'),value=values[i];
    card.className='duel-card';
    if(!value){
      card.classList.add(backs?'face-down':'unfilled');
      card.setAttribute('aria-label',backs?'Face down':'Undealt');
    }else{
      const suit=value.slice(-1),rank=value.slice(0,-1);
      card.textContent=rank;card.dataset.suit=suit;
      card.setAttribute('aria-label',rank+' of '+suitName[suit]);
      if(group.children[i]?.getAttribute('aria-label')!==card.getAttribute('aria-label'))card.classList.add('turn-up');
    }
    card.setAttribute('role','img');
    return card;
  });
  group.replaceChildren(...cards);
}

function names(root:HTMLElement,side:string,name:string,value:number,maximum:number,stake:number){
  const wing=root.querySelector<HTMLElement>('.corner.'+side)!;
  wing.querySelector('b')!.textContent=name;
  wing.querySelector('span')!.textContent='Nerve '+value+' / '+maximum;
  const bar=wing.querySelector('progress')!;
  bar.max=maximum;bar.value=value;bar.setAttribute('aria-label',name+' Nerve');
  root.querySelector('.'+side+' .stake')!.textContent='Staked '+stake;
}
export function reactions(v:BattleView,move?:Command):[PortraitAction,PortraitAction]{
  if(v.outcome)return v.outcome==='win'?['victory','knockout']:['knockout','victory'];
  if(v.last?.reason==='fold')return v.last.winner==='player'?[move==='bluff'?'bluff':'bet','fold']:['fold','idle'];
  if(v.last?.winner==='player')return ['victory','hit'];
  if(v.last?.winner==='foe')return ['hit','victory'];
  if(v.last)return ['idle','idle'];
  return [v.falseCall?'hit':move==='bluff'?'bluff':move?.startsWith('raise')||move==='call'?'bet':'think',
    v.tell?'tell':v.move!=='check'?'bet':'think'];
}

/** The view has no deck, seed or player ledger. The director presents
 * only a committed turn and leaves every choice untimed. */
export function felt(root:HTMLElement,guest:string,fourColor:boolean,reduced:boolean,
  choose:(move:Command)=>void,project:(assist:boolean)=>BattleView){
  root.className='duel';
  root.dataset.four=String(fourColor);root.dataset.still=String(reduced);
  root.innerHTML=`
    <header class="duel-score">
      <section class="corner home"><b dir="auto"></b><span></span><progress></progress></section>
      <div class="hand-id"><small></small><strong></strong></div>
      <section class="corner away"><b></b><span></span><progress></progress></section>
    </header>
    <div class="duel-stage">
      <div class="duel-felt" aria-hidden="true"></div>
      <section class="portrait home"><canvas aria-hidden="true"></canvas>
        <div class="cards" role="group" aria-label="Your cards"></div><b class="stake"></b></section>
      <div class="middle"><div class="pot"><i aria-hidden="true"></i><span></span></div>
        <div class="cards" role="group" aria-label="Community cards"></div><strong class="holding"></strong></div>
      <section class="portrait away"><canvas aria-hidden="true"></canvas>
        <div class="cards" role="group" aria-label="Opponent cards"></div><b class="stake"></b></section>
    </div>
    <div class="deal-caption" role="status"><b></b> <span></span><small></small></div>
    <footer class="duel-rail"><div class="duel-actions"></div>
      <div class="duel-tools"><button type="button" class="pocket">Items</button>
      <button type="button" class="guide">Rules</button></div></footer>
    <dialog class="duel-guide" aria-label="Challenge guide">
      <button type="button" class="dismiss">Back to hand</button>
      <label><input type="checkbox"> Hand strength helper</label>
      <article></article><section></section>
    </dialog>`;
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const home=portrait(get('.home canvas')),away=portrait(get('.away canvas'));
  const guide=get<HTMLDialogElement>('.duel-guide'),tools=get('.duel-tools');
  const helper=get<HTMLInputElement>('input'),rail=get('.duel-actions'),pocket=get<HTMLButtonElement>('.pocket');
  const note=get('.deal-caption small'),items=get('article'),help=get('.duel-guide section');
  let state:BattleView,poses:[PortraitAction,PortraitAction]=['idle','idle'],start=0;
  let time=0,blocked=false,assist=false,selected:Command|undefined;
  function move(m:Command){
    if(blocked)return;
    if(guide.open)guide.close();
    selected=m;
    blocked=true;rail.inert=tools.inert=true;choose(m);
  }
  function control(command:Command,text:string=labels[command]){
    const btn=document.createElement('button');btn.type='button';
    btn.textContent=text;btn.dataset.move=command;btn.onclick=()=>move(command);
    return btn;
  }
  function status(v:BattleView){
    const bonus=v.last?.bonus;
    get('.holding').textContent=v.handName+
      (v.strength!==undefined?' · '+percent(v.strength)+' equity':'');
    get('.deal-caption b').textContent=v.last?.enemyHand?v.foeName+' · '+v.last.enemyHand+'. ':v.tellText;
    get('.deal-caption span').textContent=v.prompt+
      (bonus&&!v.last!.cancelled?' Includes +'+bonus+'.':'');
  }
  helper.onchange=()=>{
    assist=helper.checked;
    state=project(assist);status(state);
  };
  get('.dismiss').onclick=()=>guide.close();
  get('.guide').onclick=()=>{guide.showModal();help.scrollIntoView({block:'nearest'});};
  pocket.onclick=()=>{guide.showModal();guide.scrollTop=0;};
  function inventory(v:BattleView){
    items.replaceChildren();
    const count=slots.reduce((n,k)=>n+v.items[k],0);
    pocket.textContent='Items · '+count;
    for(const id of slots){
      const btn=control(id,labels[id]+' × '+v.items[id]);
      btn.disabled=!v.actions.includes(id);
      const text=document.createElement('span');text.textContent=terms.bar[id].help;
      items.append(btn,text);
    }
    const foe=cast.cast.find(x=>x.id===v.foe)!;
    help.innerHTML=`<h3>Read the room</h3><p></p><h3>Heads-up Hold’em</h3>
      <p>Ante 2 Nerve each. Play once per street. Check for free, call to match, raise by 10 or 20, or fold to lose just what you staked. No timer. A short stack runs the board.</p>
      <p>The best five cards win. The loser takes the whole pot as damage plus the hand bonus. Ties release both stakes.</p>
      <p>Two pair +5 · Three of a kind +10 · Straight +15 · Flush +20 · Full house +30 · Four of a kind +50 · Straight flush +80.</p>
      <p>A bluff stakes 20 and may force a fold. Your Poker Face grows with each challenge won. The hand helper samples 200 possible outcomes and counts a tie as half.</p>
      <p>Each item works once per challenge. Nerve carries over. Soak, eat a Garden plate or accept a free drink to recover.</p>
      <p>Lose a challenge and the enforcer takes 10% of your cash, at least CB$ 1,000 up to what you hold. The debt stays. Three straight losses end the run.</p>
      <p>Keys · C checks or calls, 1 and 2 raise, B bluffs, F folds and I calls a palm.</p>`;
    help.querySelector('p')!.textContent=foe.displayName+' · '+foe.style+'. '+foe.tell+
      '. Tells are about 80% reliable. '+(v.foe==='lefty'?
        'Call it on the street of the twitch. A real palm costs him '+rules.palm.caught+' and the hand. A false accusation costs you '+rules.palm.falseCall+'. ':'')+
      'Poker Face '+percent(v.pokerFace)+' · Read '+percent(foe.read!)+'.';
  }
  function frame(elapsed:number){
    time=elapsed;const dt=Math.max(0,time-start);
    home('player',!reduced&&dt>29&&!state.last?'idle':poses[0],dt,reduced);
    away(state.foe,!reduced&&dt>29&&poses[1]==='bet'?'idle':poses[1],dt,reduced);
  }
  function update(caption=''){
    const v=state=project(assist);
    start=time;poses=reactions(v,selected);
    blocked=rail.inert=tools.inert=false;
    get('.hand-id small').textContent='Hand '+String(v.hand).padStart(2,'0');
    get('.hand-id strong').textContent=v.outcome?v.outcome==='win'?'Victory':'Defeat':v.exhausted?'Ante':streets[v.street];
    names(root,'home',guest,v.nerve,rules.maxNerve,v.stake);
    names(root,'away',v.foeName,v.enemyNerve,v.maxEnemyNerve,v.enemyStake);
    hand(get('.home .cards'),v.hole,2);
    hand(get('.middle .cards'),v.board,5);
    hand(get('.away .cards'),v.enemy,2,!v.exhausted);
    get('.pot span').textContent='Pot '+v.pot;
    status(v);inventory(v);
    note.textContent=[v.cigar?'Cigar primed':'',v.yuzu?'Yuzu ready':'',caption].filter(Boolean).join(' · ');
    const choices=v.actions.filter(k=>k!=='cigar'&&k!=='yuzu'&&(k!=='spritzer'||v.exhausted));
    const buttons=v.outcome?[control('settle')]:choices.map(k=>control(k,
      k==='call'?'Call '+v.toCall:k==='bluff'?'Bluff '+percent(v.bluffChance):k==='fold'&&v.exhausted?'Concede':labels[k]));
    rail.replaceChildren(...buttons);
    buttons[0]?.focus({preventScroll:true});frame(time);selected=undefined;
  }
  root.onkeydown=e=>{
    if(guide.open||blocked||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.repeat){if(e.key!=='Tab')e.preventDefault();return;}
    const key=e.key.toLowerCase();
    const a=key==='c'?state.toCall?'call':'check':shortcuts[key];
    if(a && state.actions.includes(a)){e.preventDefault();move(a);}
  };
  return {update,frame,dispose:()=>{
    if(guide.open)guide.close();
    root.onkeydown=null;root.replaceChildren();
  }};
}
