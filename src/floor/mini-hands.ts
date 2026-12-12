import type {Piece} from '../games/station-types.ts';
import {artSheet,cardFace,surface} from './piece-paint.ts';

const toggle=/^(Hold|Release|Keep|Discard) (\d+)$/;
const low=/^Low (\d+) \+ (\d+) ·/;
const suits:Record<string,string>={'♣':'clubs','♦':'diamonds','♥':'hearts','♠':'spades'};
function cardName(value:string){
  const suit=suits[value.slice(-1)];
  return suit?value.slice(0,-1)+' of '+suit:value==='Back'?'Face down':value;
}

// Both the miniature faces and the 3D table consume only publicly revealed pieces.
export function miniHands(root:HTMLElement,pieces:Piece[],actions:string[],choose:(name:string)=>void,four:boolean){
  const groups=new Map<string,Piece[]>(),active=pieces.find(p=>p.label==='Acting hand')?.value.split(' ·')[0]?.toLowerCase();
  const remaining=actions.filter(a=>!toggle.test(a)&&!low.test(a));
  const settings=actions.filter(a=>low.test(a)),pair=new Set<number>();
  const confirm=document.createElement('button');confirm.textContent='Set low hand';confirm.disabled=true;
  const sheet=artSheet('court-faces');
  for(const card of pieces){
    if(card.kind!=='card')continue;
    const key=card.label.replace(/ \d+$/,'');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(card);
  }
  root.replaceChildren();
  for(const [hand,cards] of groups){
    const group=document.createElement('div');group.className='mini-hand';group.role='group';
    const label=document.createElement('small');
    label.textContent=hand.replace(/^Player hand \d+$/,'Player').replace(/^(Card|Your card)$/,'You');
    const acting=hand==='Player '+active;
    group.setAttribute('aria-label',hand+(acting?', active':''));
    if(acting){
      group.classList.add('acting');
      group.setAttribute('aria-description',pieces.find(p=>p.label==='Acting hand')!.value);
    }
    group.append(label);
    for(const [i,card] of cards.entries()){
      const index=i+1,name=cardName(card.value);
      const ctx=surface(104,144),face=ctx.canvas;face.className='station-card';face.role='img';
      face.setAttribute('aria-label',name);
      cardFace(ctx,undefined,card.value,104,144,four);
      void sheet.then(art=>cardFace(ctx,art,card.value,104,144,four)).catch(()=>{ /* Keep the rank and suit. */ });
      const action=hand==='Card'||hand==='Your card'?actions.find(a=>Number(a.match(toggle)?.[2])===index):undefined;
      const setting=hand==='Player'&&settings.length>0;
      if(!action&&!setting){group.append(face);continue;}
      const b=document.createElement('button');b.dataset.cardIndex=String(index);b.append(face);
      const verb=action?.split(' ')[0];
      b.setAttribute('aria-label',(verb??'Select for low hand')+' '+name);
      b.setAttribute('aria-pressed',String(verb==='Release'||verb==='Keep'));
      b.onclick=()=>{
        if(action){choose(action);return;}
        if(pair.has(index))pair.delete(index);
        else if(pair.size<2)pair.add(index);
        b.setAttribute('aria-pressed',String(pair.has(index)));
        const pick=settings.find(a=>{const m=a.match(low)!;return pair.has(Number(m[1]))&&pair.has(Number(m[2]));});
        confirm.textContent=pair.size===2&&!pick?'Invalid low hand':'Set low hand';
        confirm.disabled=!pick;confirm.onclick=()=>{if(pick)choose(pick);};
      };
      group.append(b);
    }
    root.append(group);
  }
  for(const message of pieces.filter(p=>p.kind==='message'&&['Game','Tournament','Citrus tea'].includes(p.label))){
    const detail=document.createElement('span');
    detail.title=message.value;
    detail.textContent=message.value.replace(/ · hand \d+$/,'');
    root.append(detail);
  }
  const result=pieces.find(p=>p.label==='Final hand'||p.label==='Table result');
  if(result){
    const winner=document.createElement('span');winner.textContent=result.value.split(' ·')[0]!;
    winner.setAttribute('aria-label',result.value);root.append(winner);
  }
  return {remaining,confirm:settings.length?confirm:undefined};
}
