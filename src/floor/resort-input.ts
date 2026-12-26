import type { Walker } from './navigation.ts';

export function bindFloorInput(canvas: HTMLCanvasElement, stick: HTMLButtonElement, walker: Walker,
  active: () => boolean, tap: (x: number, y: number, touch: boolean) => [number, number] | undefined,
  hover: (pointer?: [number,number]) => void, manualMove: () => void, approaching: () => boolean) {
  const keys = new Set<string>();
  let drag: { id: number; x: number; y: number; startX: number; startY: number; moved: number } | undefined;
  let thumb: { id: number; x: number; y: number } | undefined;
  let sx = 0, sy = 0, lookX = 0, lookY = 0, lastTap = -Infinity, tapTrot = false;
  let recenterDelay = 0;
  const used = /^(Key[WASD]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/;
  window.addEventListener('keydown', e => {
    if (!active() || e.repeat || !used.test(e.code) || (e.target instanceof Element && e.target.closest('#table-preview,#station-game,dialog'))) return;
    e.preventDefault(); keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  canvas.onpointerdown = e => {
    if (!active() || drag || e.button !== 0) return;
    canvas.focus({ preventScroll: true }); canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, startX:e.clientX, startY:e.clientY, moved: 0 };
  };
  canvas.onpointermove = e => {
    if (drag?.id !== e.pointerId) {
      if (active() && e.pointerType === 'mouse') hover([e.clientX,e.clientY]);
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const started = drag.moved >= 9;
    drag.moved += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved >= 9) {
      hover();
      lookX -= (started ? dx : e.clientX-drag.startX)*.005;
      lookY += (started ? dy : e.clientY-drag.startY)*.004;
    }
  };
  canvas.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const clicked = active() && drag.moved < 9;
    drag = undefined;
    if (clicked) {
      const target = tap(e.clientX,e.clientY,e.pointerType === 'touch');
      if (target) { walker.target=target; tapTrot=e.timeStamp-lastTap<400; lastTap=e.timeStamp; }
    }
  };
  canvas.onlostpointercapture = () => { drag = undefined; };
  canvas.onpointerleave = () => hover();
  canvas.onpointercancel = () => { drag=undefined; hover(); };
  stick.onpointerdown = e => {
    if (!active() || thumb) return;
    stick.setPointerCapture(e.pointerId);
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  stick.onpointermove = e => {
    if (thumb?.id !== e.pointerId) return;
    const dx = (e.clientX - thumb.x) / 29, dy = (e.clientY - thumb.y) / 29;
    const length = Math.max(1, Math.hypot(dx, dy));
    sx = dx / length; sy = -dy / length;
    stick.style.setProperty('--thumb-x', sx * 22 + 'px'); stick.style.setProperty('--thumb-y', -sy * 22 + 'px');
  };
  function releaseThumb() {
    thumb = undefined; sx = sy = 0;
    stick.style.removeProperty('--thumb-x'); stick.style.removeProperty('--thumb-y');
  }
  stick.onlostpointercapture = releaseThumb;
  function reset() {
    hover(); keys.clear(); releaseThumb();
    drag=undefined; lookX=lookY=recenterDelay=0;
    tapTrot=false; lastTap=-Infinity;
    if (!approaching()) walker.target=undefined;
  }
  window.addEventListener('blur', reset);
  const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b));
  return { reset, step(dt: number, seatedLook?: (yaw: number, pitch: number) => void, autoTrot=false) {
    const horizontal = lookX + axis('ArrowLeft','ArrowRight') * 1.7 * dt;
    const vertical = lookY + axis('ArrowDown','ArrowUp') * 0.9 * dt;
    lookX = lookY = 0;
    if (seatedLook) { seatedLook(horizontal,vertical); return; }
    const right = sx + axis('KeyD','KeyA'), forward = sy + axis('KeyW','KeyS');
    if (right || forward) manualMove();
    recenterDelay = horizontal || vertical ? 0.8 : Math.max(0,recenterDelay - dt);
    if (walker.target && walker.speed > 0 && recenterDelay === 0) {
      const offset = walker.facing + Math.PI - walker.yaw;
      walker.look(Math.atan2(Math.sin(offset),Math.cos(offset)) * (1-Math.exp(-2*dt)),0);
    }
    walker.look(horizontal,vertical);
    walker.step(right, forward,
      keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(walker.target && tapTrot), dt, autoTrot);
  } };
}
