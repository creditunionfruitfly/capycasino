import {bookBoard,kenoBoard,type BookProgram} from '../games/ticket-board.ts';

export function bindTicketControls(host:HTMLElement,id:string,seed:string,ticks:()=>number) {
  const isKeno=id==='keno';
  const output=document.createElement('output'),choose=document.createElement('button');
  choose.type='button'; choose.textContent=isKeno?'Mark numbers':'Choose entrant';
  host.replaceChildren(choose,output);
  const dialog=document.createElement('dialog'), heading=document.createElement('h2');
  heading.textContent=isKeno?'Keno ticket':'Posted odds';
  const choices=document.createElement('div'),done=document.createElement('button');
  choices.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(44px,1fr));gap:4px;max-height:55vh;overflow:auto';
  done.textContent='Done';done.type='button';done.onclick=()=>dialog.close();
  dialog.setAttribute('aria-label',heading.textContent);dialog.append(heading,choices,done);host.append(dialog);
  let selected:string[]=[];
  function update(){
    if(isKeno){
      const board=kenoBoard(seed,ticks());
      output.textContent=(selected.length?selected.join(' · ')+' · ':'')+'Draw '+(board.event+1);
    }else{
      const board=bookBoard(seed,id as BookProgram,ticks());
      const entry=board.markets.find(m=>m.name===selected[0] && m.quote===selected[1] && m.open);
      if(!entry)selected=[];
      output.textContent=[entry?.name,'Event '+board.event,...board.visible].filter(Boolean).join(' · ');
    }
  }
  function button(label:string,pressed:boolean,fn:()=>void){
    const b=document.createElement('button'); b.type='button';b.textContent=label;
    b.setAttribute('aria-pressed',String(pressed));b.onclick=fn;return b;
  }
  function rebuild(){
    if(isKeno){
      choices.replaceChildren(...Array.from({length:80},(_,i)=>{
        const num=String(i+1),marked=selected.includes(num);
        const b=button(num,marked,()=>{
          selected=marked?selected.filter(v=>v!==num):[...selected,num];
          rebuild(); (choices.children[i] as HTMLElement)?.focus();update();
        });
        b.disabled=!marked && selected.length===10;return b;
      }));
    }else{
      const board=bookBoard(seed,id as BookProgram,ticks());
      choices.replaceChildren(...board.markets.map(m=>{
        const b=button(m.name+' · '+(m.open?(m.numerator/m.denominator).toFixed(4)+'× gross':'closed'),selected[1]===m.quote&&selected[0]===m.name,()=>{
          selected=[m.name,m.quote];dialog.close();update();
        });b.disabled=!m.open;return b;
      }));
    }
  }
  dialog.addEventListener('close',()=>choose.focus());
  choose.onclick=()=>{update();rebuild();dialog.showModal();};
  update();
  return {update,get selection(){return [...selected];},get bet(){
    return isKeno?'1–10 spots':bookBoard(seed,id as BookProgram,ticks()).live?'In-play':'Pre-event';
  },destroy(){if(dialog.open)dialog.close();host.replaceChildren();}};
}
