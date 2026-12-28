import { Box3, LoopOnce, Matrix4, Quaternion, Raycaster, Vector2, Vector3,
  type AnimationAction, type Object3D, type PerspectiveCamera } from 'three';
import { bindTablePreview } from './table-preview.ts';
import type { Walker } from './navigation.ts';
import { pathLength, type Point } from './seat-path.ts';
import {guestPaths,returnToPit,velvetSign,type GuestSource} from './velvet.ts';

export interface Station {
  id: string;
  label: string;
  zone?: string;
  kind: 'table' | 'cabinet' | 'terminal' | 'booth' | 'spring' | 'rail' | 'counter';
  visit?: () => void;
  visitLabel?: string;
  bounds: [number,number,number,number,number,number];
  target: [number,number,number];
  dealer?: [number,number];
  seats: {position: Point; yaw: number; exit: Point}[];
}
type Choice = {station: Station; index: number};
const bankZones: Record<string,string> = {
  'Yuzu Fever':'Yuzu Fever Steppers', 'Watermelon Sevens':'Video Slots', 'Lily Pad Link':'Lily Pad Link Progressives',
  'Grand Capybara':'Grand Capybara Mega-Jackpot', 'Video Poker':'Video Poker', 'Electronic Tables':'Electronic Table Games',
  'VIP Video Slot':'Hot Spring VIP Lounge',
};
export const stationZone = (station: Station) => station.zone ?? bankZones[station.label];
type Phase = 'roaming' | 'approaching' | 'sitting' | 'seated';
const smooth = (v: number) => v*v*(3-2*v);
const clamp = (x: number,n: number) => Math.min(n,Math.max(-n,x));

