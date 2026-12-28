import script from '../../data/enforcers.json' with {type:'json'};
import menu from '../../data/ledger.json' with {type:'json'};
import cfg from '../../data/debt.json' with {type:'json'};
import economy from '../../data/economy.json' with {type:'json'};
import cast from '../../data/cast.json' with {type:'json'};
import {PlayClock} from '../core/clock.ts';
import {pokerFaceFor} from './collection.ts';
import type {RunSession} from '../main.ts';
import type {ResortAudio} from '../floor/resort-audio-controls.ts';
import {atDesk,bars,price,serve,type Service,type Site} from './counter.ts';
import {overdueAt,spotCents,tier,vigCents} from './ledger.ts';
import {cheeseBooth,ticksToCitrus,vipAllowed,vipNotice} from './vip.ts';
import {cash,countdown,parsePayment} from './format.ts';
import './notebook.css';

const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text='')=>{
  const el=document.createElement(tag);el.textContent=text;return el;
};
function button(label:string,doIt:()=>void,disabled=false){
  const el=node('button',label);el.type='button';el.onclick=doIt;el.disabled=disabled;return el;
}
function pair(label:string,value:string){
  const row=node('div');
  row.append(node('span',label),node('strong',value));return row;
}
type Destination=Site|'public-spring';
type Hooks={pause:()=>void;resume:()=>void;visit:(site:Destination)=>boolean;available:()=>boolean};

