import { buttons,touch } from './guide.ts';
import type { Intent } from './round.ts';
import type { Shift } from './shift.ts';

const keys:Record<string,Intent>={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Space:'act'};

export function bindWorkshopInput(canvas:HTMLCanvasElement,bar:HTMLElement,shift:Shift,
  active:()=>boolean,paint:()=>void,quiet:()=>void) {
  const controller=new AbortController(),options={signal:controller.signal};
  const held=new Set<Intent>(),taps=new Set<Intent>();
  let finger:{id:number;target:Element;input:Intent}|undefined;
  let order=shift.order;
  function cancel(){
    held.clear();taps.clear();
    if(finger){
      const {target,id}=finger;
      finger=undefined;
      if(target.hasPointerCapture(id))target.releasePointerCapture(id);
    }
    shift.order.input('cancel');
    quiet();
  }
  function direction(){
    const down=(id:Intent)=>Number(held.has(id)||taps.has(id));
    const d={x:down('right')-down('left'),y:down('down')-down('up')};
    taps.clear();return d;
  }
  function start(intent:Intent){
    if(!active())return;
    held.add(intent);taps.add(intent);
    shift.order.input(intent);
    paint();
  }
  function release(intent:Intent){
    held.delete(intent);
    if(active()&&(intent==='act'||typeof intent==='object'&&'gesture' in intent)){
      shift.order.input('release');paint();
    }
  }
  function point(event:PointerEvent){
    const rect=canvas.getBoundingClientRect();
    return {x:960*(event.clientX-rect.left)/rect.width,y:384*(event.clientY-rect.top)/rect.height};
  }
  function down(event:PointerEvent){
    if(!active()||finger||event.button!==0||!event.isPrimary)return;
    const target=event.target as HTMLElement;
    const {x,y}=point(event);
    const input=target===canvas?touch(shift.order,x,y):buttons(shift.order)[Number(target.dataset.action)]?.input;
    if(!input)return;
    event.preventDefault();
    target.setPointerCapture(event.pointerId);
    finger={id:event.pointerId,target,input};
    canvas.focus({preventScroll:true});start(input);
  }
  for(const el of [canvas,bar]){
    el.addEventListener('pointerdown',down,options);
    el.addEventListener('pointerup',e=>{
      if(e.pointerId!==finger?.id)return;
      const {input}=finger;
      finger=undefined;release(input);
    },options);
    for(const type of ['lostpointercapture','pointercancel'] as const)el.addEventListener(type,e=>{
      if(finger?.id===(e as PointerEvent).pointerId)cancel();
    },options);
  }
  canvas.addEventListener('pointermove',event=>{
    if(!active()||event.pointerId!==finger?.id||shift.order.id!=='mop-sweep')return;
    const moves=event.getCoalescedEvents?.()??[];
    for(const move of moves.length?moves:[event])shift.order.input({gesture:'drag',...point(move)});
    paint();
  },options);
  // Keyboard and accessibility clicks need no pointer. Do not repeat a
  // physical click, especially on the watering can's press-to-toggle path.
  bar.addEventListener('click',e=>{
    if(e.detail||!active())return;
    const b=buttons(shift.order)[Number((e.target as HTMLElement).dataset.action)];
    if(!b)return;
    start(b.input);release(b.input);
  },options);
  window.addEventListener('keydown',e=>{
    if(!active()||e.metaKey||e.ctrlKey||e.altKey)return;
    const key=keys[e.code];
    if(!key)return;
    if(e.code==='Space'&&e.target instanceof HTMLButtonElement&&!bar.contains(e.target))return;
    e.preventDefault();
    if(e.repeat||held.has(key))return;
    if(e.target instanceof HTMLButtonElement&&bar.contains(e.target)&&e.code==='Space'){
      const action=buttons(shift.order)[Number(e.target.dataset.action)]?.input;
      if(action){start(action);if(action!=='act')release(action);}
    }else start(key);
  },options);
  window.addEventListener('keyup',e=>{
    const key=keys[e.code];
    if(key&&held.has(key))release(key);
  },options);
  function sync(){
    if(order!==shift.order){cancel();order=shift.order;}
    const controls=buttons(order);
    while(bar.childElementCount>controls.length)bar.lastElementChild!.remove();
    controls.forEach(({label,name,selected},idx)=>{
      const node=bar.children[idx] as HTMLButtonElement|undefined;
      const b=node??document.createElement('button');
      if(!node){b.type='button';b.dataset.action=String(idx);bar.append(b);}
      if(label!==b.textContent)b.textContent=label;
      if(name&&name!==b.getAttribute('aria-label'))b.setAttribute('aria-label',name);
      if(selected!==undefined&&b.getAttribute('aria-pressed')!==String(selected))b.setAttribute('aria-pressed',String(selected));
    });
  }
  return {direction,sync,cancel,dispose(){cancel();controller.abort();bar.replaceChildren();}};
}