export function resortSeating(stations: Station[], walker: Walker, floor: Object3D, player: Object3D,
  canvas: HTMLCanvasElement, camera: PerspectiveCamera, sit: AnimationAction,
  live: {seat(s?:Station,index?:number,request?:string):boolean;title(s:Station):string;posted(s:Station):unknown}, highlight: (bounds?: number[], position?: Point, yaw?: number) => void, soak?: AnimationAction, guest?:GuestSource) {
  const prompt=document.getElementById('sit-prompt')!, leave=document.getElementById('leave-seat')!, stick=document.getElementById('stick')!;
  const preview = bindTablePreview();
  const ray=new Raycaster(), screen=new Vector2(), p=new Vector3();
  const bounds=stations.map(station=>new Box3(new Vector3().fromArray(station.bounds),new Vector3().fromArray(station.bounds,3)).expandByScalar(.001));
  const origin=new Vector3(), startAngle=new Quaternion(), eye=new Vector3(), target=new Vector3();
  const up=new Vector3(0,1,0), baseAngle=new Quaternion(), lookMatrix=new Matrix4();
  let request:string|undefined, longWalk=false;
  let selected: Choice | undefined, hovered: Choice | undefined, nearby: Choice | undefined;
  let phase: Phase='roaming', path: Point[] = [], pointer: Point | undefined;
  const paths=guestPaths(walker,guest,()=>phase==='approaching'?selected?.station.id:undefined);
  const sign=guest && velvetSign(walker,guest);
  let time=0, look=0, playerY=0, cursorDirty=false, refresh=0;
  let entryYaw=0, entryPitch=0, entryFacing=0, action=sit;
  for (const clip of soak ? [sit,soak] : [sit]) {
    clip.setLoop(LoopOnce,1); clip.clampWhenFinished=true;
  }
  const position = (): Point => [walker.x,walker.z];
  function closest(station: Station, x=walker.x, z=walker.z) {
    return station.seats.reduce((best,seat,i) => {
      const other=station.seats[best]!;
      return Math.hypot(x-seat.exit[0],z-seat.exit[1]) < Math.hypot(x-other.exit[0],z-other.exit[1]) ? i : best;
    },0);
  }
  function pick(x: number,y: number): Choice | undefined {
    screen.set(2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight);
    ray.setFromCamera(screen,camera);
    // The nearest rendered triangle decides occlusion, including other games and the avatar.
    const hit=ray.intersectObjects([floor,player],true).find(h=>h.object.visible);
    if (!hit || player.getObjectById(hit.object.id)) return;
    for (let j=0;j<stations.length;j++) {
      const station=stations[j]!;
      if (bounds[j]!.containsPoint(hit.point)) return {station,index:station.kind==='booth'?closest(station,hit.point.x,hit.point.z):closest(station)};
      if (station.kind==='booth' || station.kind==='rail' || station.kind==='counter' || station.kind==='spring' || hit.point.y < .03 || hit.point.y > 1.115) continue;
      for (const [index,seat] of station.seats.entries()) {
        const dx=hit.point.x-seat.position[0], dz=hit.point.z-seat.position[1];
        const u=dx*Math.cos(seat.yaw)-dz*Math.sin(seat.yaw), v=dx*Math.sin(seat.yaw)+dz*Math.cos(seat.yaw);
        const cushion=hit.point.y >= .47 && hit.point.y <= .635 && (u/.326)**2+(v/.306)**2 <= 1;
        const back=station.kind==='table' && hit.point.y>=.79 && Math.abs(u)<=.32 && v>=-.39 && v<=-.25;
        const pedestal=hit.point.y<=.475 && u*u+v*v <= (hit.point.y<.09 ? .31 : .098)**2;
        if (cushion || back || pedestal) return {station,index};
      }
    }
  }
  function setHover(choice?: Choice) {
    if(choice && !paths.canVisit(choice.station.id))choice=undefined;
    if (hovered?.station===choice?.station && hovered?.index===choice?.index) return;
    hovered=choice;
    const seat=choice?.station.seats[choice.index];
    highlight(choice?.station.bounds,seat?.position,seat?.yaw);
    canvas.style.cursor=choice?'pointer':'';
  }
  function clearPrompt() { nearby=undefined; prompt.hidden=true; sign?.clear(); }
  function clearPointer() { pointer=undefined; setHover(); }
  // A trip from a chair starts at its aisle exit, just as stand() does. Plan
  // without moving so browsing the Directory never discards the current seat.
  function approach(station: Station,program?:string) {
    const from=selected && phase!=='approaching' ? selected.station.seats[selected.index]!.exit : position();
    const choices=station.seats.map(({exit},index)=>({exit,index,d:Math.hypot(from[0]-exit[0],from[1]-exit[1])}));
    for (const {exit,index} of choices.sort((a,b)=>a.d-b.d)) {
      const route=paths.route(from,exit,station.id,program);
      if (route) return {from,route,choice:{station,index}};
    }
  }
  function select(choice: Choice, profileId?:string, route=paths.route(position(),choice.station.seats[choice.index]!.exit,choice.station.id,profileId)) {
    if (!route || !paths.canVisit(choice.station.id,profileId)) return false;
    longWalk=!!(profileId || choice.station.visit) && pathLength([position(),...route])>=8;
    request=profileId; selected=choice; phase='approaching'; path=route; walker.target=path.shift();
    clearPrompt(); clearPointer(); return true;
  }
  function reset() {
    preview.seat(); live.seat(); request=undefined;
    phase='roaming'; selected=undefined; time=look=playerY=0; path=[]; walker.target=undefined;
    walker.speed=0; action.stop(); action=sit; player.visible=true;
    leave.hidden=true; stick.hidden=false; clearPointer(); clearPrompt();
  }
  function stand() {
    if (selected && phase!=='approaching') {
      [walker.x,walker.z]=selected.station.seats[selected.index]!.exit;
      if (selected.station.kind==='spring') {
        walker.yaw=entryYaw; walker.pitch=entryPitch; walker.facing=entryFacing;
      } else { walker.yaw=walker.facing+Math.PI; walker.pitch=.18; }
    }
    reset(); canvas.focus({preventScroll:true});
  }
  function beginSit() {
    const station=selected!.station, seat=station.seats[selected!.index]!;
    phase='sitting'; walker.speed=0; time=look=0;
    origin.copy(camera.position); startAngle.copy(camera.quaternion);
    const s=Math.sin(seat.yaw), c=Math.cos(seat.yaw);
    eye.set(seat.position[0]+s*.15,station.kind==='booth'?1.60:1.64,seat.position[1]+c*.15);
    target.fromArray(station.target);
    if ((station.kind==='cabinet'||station.kind==='terminal') && live.posted(station)) {
      eye.set(seat.position[0]-s*.78,1.80,seat.position[1]-c*.78);
      target.y=1.35;
    }
    if(station.id==='big-six') {
      eye.set(-4.75,2.15,21.1);target.set(-4.75,1.93,17.11);
    }
    if(station.kind==='table' && live.posted(station)){
      target.set(.78*station.target[0]+.22*seat.position[0],.82,.78*station.target[2]+.22*seat.position[1]);
      if(station.label==='Roulette'){
        eye.set(seat.position[0]-.55*s,1.71,seat.position[1]-.55*c);
        target.set(station.target[0]-.55,.84,station.target[2]);
      }
    }else if(station.dealer){
      // Keep the felt in view while bringing the working paws above the near rail.
      target.sub(eye).normalize().lerp(p.set(station.dealer[0],1.42,station.dealer[1]).sub(eye).normalize(),.32).add(eye);
    }
    if (station.kind==='spring') {
      entryYaw=walker.yaw; entryPitch=walker.pitch; entryFacing=walker.facing;
      const water=target.y;
      // Frame the muzzle from just above the rim, offset to retain both eyes and the profile.
      eye.set(seat.position[0]+1.36*s+.82*c,water+.57,seat.position[1]+1.36*c-.82*s);
      target.set(seat.position[0]+.12*s,water+.10,seat.position[1]+.12*c);
    }
    baseAngle.setFromRotationMatrix(lookMatrix.lookAt(eye,target,up));
    action=station.kind==='spring' && soak ? soak : sit;
    if(station.kind!=='rail')action.reset().play(); leave.hidden=false; stick.hidden=true; canvas.focus({preventScroll:true});
  }
  return {
    get stationId() {return phase==='seated'?selected?.station.id:undefined;},
    get approaching() { return phase==='approaching'; },
    get autoTrot() { return phase==='approaching' && longWalk; },
    get playerY() { return playerY; },
    get seatZone() {
      if(phase==='seated' && selected)return stationZone(selected.station);
    },
    get soaking() { return phase==='seated' && selected?.station.kind==='spring'; },
    get mounted() { return phase==='seated' || phase==='sitting'; },
    get info() { return {seatPhase:phase,station:selected?.station.id??null,seatIndex:selected?.index??null,
      hoveredStation:hovered?.station.id??null,sitTime:action.time,sitClip:selected?.station.kind!=='rail'&&(action.isRunning()||phase==='seated')?action.getClip().name:null}; },
    canVisit:paths.canVisit,
    routeTo(station: Station,program?:string) {
      const trip=approach(station,program);
      return trip && [trip.from,...trip.route];
    },
    go(station: Station, program?: string) {
      const trip=approach(station,program);
      if (!trip) return false;
      if(phase!=='roaming')stand();
      return select(trip.choice,program,trip.route);
    },
    reset, stand, clearPrompt, previewShortcut: preview.shortcut,
    pointer(at?: Point) { pointer=at; cursorDirty=true; if (!at) setHover(); },
    tap(x: number,y: number) {
      if (phase==='sitting'||phase==='seated') return true;
      const choice=pick(x,y);
      if(choice && !paths.canVisit(choice.station.id)){
        if(phase==='approaching')reset();
        sign?.deny();return true;
      }
      return choice ? select(choice) : false;
    },
    usePrompt() { return nearby && select(nearby); },
    cancelApproach() { if (phase==='approaching') reset(); },
    look(delta: number) { if (phase==='seated' && selected?.station.kind==='table') look=clamp(look+delta,Math.PI/3); },
    updateTargets(dt: number, moved: boolean) {
      if (phase!=='roaming') return;
      if(hovered && !paths.canVisit(hovered.station.id))setHover();
      refresh-=dt;
      if (moved) cursorDirty=true;
      if (pointer && cursorDirty && refresh<=0) {
        setHover(pick(...pointer)); cursorDirty=false; refresh=.1;
      }
      let nearest=1.5;
      nearby=undefined;
      for (const station of stations) for (const [index,seat] of station.seats.entries()) {
        const approach=station.kind==='spring' ? seat.exit : seat.position;
        const d=Math.hypot(walker.x-approach[0],walker.z-approach[1]);
        if (d>nearest || !paths.canVisit(station.id) || !paths.clear(position(),seat.exit)) continue;
        p.set(seat.position[0],1.1,seat.position[1]).project(camera);
        if (!station.visit && (p.z < -1 || p.z>1 || Math.abs(p.x)>.94 || Math.abs(p.y)>.90)) continue;
        nearby={station,index}; nearest=d;
      }
      if(sign?.update(dt) && !nearby)nearby={station:returnToPit,index:0};
      prompt.hidden=!nearby;
      if (nearby) {
        const seat=nearby.station.seats[nearby.index]!;
        p.set(seat.position[0],1.1,seat.position[1]).project(camera);
        const text=nearby.station.visit ? nearby.station.visitLabel??'Cash out · '+nearby.station.label :
          (nearby.station.kind==='spring'?'Soak in ':nearby.station.kind==='rail'?'Play at ':'Sit at ')+live.title(nearby.station);
        if (nearby.station.visit) p.set(0,-.38,0);
        if (prompt.textContent!==text) prompt.textContent=text;
        prompt.style.left=(p.x+1)*50+'%'; prompt.style.top=(1-p.y)*50+'%';
      }
    },
    step(dt: number,reduced: boolean) {
      if(selected && (phase!=='seated'||selected.station.kind==='spring') && !paths.canVisit(selected.station.id,request)){
        stand();sign?.deny();return;
      }
      if (phase==='approaching' && !walker.target) {
        const {station, index}=selected!, seat=station.seats[index]!;
        if (path.length) walker.target=path.shift();
        else if (Math.hypot(walker.x-seat.exit[0],walker.z-seat.exit[1])>=.04) reset();
        else if (station.visit) {
          reset(); walker.facing=seat.yaw; walker.yaw=seat.yaw+Math.PI; walker.pitch=.12;
          station.visit();
        } else beginSit();
      }
      if (phase!=='sitting' && phase!=='seated') return;
      const seat=selected!.station.seats[selected!.index]!;
      time+=dt;
      const slide=smooth(Math.min(1,time/.36));
      const spring=selected!.station.kind==='spring';
      if (spring) playerY=(selected!.station.target[1]-1.43)*slide;
      if (selected!.station.kind==='booth') playerY=-.04*slide;
      walker.x=seat.exit[0]+(seat.position[0]-seat.exit[0])*slide;
      walker.z=seat.exit[1]+(seat.position[1]-seat.exit[1])*slide;
      walker.facing+=Math.atan2(Math.sin(seat.yaw-walker.facing),Math.cos(seat.yaw-walker.facing))*Math.min(1,dt*14);
      const travel = reduced ? Number(time>=.6) : smooth(Math.max(0,Math.min(1,(time-.6)/.6)));
      const dolly = phase==='seated' ? 1 : travel;
      camera.position.lerpVectors(origin,eye,dolly);
      camera.quaternion.slerpQuaternions(startAngle,baseAngle,dolly);
      if (dolly===1) {
        if (phase !== 'seated') {
          const inPlay=live.seat(selected!.station,selected!.index,request);
          preview.seat(inPlay?undefined:selected!.station);
        }
        phase='seated'; camera.rotateOnWorldAxis(up,look);
        if (!reduced && selected!.station.kind==='table') camera.position.y+=.006*Math.sin((time-1.2)*1.8);
      }
      player.visible=spring || camera.position.distanceToSquared(eye)>.55**2;
    },
  };
}
