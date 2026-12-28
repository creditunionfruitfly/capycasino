import heat from '../../data/heat.json' with {type:'json'};
import {director} from '../heat/director.ts';
import {heatScene} from '../heat/scene.ts';
import {bankWalk} from '../heat/banks.ts';
import {reels} from '../heat/play.ts';
import {heatReport} from '../heat/report.ts';
import {attention} from '../heat/attention.ts';
import {occupiedStations} from './occupied-stations.ts';
import {npcPresentation} from './npc-presentation.ts';
import {adapterFor,resolveProfile} from '../games/floor-catalog.ts';
import { postcard } from './postcard.ts';
import { contactShadows } from './contact-shadows.ts';
import { AnimationMixer, Color, Fog, Mesh, PerspectiveCamera, Plane,
  Quaternion, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { resortCastEnabled } from '../core/resort-cast.ts';
import { PlayerRun } from '../core/player-run.ts';
import { assetUrl } from '../core/assets.ts';
import { resortLighting } from './resort-lighting.ts';
import type { StoragePort } from '../save/store.ts';
import { LightRanker, tiers } from '../render/lights.ts';
import { createResortMaterials } from '../render/shaders/resort-material.ts';
import { soakClip, springStation, type SpringLayout } from './resort-springs.ts';
import { installCastRooms } from './cast-rooms.ts';
import { resortVapor } from './resort-vapor.ts';
import { bindFloorInput } from './resort-input.ts';
import {bindStationPlay} from './station-play.ts';
import {stationStage} from './station-stage.ts';
import {standingStations} from './standing-stations.ts';
import {programSigns} from './program-signs.ts';
import {conversations} from './conversation.ts';
import {bindGameDirectory} from './game-directory.ts';
import { bindCage, cashierStations, type Cashier } from './cage.ts';
import { bindLaborBoard } from './labor-board.ts';
import { resortSeating, type Station } from './resort-seating.ts';
import { Walker, type Layout } from './navigation.ts';
import {collections} from '../debt/encounters.ts';
import {debtScene} from '../debt/staging.ts';
import {notebook} from '../debt/notebook.ts';
import {services} from '../debt/services.ts';
import {cheeseBooth,vipAllowed,vipEnabled,vipStation} from '../debt/vip.ts';
import {inVip} from './velvet.ts';
import type { RunSession } from '../main.ts';
import { bindPlayerHud, bindWelcome } from './player-interface.ts';
import type { ResortAudio } from './resort-audio-controls.ts';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export async function mountResort(canvas: HTMLCanvasElement, tier: keyof typeof tiers, audio: ResortAudio | undefined, storage: Promise<StoragePort|undefined>, channel:string, session: RunSession, advance: (time: number) => number, setPlaying: (playing: boolean) => void, ready: () => void) {
  const query = new URLSearchParams(location.search);
  const renderer = new WebGLRenderer({ canvas, antialias: tier === 'desktop', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * tiers[tier].scale);
  const scene = new Scene();
  scene.background = new Color(0x342b2a);
  scene.fog = new Fog(0x6a5850, 34, 103);
  const camera = new PerspectiveCamera(58, 1, 0.045, 145);
  const asset = (file: string) => assetUrl('art/resort/' + file);
  const loader = new GLTFLoader();
  const [floor, avatar, layout, materials, details] = await Promise.all([
    loader.loadAsync(asset('floor.glb')), loader.loadAsync(asset('player.glb')),
    fetch(asset('layout.json')).then(async r => { if (!r.ok) throw Error('Missing layout'); return await r.json() as Layout & SpringLayout & {stations: Station[]; cashiers?: Cashier[]}; }),
    createResortMaterials(tier),
    tier==='desktop' ? Promise.resolve().then(()=>loader.loadAsync(asset('filigree.glb'))).catch(()=>undefined) : undefined,
  ]);
  const castEnabled=resortCastEnabled(query);
  let showRooms: ReturnType<typeof installCastRooms> | undefined;
  if (castEnabled && layout.castColliders) {
    const scenery=await loader.loadAsync(asset('cast-environment.glb'));
    materials.apply(floor.scene);
    materials.apply(scenery.scene);
    showRooms=installCastRooms(floor.scene,scenery.scene);
    layout.colliders.push(...layout.castColliders);
  } else materials.apply(floor.scene);
  if(details){materials.apply(details.scene);scene.add(details.scene);}
  const springs=castEnabled ? (layout.springs ?? []).map(springStation) : [];
  const vapor=castEnabled && springs.length ? resortVapor(layout,tier) : undefined;
  if (vapor) scene.add(vapor.batch);
  const staff = castEnabled ? await import('./resort-staff.ts').then(({mountStaff}) =>
    mountStaff(scene,tier,layout,materials,query.get('lookdev')==='cast')) : undefined;
  const player = avatar.scene;
  materials.apply(player);
  scene.add(floor.scene, player);
  const shadow=contactShadows(layout.stations,tier==='desktop');
  scene.add(shadow.mesh);
  const walker = new Walker(layout);
  const ranker = new LightRanker(tiers[tier].lights);
  const lights = layout.lights.map((light,id) => ({...light,id,position:new Vector3(...light.position),color:new Color(light.color)}));
  const mixer = new AnimationMixer(player);
  const walkClip = avatar.animations.find(a => a.name.endsWith('.walk'));
  const idleClip = avatar.animations.find(a => a.name.endsWith('.idle'));
  const walking = walkClip && mixer.clipAction(walkClip).play();
  const idle = idleClip && mixer.clipAction(idleClip).play();
  const sit=mixer.clipAction(avatar.animations.find(a=>a.name==='capy.player.shared.sit')!);
  const stage=stationStage(scene,tier,staff,audio,()=>session.current.data.ticks,()=>session.current.data.seed);
  const flags=query.get('flags')?.split(',')??[];
  const guest=vipEnabled(flags)?()=>session.current.data:undefined;
  const game=bindStationPlay(session,flags,stage.view,()=>audio?.playInteraction('chip'));
  const tables=[...layout.stations,...standingStations.filter(s=>game.posted(s)),...springs];
  const signs=game.enabled?programSigns(scene,tables,game.posted):undefined;
  await signs?.ready;
  const counters:Station[]=session.books?services(id=>book?.show(id)):[];
  const cashiers = cashierStations(query, (label,id) => {
    input.reset(); setPlaying(false); cameraPose(true,0); dirty=true; cage.show(label,id);
  }, layout.cashiers);
  const seating=resortSeating([...tables,...cashiers,...counters],walker,floor.scene,player,canvas,camera,sit,game,
    materials.highlight,springs.length ? mixer.clipAction(soakClip()) : undefined,guest);
  const byStation=new Map(tables.map(s=>[s.id,s]));
  const desk=session.heat;
  const stroll=desk && bankWalk(tables.filter(s=>{
    const p=s.kind==='cabinet' && game.posted(s);
    return p && reels(p);
  }));
  const traffic=game.enabled?occupiedStations(tables,session,(id,_tick,pinned)=>{
    const location=byStation.get(id);
    const profile=pinned?resolveProfile(pinned):location&&game.posted(location);
    const adapter=profile&&game.open(profile)&&adapterFor(profile);
    return profile&&adapter?{profile,adapter}:undefined;
  },!!desk):undefined;
  const npcPieces=traffic?npcPresentation(scene,tier,tables,!!desk):undefined;
  const fourColor=element<HTMLInputElement>('four-color-deck');
  const clockPreference = matchMedia('(prefers-reduced-motion:reduce)');
  const reduce = element<HTMLInputElement>('reduce-motion');
  reduce.checked = clockPreference.matches;
  clockPreference.onchange = e => { reduce.checked = e.matches; };
  const guide = element<HTMLDialogElement>('guide');
  const labor = bindLaborBoard(session,audio,reduce,on=>setPlaying(on&&!contextLost&&rotate.hidden===true)), laborButton = element<HTMLButtonElement>('floor-labor');
  const arrival = element('arrival'), hud = element('floor-hud'), enter = element<HTMLButtonElement>('enter');
  const rotate = element('rotate'), welcome = element<HTMLDialogElement>('welcome');
  const showWelcome = bindWelcome(), updateHud = bindPlayerHud();
  const portrait = matchMedia('(pointer:coarse) and (orientation:portrait)');
  const directory=bindGameDirectory(tables,session,game.open,seating,()=>{input.reset();setPlaying(active());},walker,cashiers);
  function freeSpring(){
    const distance=(s:Station)=>Math.hypot(s.target[0]-walker.x,s.target[2]-walker.z);
    return springs.filter(s=>!vipStation(s.id)).sort((a,b)=>distance(a)-distance(b)).some(s=>seating.go(s));
  }
  const book=session.books?notebook(session,audio,{
    available:()=>active()&&!document.querySelector('dialog[open]'),
    pause:()=>{input.reset();seating.clearPrompt();setPlaying(false);dirty=true;},
    resume:()=>{dirty=true;updateHud(session.current);setPlaying(active());if(active())canvas.focus();},
    visit:id=>{
      if(id==='public-spring')return freeSpring();
      const point=counters.find(s=>s.id===id)??cashiers.find(s=>s.id===id);
      return !!point && seating.go(point);
    },
  }):undefined;
  const cage=bindCage(session,(id,profile)=>{
    const station=byStation.get(id);
    return !!station && seating.go(station,profile);
  },titleView,()=>register(true),()=>{
    camera.clearViewOffset(); dirty=true; setPlaying(active());
    if (active()) canvas.focus();
    else if (!arrival.hidden && !welcome.open) enter.focus();
  },audio?.playCashOut,book?.show);
  const talk=conversations(session,audio,reduce,()=>{
    input.reset();seating.clearPrompt();setPlaying(active());dirty=true;
    if(!talk.dialog.open){
      camera.clearViewOffset();player.visible=shadow.visible=true;
      camera.position.copy(cameraAt);camera.quaternion.copy(angleAt);
    }
  },book?()=>{
    const booth=cheeseBooth(session.current.data.ticks);
    book.show(booth && `booth-${booth}`);
  }:undefined);
  const photoDialog=element<HTMLDialogElement>('postcard'),photoButton=element('open-postcard');
  let contextLost=false;
  function active():boolean { return !visits?.open && !security?.open && floorOpen(); }
  function floorOpen():boolean { return !book?.open && !report?.open && !contextLost && !cage.dialog.open && !photoDialog.open && !talk.dialog.open && !directory.open && arrival.hidden === true && !welcome.open && !guide.open && !labor.dialog.open && rotate.hidden === true; }
  // A native dialog must cover the notebook and the nested item guide,
  // which otherwise sit above the regular portrait overlay.
  const upright=document.createElement('dialog');
  upright.id='debt-rotate';upright.setAttribute('aria-label','Turn to landscape');
  upright.innerHTML='<h2>Turn to landscape</h2><p>Your place is saved. Rotate your phone to continue.</p>';
  upright.oncancel=e=>e.preventDefault();document.getElementById('resort')!.append(upright);
  function orientation() {
    rotate.hidden = !arrival.hidden || !portrait.matches;
    if (!rotate.hidden){talk.close();photo.close();}
    labor.environment(!rotate.hidden,contextLost);
    if (!rotate.hidden && labor.dialog.open&&!labor.workshop) { labor.dialog.close(); element('rotate-return').focus(); }
    input.reset(); seating.clearPrompt(); setPlaying(active());
  }
  portrait.addEventListener('change',orientation);
  const ray = new Raycaster(), floorPlane = new Plane(new Vector3(0,1,0),0), hit = new Vector3();
  const input = bindFloorInput(canvas,element('stick'),walker,active,(x,y,touch) => {
    if(game.visible&&stage.takeChip(x,y,camera,canvas))return;
    if (game.visible && stage.lever(x,y,camera,canvas)){game.spin();return;}
    if (seating.tap(x,y)) return;
    if (!touch || seating.mounted) return;
    seating.cancelApproach();
    ray.setFromCamera(new Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2),camera);
    if (ray.ray.intersectPlane(floorPlane,hit)) return [hit.x,hit.z];
  },seating.pointer,seating.cancelApproach,()=>seating.approaching);
  const surveillance=desk && heatScene(scene,renderer,camera,player,walker,staff,tier,
    {...heat.scene,noticed:heat.thresholds.noticed},ranker);
  const security=desk && director(session,desk,audio,reduce,{
    freeze(){
      input.reset();seating.clearPrompt();dirty=true;setPlaying(false);
    },
    stand:leaveSeat,
    returnToFloor(){
      walker.x=heat.scene.exitX;walker.z=heat.scene.exitZ;
      walker.yaw=-Math.PI/2;walker.pitch=.18;walker.facing=Math.PI/2;
      leaveSeat();findZone();
    },
    refresh(){
      input.reset();dirty=true;game.flatStake();updateHud(session.current);setPlaying(active());
      if(active())(seating.mounted?element('leave-seat'):canvas).focus({preventScroll:true});
    },
  });
  const staging=session.books?debtScene(scene,camera,player,walker,staff,tier,ranker):undefined;
  const visits=session.battles?collections(session,audio,reduce,fourColor,{
    freeze(){
      setPlaying(false);leaveSeat();seating.clearPrompt();dirty=true;
      if(walking)walking.weight=0;
      if(idle)idle.weight=1;
      mixer.update(0);
    },
    resume(){
      input.reset();dirty=true;findZone();updateHud(session.current);setPlaying(active());
      if(active())canvas.focus({preventScroll:true});
    },
    exit(fresh){
      titleView();
      if(fresh)register(true);else enter.focus();
    },
    freeSpring,
    chair(){
      const id=seating.stationId;
      return id?byStation.get(id)?.seats[seating.info.seatIndex??0]:undefined;
    },
  }):undefined;
  const inform=desk && attention(session,audio);
  const report:HTMLDialogElement|undefined=desk && heatReport(session,desk,()=>active()&&game.ready,()=>{
    input.reset();seating.clearPrompt();dirty=true;setPlaying(active());
    if(active())updateHud(session.current);
  });
  const aim = new Vector3(), desired = new Vector3();
  const velocity = new Vector3();
  const cameraAt = new Vector3(), cameraFrom = new Vector3();
  const angleAt = new Quaternion(), angleFrom = new Quaternion();
  const playerFrom = new Vector3();
  let facingFrom = 0;
  function captureCamera() { cameraAt.copy(camera.position); angleAt.copy(camera.quaternion); }
  const candidate = new Vector3();
  function cameraPose(snap: boolean, dt: number) {
    const c = Math.cos(walker.yaw), s = Math.sin(walker.yaw), horizontal = Math.cos(walker.pitch) * 3.2;
    aim.set(walker.x + c * 0.30, tier==='desktop'?1.56:1.13, walker.z - s * 0.30);
    desired.set(aim.x + s * horizontal, 1.13 + Math.sin(walker.pitch) * 3.2, aim.z + c * horizontal);
    // Exact critically damped spring response, followed by an immediate wall constraint.
    if (snap) { camera.position.copy(desired); velocity.set(0,0,0); }
    else {
      const omega = 14, decay = Math.exp(-omega * dt);
      candidate.subVectors(camera.position,desired);
      velocity.addScaledVector(candidate,omega);
      camera.position.copy(desired).addScaledVector(candidate,decay).addScaledVector(velocity,dt*decay);
      velocity.multiplyScalar(1-omega*dt).addScaledVector(candidate,-omega).multiplyScalar(decay);
    }
    const dx = camera.position.x - walker.x, dz = camera.position.z - walker.z;
    const fraction = walker.armFraction(dx,dz);
    if (fraction < 1) {
      camera.position.x = walker.x + dx * fraction; camera.position.z = walker.z + dz * fraction; velocity.set(0,0,0);
    }
    camera.lookAt(aim.x - s * 0.85, aim.y - Math.sin(walker.pitch) * 0.85, aim.z - c * 0.85);
  }
  function syncPlayer() {
    player.position.set(walker.x,seating.playerY,walker.z); player.rotation.y = walker.facing;
  }
  let dirty = true, seconds = 0;
  const scenery=details?[floor.scene,details.scene]:[floor.scene];
  const lighting=resortLighting(renderer,tier==='desktop',scenery,layout,storage,channel,enabled=>{
    materials.setUltra(enabled); dirty=true;
  });
  const photo=postcard(canvas,camera,walker,player,shadow,()=>{dirty=true;},()=>{
    setPlaying(active()); if(active())canvas.focus();
  });
  function canFrame(){return !contextLost && arrival.hidden && !seating.mounted && !seating.approaching && rotate.hidden;}
  function openPhoto(){
    if(!canFrame())return;
    input.reset(); seating.clearPrompt(); setPlaying(false);
    if(guide.open)guide.close();
    photo.open();
  }
  photoButton.onclick=openPhoto;
  canvas.addEventListener('webglcontextlost',()=>{
    contextLost=true; labor.environment(!rotate.hidden,true); photo.close(); input.reset(); setPlaying(false);
    // No animation frame reaches the director while the context is lost.
    // Revoke its input now, including any outstanding paid skip quote.
    if(security?.open)security.frame(false,false);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    contextLost=false; labor.environment(!rotate.hidden,false); dirty=true; setPlaying(active());
  });
  function titleView() {
    if (labor.dialog.open) labor.dialog.close();
    seating.reset(); shadow.visible=true;
    audio?.setTitle(true);
    element('new-game').hidden = !session.current.data.name || session.current.ended;
    element('ended-note').hidden = !session.current.ended || !!session.current.data.cashOut;
    enter.textContent = session.current.data.cashOut || (session.current.ended&&session.current.data.ledger?.lastOpponent) ? 'Read the Gazette' : session.current.ended ? 'Start a new game' : 'Enter the casino';
    canvas.setAttribute('aria-hidden','true');
    arrival.hidden = false; hud.hidden = true; setPlaying(false);
    walker.x = layout.spawn[0]; walker.z = layout.spawn[1];
    walker.yaw = 0; walker.pitch = 0.18; walker.facing = 0; syncPlayer(); orientation();
    camera.position.set(walker.x - 2.0,1.65,walker.z + 3.4);
    camera.lookAt(walker.x - 0.8,1.6,walker.z - 3.2);
    if (idle) idle.weight = 1; if (walking) walking.weight = 0;
    mixer.update(0); dirty = true;
  }
  syncPlayer();
  element('rotate-return').onclick = () => { titleView(); enter.focus(); };
  function enterFloor() {
    findZone(); updateHud(session.current); audio?.setTitle(false);
    canvas.removeAttribute('aria-hidden');
    arrival.hidden = true; hud.hidden = false; walker.facing = Math.PI; syncPlayer(); cameraPose(true,0);
    captureCamera(); cameraFrom.copy(cameraAt); angleFrom.copy(angleAt); playerFrom.copy(player.position); facingFrom = walker.facing;
    orientation();
    if (rotate.hidden) canvas.focus(); else element('rotate-return').focus();
    dirty = true;
  }
  function register(fresh: boolean) {
    const candidate = fresh ? session.fresh() : new PlayerRun(session.current.data);
    input.reset(); setPlaying(false); audio?.setTitle(true);
    const note = session.current.data.cashOut ? 'A new run keeps your local best score.'
      : session.current.ended ? 'Your previous run ended after three straight enforcer losses.'
      : fresh ? 'Entering with a new name replaces your current run.' : '';
    showWelcome(candidate, note, () => session.commit(candidate), enterFloor, () => {
      if (session.current.data.cashOut) return cage.show();
      titleView(); (fresh && !session.current.ended ? element('new-game') : enter).focus();
    });
  }
  function enterRun() {
    if (session.current.data.cashOut) cage.show();
    else if (session.current.ended && visits?.ending(true)) return;
    else if (session.current.data.name && !session.current.ended) enterFloor();
    else register(session.current.ended);
  }
  enter.onclick = enterRun;
  element('new-game').onclick = () => register(true);
  laborButton.onclick = () => {
    if (!active()) return;
    input.reset(); seating.clearPrompt(); setPlaying(false);
    labor.open();
  };
  labor.dialog.onclose = () => {
    setPlaying(active());
    if (active()) laborButton.focus();
  };
  function openGuide() {
    input.reset(); seating.clearPrompt(); setPlaying(false); element('title-return').hidden = !arrival.hidden;
    photoButton.hidden=!canFrame();
    guide.showModal(); guide.scrollTop=0;
  }
  element('intro-guide').onclick = element('floor-menu').onclick = openGuide;
  element('close-guide').onclick = () => guide.close();
  element('title-return').onclick = () => { titleView(); guide.close(); enter.focus(); };
  guide.onclose = () => { setPlaying(active()); if (active()) (seating.mounted ? element('leave-seat') : canvas).focus(); };
  function leaveSeat() {
    input.reset(); seating.stand(); shadow.visible=true;
    syncPlayer(); playerFrom.copy(player.position); facingFrom=walker.facing;
    cameraPose(true,0); captureCamera(); cameraFrom.copy(cameraAt); angleFrom.copy(angleAt);
  }
  element('leave-seat').onclick = () => { if (active()) leaveSeat(); };
  element('sit-prompt').onclick = () => { if (active() && seating.usePrompt()) canvas.focus(); };
  window.addEventListener('keydown', e => {
    if (!active() || e.repeat || document.querySelector('dialog[open]')) return;
    if (e.key === 'Backspace' && e.target instanceof HTMLInputElement) return;
    if(e.code==='KeyP' && !e.altKey && !e.ctrlKey && !e.metaKey && canFrame()){
      e.preventDefault(); openPhoto(); return;
    }
    if(!seating.mounted&&(e.code==='KeyT'||(e.target===canvas&&(e.code==='KeyE'||e.key==='Enter')&&element('sit-prompt').hidden))&&talk.open()){
      e.preventDefault();return;
    }
    if (game.shortcut(e) || seating.previewShortcut(e)) { e.preventDefault(); return; }
    if (e.key === 'Escape' || (e.key==='Backspace' && seating.mounted)) {
      e.preventDefault();
      if (seating.mounted) leaveSeat(); else openGuide();
    } else if (e.target===canvas && (e.code==='KeyE' || e.key==='Enter') && seating.usePrompt()) e.preventDefault();
  });
  function resize() {
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    camera.aspect = canvas.clientWidth / Math.max(1,canvas.clientHeight); camera.updateProjectionMatrix(); dirty = true;
  }
  resize(); window.addEventListener('resize',resize);
  const zone = element('current-zone');
  function findZone() {
    let name = '', distance = Infinity;
    for (const item of layout.zones) {
      const d = (item.x-walker.x)**2 + (item.z-walker.z)**2;
      if (d < distance) { name = item.name; distance = d; }
    }
    name=seating.seatZone ?? name;
    if (name !== zone.textContent) {
      zone.textContent = name;
      audio?.setZone(name);
    }
  }
  findZone(); ranker.update(lights,player.position,0.25);
  let previous = 0;
  const samples: number[] = [];
  const diagnostics = query.has('stats');
  let playerDraws=0, playerTriangles=0, floorDraws=0, floorTriangles=0, gpu='';
  if (diagnostics) {
    const gl = renderer.getContext(), extension = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    for(const root of scenery) root.traverse(obj=>{
      if(obj instanceof Mesh) obj.onAfterRender=(_r,_s,_c,geometry,_mat,group)=>{
        floorDraws++;
        floorTriangles+=(group?.count??geometry.index?.count??geometry.getAttribute('position').count)*
          ('isInstancedMesh' in obj?(obj as import('three').InstancedMesh).count:1)/3;
      };
    });
    player.traverse(obj => {
      if (obj instanceof Mesh) obj.onAfterRender = (_renderer,_scene,_camera,geometry,_material,group) => {
        playerDraws++; playerTriangles += (group?.count ?? geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      };
    });
  }
  let firstFrame = true;
  renderer.setAnimationLoop(time => {
    if (document.hidden) return;
    if(contextLost){advance(time);return;}
    if (firstFrame) {
      titleView();
      enterRun();
    } else if (active() && session.current.ended) {
      titleView(); enter.focus();
    }
    if (diagnostics && audio) document.body.dataset.audioStats = JSON.stringify(audio.getPlaybackState());
    const blend = advance(time);
    const frameMs = time - previous; previous = time;
    if(labor.workshop){labor.workshop.paint();return;}
    if(portrait.matches&&(book?.open||visits?.open)){
      if(!upright.open){audio?.silenceVoice();upright.showModal();}
      if(!firstFrame)return;
    }else if(upright.open){upright.close();dirty=true;}
    const elapsed=Math.max(0,Math.min(5,frameMs*.03));
    const envelope=book?.frame(elapsed,reduce.checked);
    const cue=security?.frame(!visits?.open&&floorOpen(),game.ready);
    if(security?.open)setPlaying(security.running);
    const visit=visits?.frame(!security?.open&&floorOpen(),game.ready&&!desk?.waiting,elapsed,
      walker.x,walker.z,seating.stationId);
    // A completely opaque 2D table or newspaper needs no background WebGL
    // work. Keep the first render and the existing diagnostic entry path.
    if(visits?.covered&&!firstFrame)return;
    if (!active() && !security?.running && !dirty && !visit && !envelope && !talk.dialog.open && !lighting.refining && !(photo.refining && lighting.stats)) return;
    if (cage.dialog.open) {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if (!session.current.data.cashOut && w>=760 && w>h) camera.setViewOffset(w,h,w*.23,0,w,h);
      else camera.clearViewOffset();
    }
    if(talk.dialog.open){
      const actor=staff?.poses.find(p=>p.actor===talk.speaker);
      if(actor){
        const [x,z]=actor.position;
        const y=actor.height+(actor.actor==='the-big-cheese'?1.30:1.25);
        camera.position.set(x+1.65*Math.sin(actor.yaw),y+.22,z+1.65*Math.cos(actor.yaw));
        camera.lookAt(x,y,z);
        const w=canvas.clientWidth,h=canvas.clientHeight;
        camera.setViewOffset(w,h,w*.19,h*.12,w,h);
        player.visible=shadow.visible=false;
      }
    }
    if (active()) {
      inform?.();
      updateHud(session.current);
      player.position.lerpVectors(playerFrom, candidate.set(walker.x,seating.playerY,walker.z),blend);
      player.rotation.y = facingFrom + (walker.facing-facingFrom) * blend;
      camera.position.lerpVectors(cameraFrom,cameraAt,blend); camera.quaternion.slerpQuaternions(angleFrom,angleAt,blend);
    }
    surveillance?.frame(visits?.open?undefined:cue,session.current.data.ticks,reduce.checked);
    staging?.frame(visit??envelope,reduce.checked);
    camera.updateMatrixWorld();
    staff?.update(session.current.data.seed,session.current.data.ticks,camera,reduce.checked,diagnostics,traffic?.poses(seating.stationId));
    surveillance?.live();
    const poses=staff?.poses??[];
    const speakers=guest && walker.z< -8 && !vipAllowed(guest())?
      poses.filter(p=>p.actor!=='the-big-cheese'||!inVip(...p.position)):poses;
    talk.update(speakers,walker.x,walker.z,!visits?.open&&!security?.open&&!seating.mounted&&!seating.approaching);
    showRooms?.(camera.position);
    shadow.update(player.position,player.rotation.y,staff?.poses);
    vapor?.update(camera,seconds,reduce.checked,staff?.cigarTips,staff?.smokeRings);
    materials.update(ranker,camera,seconds,reduce.checked);
    stage.light(ranker,camera);npcPieces?.light(ranker,camera);
    playerDraws=playerTriangles=floorDraws=floorTriangles=0; lighting.render(scene,camera,frameMs); dirty = false;
    if(photoDialog.open)photo.afterRender();
    if (firstFrame) {
      firstFrame = false;
      arrival.classList.remove('loading');
      element('loading').hidden = true;
      enter.hidden = false;
      element('intro-guide').hidden = false;
      ready();
    }
    if (diagnostics) {
      samples.push(frameMs); if (samples.length > 120) samples.shift();
      document.body.dataset.floorStats = JSON.stringify({tier,x:walker.x,z:walker.z,yaw:walker.yaw,pitch:walker.pitch,
        ...seating.info,heatScene:surveillance?.stats,debtScene:staging?.stats,ultra:lighting.stats,textures:renderer.info.memory.textures,pieces:stage.readback(),vapor:vapor?.stats,cameraQuaternion:camera.quaternion.toArray(),gpu,playerDraws,floorDraws,floorTriangles,characterDraws:playerDraws+(shadow.mesh.count?1:0)+(staff?.stats.characterDraws??0),characterTriangles:playerTriangles+shadow.mesh.count*2+(staff?.stats.characterTriangles??0),camera:camera.position.toArray(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
        frameMs, meanFrameMs:samples.reduce((a,b)=>a+b,0)/samples.length });
    }
    staging?.restore();
    surveillance?.restore();
  });
  return (dt: number) => {
    if(labor.workshop){
      labor.workshop.step();
      game.step(session.current.data.ticks);
      return;
    }
    if(security?.open){
      if(security.running && floorOpen()){
        // Keep the floor on the monitors alive and settle reserved tickets.
        // No input, movement, new wagers or normal seat bonuses in custody.
        seconds+=dt;
        game.step(session.current.data.ticks);
        void traffic?.step(seating.stationId).catch(error=>{if(diagnostics)document.body.dataset.npcError=String(error);});
        stage.step(session.current.data.ticks,reduce.checked);
      }
      return;
    }
    if (!active()) return;
    cameraFrom.copy(cameraAt); angleFrom.copy(angleAt); camera.position.copy(cameraAt); camera.quaternion.copy(angleAt);
    playerFrom.set(walker.x,seating.playerY,walker.z); facingFrom = walker.facing;
    input.step(dt,seating.mounted ? seating.look : undefined,!reduce.checked && seating.autoTrot);
    seconds += dt; seating.step(dt,reduce.checked); syncPlayer();
    if (!cage.dialog.open && !book?.open) {
      game.step(session.current.data.ticks);
      const ticks=session.current.data.ticks;
      if(desk){
        if(desk.seat)desk.seat.dealer=staff?.poses.find(actor=>actor.station===desk.seat!.station)?.actor;
        if(ticks%3===0){
          if(seating.mounted)stroll?.();
          else {
            desk.move(walker.x,walker.z);
            const pass=stroll?.(walker.x,walker.z);
            if(pass)void desk.pass(pass);
          }
        }
        if(ticks%30===0)void desk.quiet();
      }
      void traffic?.step(seating.stationId).then(event=>{
        if(!desk||!event||seating.mounted||!active())return;
        const site=byStation.get(event.station);
        if(site?.kind==='table')desk.witness(site,event,walker.x,walker.z);
      }).catch(error=>{if(diagnostics)document.body.dataset.npcError=String(error);});
    }
    npcPieces?.update(session.current.data.wagers,session.current.data.ticks,camera,seating.stationId,reduce.checked,fourColor.checked);
    signs?.(walker.x,walker.z,session.current.data.ticks,seating.stationId,npcPieces?.stationId);
    stage.step(session.current.data.ticks,reduce.checked);
    shadow.visible=player.visible && !seating.soaking && seating.playerY>-.1;
    if (walking) { walking.weight = Math.min(1,walker.speed / 0.5); walking.timeScale = walker.speed / 1.6; }
    if (idle) idle.weight = seating.mounted ? 0 : 1 - (walking?.weight ?? 0);
    mixer.update(dt);
    if (!seating.mounted) cameraPose(reduce.checked,dt);
    captureCamera();
    if (reduce.checked && seating.mounted) { cameraFrom.copy(cameraAt); angleFrom.copy(angleAt); }
    camera.updateMatrixWorld();
    seating.updateTargets(dt, camera.position.distanceToSquared(cameraFrom)>1e-10 || camera.quaternion.angleTo(angleFrom)>.00001);
    ranker.update(lights,staff?.lightAt??player.position,dt); findZone();
    return seating.soaking ? true : zone.textContent==='Yuzu Onsen Spa' ? 'spa' as const : false;
  };
}
