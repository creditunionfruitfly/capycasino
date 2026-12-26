import type { Object3D, PerspectiveCamera } from 'three';
import type { Walker } from './navigation.ts';

// Frame a frozen instant of the actual floor. Keep orbit and lens settings
// separate from the player's facing, interpolated camera and route.
export function postcard(canvas:HTMLCanvasElement,camera:PerspectiveCamera,walker:Walker,
  player:Object3D,shadow:{visible:boolean},redraw:()=>void,exit:()=>void){
  const dialog=document.querySelector<HTMLDialogElement>('#postcard')!;
  const button=(id:string)=>dialog.querySelector<HTMLButtonElement>('#'+id)!;
  const lens=dialog.querySelector<HTMLInputElement>('input')!;
  const note=dialog.querySelector<HTMLElement>('[role=status]')!;
  const guest=button('postcard-guest'),save=button('postcard-save');
  const from=camera.position.clone(),rotation=camera.quaternion.clone();
  let yaw=0, tilt=0, fov=58, visible=true, refining=0, capture=false, visit=0;
  let drag:{id:number,x:number,y:number}|undefined;
  function frame(){
    const x=from.x-walker.x,z=from.z-walker.z;
    const dx=x*Math.cos(yaw)+z*Math.sin(yaw), dz=z*Math.cos(yaw)-x*Math.sin(yaw);
    const arm=walker.armFraction(dx,dz);
    camera.position.set(walker.x+arm*dx,from.y,walker.z+arm*dz);
    camera.quaternion.copy(rotation);
    camera.rotateOnWorldAxis(camera.up,yaw);
    camera.rotateX(tilt);
    camera.fov=fov*100/lens.valueAsNumber;
    camera.updateProjectionMatrix();
    lens.setAttribute('aria-valuetext',lens.value+'%');
    player.visible=shadow.visible=visible;
    guest.textContent=visible?'Hide capy':'Show capy';
    note.textContent='';
    refining=32;
    redraw();
  }
  function aim(horizontal:number,vertical:number){
    yaw+=horizontal;
    tilt=Math.min(.95,Math.max(-.95,tilt+vertical));
    frame();
  }
  function reset(){
    yaw=tilt=0; lens.value='100'; visible=true; frame();
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();
    visit++;
    drag=undefined; capture=false; refining=0;
    camera.position.copy(from); camera.quaternion.copy(rotation); camera.fov=fov;
    camera.updateProjectionMatrix();
    player.visible=shadow.visible=true;
    exit(); redraw();
  }
  dialog.oncancel=e=>{e.preventDefault();close();};
  button('postcard-close').onclick=close;
  button('postcard-reset').onclick=reset;
  guest.onclick=()=>{visible=!visible;frame();};
  lens.oninput=frame;
  dialog.onpointerdown=e=>{
    if(e.target!==dialog || drag || e.button!==0)return;
    e.preventDefault();
    guest.focus({preventScroll:true});
    dialog.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  dialog.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    aim((drag.x-e.clientX)*.006,(drag.y-e.clientY)*.004);
    drag.x=e.clientX; drag.y=e.clientY;
  };
  dialog.onlostpointercapture=()=>{drag=undefined;};
  dialog.onwheel=e=>{
    if(e.ctrlKey || e.metaKey)return;
    e.preventDefault();
    lens.valueAsNumber-=5*Math.sign(e.deltaY);
    frame();
  };
  dialog.onkeydown=e=>{
    if(e.ctrlKey || e.metaKey || e.altKey)return;
    if(e.code==='KeyP'&&!e.repeat){e.preventDefault();e.stopPropagation();close();return;}
    if(e.target===lens || !e.code.startsWith('Arrow'))return;
    e.preventDefault();
    const step=e.shiftKey ? .02 : .09;
    aim((Number(e.code==='ArrowLeft')-Number(e.code==='ArrowRight'))*step,
      (Number(e.code==='ArrowUp')-Number(e.code==='ArrowDown'))*step);
  };
  // A disabled button would lose focus and strand arrow / P keys outside the dialog.
  save.onclick=()=>{
    if(save.getAttribute('aria-disabled')==='true')return;
    save.setAttribute('aria-disabled','true'); capture=true; redraw();
  };
  return {
    open(){
      from.copy(camera.position); rotation.copy(camera.quaternion); fov=camera.fov;
      save.removeAttribute('aria-disabled');
      dialog.showModal(); guest.focus(); reset();
    },
    close,
    get refining(){return refining>0;},
    afterRender(){
      if(refining>0)refining--;
      if(!capture)return;
      capture=false;
      // Capture in this frame, before WebGL clears its default framebuffer.
      // No persistent drawing buffer or extra full-screen target is needed.
      const id=visit;
      canvas.toBlob(blob=>{
        if(id!==visit)return;
        save.removeAttribute('aria-disabled');
        if(!blob){note.textContent='Could not save. Try again.';return;}
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);
        a.download='capy-casino-postcard.png';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),10_000);
        note.textContent='PNG ready';
      },'image/png');
    },
  };
}