export function notebook(session:RunSession,audio:ResortAudio|undefined,ui:Hooks){
  const toggle=button('',()=>{if(ui.available())show();});
  const debt=node('strong'),nerve=node('span');
  toggle.append(debt,nerve);
  toggle.id='debt-tab';toggle.hidden=true;
  toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-controls','black-book');
  document.getElementById('floor-directory-button')!.after(toggle);
  const dialog=node('dialog'),title=node('h2'),cover=node('section'),paper=node('section');
  const line=node('p'),head=node('header'),flag=node('span'),back=button('Close',()=>{if(!saving)dialog.close();});
  dialog.id='black-book';title.id='book-title';dialog.setAttribute('aria-labelledby',title.id);
  line.id='book-line';line.setAttribute('role','status');
  cover.className='book-cover';paper.className='book-page';
  head.append(title,flag,back);
  const spread=node('div');spread.className='book-spread';spread.append(cover,paper);
  dialog.append(head,line,spread);
  document.getElementById('resort')!.append(dialog);
  let site:Site|undefined,refresh:(()=>void)|undefined,saving=false,envelope=-1;
  let tick=-1,lastBook:unknown,lastNerve=-1,lastOwed=-1,focus:HTMLElement|undefined;
  function label(text:string,voice?:string){
    line.textContent=text;
    if(voice)audio?.playVoice(voice,text);
  }
  function frame(elapsed:number,reduced:boolean){
    const {ledger:b,ticks}=session.current.data;
    toggle.hidden=!b;
    if(!b)return;
    const second=Math.floor(ticks/PlayClock.hz);
    if(b!==lastBook||tick!==second||lastNerve!==b.nerve||lastOwed!==b.owed){
      tick=second;lastBook=b;lastNerve=b.nerve;lastOwed=b.owed;
      const due=b.order&&b.order.due<=ticks;
      debt.textContent=b.unread?'VIP invitation':due?'Enforcer here':b.owed?'Debt '+cash(b.owed,false):'Ledger';
      nerve.textContent='Nerve '+b.nerve+(b.order&&!due?' · '+countdown(b.order.due-ticks):'');
      toggle.dataset.alert=due?'due':b.order?'red':b.unread?'invite':'';
      toggle.setAttribute('aria-label','Black ledger · Debt '+cash(b.owed)+' · '+nerve.textContent+(b.unread?' · VIP invitation':''));
    }
    if(envelope>=0){
      envelope+=elapsed;
      if(!reduced && envelope<50)return {phase:'envelope',elapsed:envelope} as const;
      envelope=-1;dialog.classList.remove('sliding');
    }
  }
  function show(where?:Site,returnToCage?:()=>void){
    if(!session.current.data.ledger||dialog.open||saving||session.current.ended)return;
    focus=where?undefined:toggle;site=where;refresh=returnToCage;
    ui.pause();draw();
    const g=session.current.data,b=g.ledger!;
    const invited=b.unread&&!where;
    const greeting=g.ticks<b.spotAt?script.cheese.wait:script.cheese.greeting;
    const message=invited?script.cheese.invitation:
      where?.startsWith('booth-')?atDesk(g,where,session.rope)?greeting:script.cheese.leaving:
      where?.startsWith('cashier-')?'Pay any part of your balance. It comes off both cash and debt.':
      where?'Pay in CB$ or use your comp credit. One of each bar item fits in your pockets.':
      b.order?'The Big Cheese has sent someone. Clear your account at the cage or his booth.':
      b.entries.length&&!b.owed?script.cheese.clear:'Time stands still while the book is open.';
    dialog.showModal();back.focus({preventScroll:true});dialog.scrollTop=0;
    label(message,invited?'primrose':where?.startsWith('booth-')?'the-big-cheese':undefined);
    if(invited)void session.ledger(next=>serve(next,undefined,{kind:'read'}));
  }
  async function post(action:Service){
    if(saving||!dialog.open)return;
    const before=session.current.data.balanceCents;
    const who=site;
    saving=back.disabled=true;
    spread.inert=true;
    const ok=await session.ledger(next=>serve(next,who,action,session.rope));
    saving=back.disabled=false;
    spread.inert=false;
    if(!ok){
      label(document.getElementById('save-notice')?.textContent||'Nothing changed. Check the amount, balance and booth.');return;
    }
    const g=session.current.data,b=g.ledger!;
    const booth=who?.startsWith('booth-');
    const phrase=action.kind==='spot'?script.cheese.spot:action.kind==='order'?script.counters[action.item]:
      booth?b.owed?script.cheese.repay:script.cheese.clear:b.owed?script.counters.paid:script.counters.clear;
    draw();audio?.playInteraction('chip');
    label(phrase,booth?'the-big-cheese':undefined);
    const delta=g.balanceCents-before;
    if(delta)line.append(node('b',(delta>0?' +':' −')+cash(Math.abs(delta))));
    if(action.kind==='spot'){envelope=0;dialog.classList.add('sliding');}
    dialog.scrollTop=0;back.focus({preventScroll:true});
  }
  function travel(id:Destination){
    if(saving)return;
    if(ui.visit(id)){focus=undefined;dialog.close();}
    else label('There’s no clear path from here. Step into the aisle and try again.');
  }
  function draw(){
    const g=session.current.data,b=g.ledger!,now=g.ticks,level=tier(b,now);
    const booth=cheeseBooth(now),key=booth&&`booth-${booth}` as const;
    const open=key&&atDesk(g,key,session.rope);
    const here=site&&atDesk(g,site,session.rope);
    const lender=site?.startsWith('booth-');
    const shop=site==='citrus-bar'||site==='grazing-garden'?site:undefined;
    title.textContent=shop?menu.sites[shop].label:lender?'The Big Cheese':site?'Repay at the cage':'The black ledger';
    flag.textContent='№ '+String(g.runNumber).padStart(3,'0');
    const caption=node('p',level?'In the red · Tier '+level:b.owed?'On account':'In good standing');
    caption.className='book-stamp';caption.dataset.tier=String(level);
    cover.replaceChildren(caption,node('small','Outstanding debt'),node('h3',cash(b.owed)),
      pair('Cash',cash(g.balanceCents)),pair('Nerve',b.nerve+' / 100'));
    // Keep the next visit and truce visible on a short landscape screen.
    if(b.order)cover.append(pair('Enforcer',b.order.due<=now?'Due now':countdown(b.order.due-now)));
    for(const [actor,until] of Object.entries(b.rest)){
      if(until<=now)continue;
      const name=cast.cast.find(c=>c.id===actor)?.displayName;
      if(name)cover.append(pair(name+' off duty',countdown(until-now)));
    }
    if(b.wins)cover.append(pair('Poker Face',Math.round(100*pokerFaceFor(b))+'%'));
    cover.append(pair('Next spot',b.spotAt<=now?'Ready':countdown(b.spotAt-now)),
      pair('Next juice',b.interestAt===undefined?'—':countdown(b.interestAt-now)),
      pair('Poker losses',g.consecutiveLosses+' / '+cfg.killScreen.straightLosses),
      pair('Comp credit',cash(b.compCents)),pair('VIP',b.invited?'Invited':vipAllowed(g)?'Admitted':'Behind the rope'));
    if(!b.order&&b.owed)cover.append(pair('Overdue in',countdown(overdueAt(b)-now)));
    const stock=b.items.map(k=>menu.bar[k].name);
    cover.append(node('p',stock.length?stock.join(' · '):'Pockets empty'));
    if(!vipAllowed(g))cover.append(node('p',vipNotice));
    paper.replaceChildren();
    if(shop){
      const items=site==='grazing-garden'?['plate'] as const:bars;
      for(const item of items){
        const plate=item==='plate',cost=price(item),owned=plate?b.nerve>=100:b.items.includes(item);
        const name=plate?'Garden plate':menu.bar[item].name;
        const row=node('article');
        row.append(node('h3',name),node('p',plate?'Restore '+economy.plateNerve+' Nerve.':menu.bar[item].help),
          button(owned?plate?'Nerve full':'In pocket':cash(cost),()=>void post({kind:'order',item,comp:false}),owned||g.balanceCents<cost),
          button('Use comps',()=>void post({kind:'order',item,comp:true}),owned||!session.current.compsAvailable||b.compCents<cost));
        paper.append(row);
      }
      if(!session.current.compsAvailable)paper.append(node('p','Primrose pauses comps at Heat 50.'));
      return;
    }
    if(lender&&here){
      paper.append(node('h3','The envelope'),node('p',script.cheese.offer),
        node('p','Up front vig '+cash(vigCents)+'. Every hour adds '+100*cfg.juice.rate+'% to what’s unpaid.'),
        button(now>=b.spotAt?'Borrow '+cash(spotCents):'Next spot in '+countdown(b.spotAt-now),
          ()=>void post({kind:'spot'}),now<b.spotAt));
    }
    if(site&&here&&b.owed){
      const max=Math.min(g.balanceCents,b.owed);
      const form=node('form'),amount=node('input'),submit=node('button','Pay');
      amount.placeholder='CB$ 0.00';amount.inputMode='decimal';amount.required=true;amount.autocomplete='off';
      amount.setAttribute('aria-label','Repayment in CB$');submit.disabled=!max;
      form.append(amount,button('Max',()=>{amount.value=(max/100).toFixed(2);},!max),submit);
      form.onsubmit=e=>{
        e.preventDefault();
        const cents=parsePayment(amount.value);
        if(!cents||cents>max){label('Enter a payment up to '+cash(max)+' with at most two decimal places.');return;}
        void post({kind:'pay',cents});
      };
      paper.append(node('h3','Pay the ledger'),form);
    }
    if(!site||!here){
      paper.append(node('h3','Where to go'));
      if(!booth)paper.append(node('p',script.cheese.leaving));
      else if(!open)paper.append(node('p',script.cheese.locked));
      if(booth!=='citrus')paper.append(node('p','Citrus return in '+countdown(ticksToCitrus(now))+' of play.'));
      paper.append(button('Big Cheese · '+(booth==='vip'?'VIP':booth?'Citrus':'In transit'),()=>key&&travel(key),!open),
        button('Public cage',()=>travel('cashier-main')),button('Citrus Bar',()=>travel('citrus-bar')),
        button('Grazing Garden',()=>travel('grazing-garden')),
        button('Public spring',()=>travel('public-spring')));
      if(b.nerve<100)paper.append(node('p','A free soak restores '+economy.onsenNervePerMinute+' Nerve per minute.'));
    }
    const history=node('div');history.className='book-history';
    for(const entry of b.entries.slice().reverse()){
      const name=entry.kind==='spot'?'Spot + vig':entry.kind==='repay'?'Payment':entry.kind==='juice'?'Juice':'Opening';
      const row=pair(countdown(entry.tick)+' · '+name,cash(entry.cents));
      if(entry.kind==='spot')row.append(node('small',cash(spotCents)+' + '+cash(vigCents)+' vig'));
      history.append(row);
    }
    paper.append(node('h3','Account activity'),b.entries.length?history:node('p','No entries yet.'),
      node('p','Collections start at '+cash(cfg.inTheRed.owedAtLeast*100)+' or after three unpaid hours. Paying in full clears the account.'));
  }
  dialog.oncancel=e=>{if(saving)e.preventDefault();};
  dialog.onclose=()=>{
    audio?.stopVoice();envelope=-1;dialog.classList.remove('sliding');
    refresh?.();ui.resume();focus?.focus({preventScroll:true});
  };
  return {show,frame,get open(){return dialog.open;}};
}
