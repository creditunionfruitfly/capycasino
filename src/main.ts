import features from '../data/flags.json' with { type: 'json' };
import { heatDesk, initialHeat } from './heat/desk.ts';
import { watchedWager } from './heat/play.ts';
import { mayContinue } from './debt/collection.ts';
import { receipt } from './debt/counter.ts';
import { startBook } from './debt/ledger.ts';
import { vipEnabled, vipNotice, vipWagerAllowed } from './debt/vip.ts';
import { PlayerRun, freshRun, lossLimit, type SaveData } from './core/player-run.ts';
import { PlayClock } from './core/clock.ts';
import { createResortAudio } from './audio/resort-audio.ts';
import { bindResortAudio } from './floor/resort-audio-controls.ts';
import { browserStorage } from './save/browser-storage.ts';
import { createRng } from './core/rng.ts';
import {finishNpcShoe,npcRound,npcTurnDue,type NpcResolver} from './games/npc-rounds.ts';
import { wagerTransition, type WagerCommand } from './games/station-ledger.ts';
import { visibleRound, type TableProfile, type GameAdapter } from './games/station-types.ts';
import { SaveStore } from './save/store.ts';
import { laborPayroll } from './labor/payroll.ts';
import buildInfo from 'virtual:build-info';
import { siteUrl } from './core/assets.ts';
import { formatStamp, isNewerBuild, parseBuildInfo } from './core/build-info.ts';

const body = document.body;
const query = new URLSearchParams(location.search);
const flags = query.get('flags')?.split(',') ?? [];
// Production and preview always enter the resort. Only Vite's development
// server exposes the explicitly requested artist and composer rooms.
const lightTest = import.meta.env.DEV && (flags.includes('light-test') ||
  (flags.includes('lookdev') && query.get('lookdev') === 'capy_player_lod2'));
const listenTest = import.meta.env.DEV && !lightTest && query.has('listen') &&
  flags.includes('listen') && flags.includes('audio');
const resort = document.querySelector<HTMLElement>('#resort')!;
let playing = false;
let resetFrame=()=>{};
let interpolation = 1;
let advanceFrame = (_time: number): void => { void _time; };
let stepScene: (dt: number) => boolean | 'spa' | void = () => {};
const storage = listenTest ? undefined : browserStorage(buildInfo.channel);
function runSeed(): string {
  const requested = query.get('seed');
  return requested === 'daily' ? `daily:${new Date().toISOString().slice(0, 10)}`
    : requested || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}
async function startEngine() {
  const saves = new SaveStore(buildInfo.channel, await storage);
  const loaded = await saves.load(runSeed());
  const watching = !lightTest && (flags.includes('heat') || features.flags.some(f => f.id === 'heat' && f.enabled));
  const startHeat = flags.includes('heat') ? query.get('heat') : null;
  if (watching) initialHeat(loaded.data, loaded.status === 'new' ? startHeat : null);
  const enabled = (id:string) => flags.includes(id) || features.flags.some(f => f.id===id && f.enabled);
  const rope = vipEnabled(flags);
  const books = !lightTest && (enabled('debt') || rope || !!loaded.data.ledger);
  const battles = books && (enabled('battle') || !!loaded.data.collection);
  const opening = flags.includes('debt') ? query.get('owe') : null;
  if (books && !loaded.data.cashOut && loaded.data.consecutiveLosses < lossLimit)
    startBook(loaded.data, loaded.status === 'new' ? opening : null);
  let run = new PlayerRun(loaded.data);
  let clock = new PlayClock(run.data.ticks);
  let savedTicks = clock.ticks;
  let committing = false, guestsWaiting = 0, recorded = loaded.status === 'loaded';
  let released = Promise.resolve();
  function beginCommit() {
    committing=true;
    let release!:()=>void;
    released=new Promise<void>(resolve=>{release=resolve;});
    return ()=>{committing=false;release();};
  }
  async function guestCommit<T>(operation: () => Promise<T>) {
    guestsWaiting++;
    try { while (committing) await released; } finally { guestsWaiting--; }
    const release = beginCommit();
    try { return await operation(); } finally { release(); }
  }
  let previous: number | undefined;
  resetFrame=()=>{previous=undefined;clock.resetFrame();};
  body.dataset.simulationSeed = String(createRng(run.data.seed).seed);
  if (run.data.name) body.dataset.playTicks = String(clock.ticks);
  body.dataset.saveStatus = loaded.status;
  const notice = document.getElementById('save-notice')!;
  function showNotice(message: string) {
    notice.textContent = message;
    notice.hidden = !message;
  }
  showNotice(saves.notice || (loaded.status === 'future' ? 'Your newer save is preserved. This visit is session only.'
    : loaded.status === 'unavailable' ? 'Storage is unavailable. This visit is session only.' : ''));
  async function write(candidate: PlayerRun) {
    const stored = await saves.write(candidate.data);
    if (stored) {
      recorded = true;
      if (body.dataset.saveWritable === 'false') showNotice('');
    }
    body.dataset.saveWritable = String(stored);
    if (!stored) {
      const reason = saves.notice || (loaded.status === 'future' ? 'Your newer save is preserved.' : 'Progress could not be saved.');
      showNotice(`${reason} This visit is session only.`);
    }
    return stored;
  }
  // Reuse the wager/payroll lock. Only the accepted copy reaches the live
  // run, so a failed tip or paid skip cannot debit the player's balance.
  const heat = watching ? heatDesk(() => run.data, change => {
    const expected = run;
    return guestCommit(async () => {
      if (expected !== run || !run.data.name) return false;
      const staged = run.stageObservation(change);
      if (!staged || !await write(staged.candidate)) return false;
      return staged.apply();
    });
  }, rope) : undefined;
  function persist(): void {
    if (committing || run.data.cashOut || (!lightTest && !run.data.name) || savedTicks === clock.ticks) return;
    savedTicks = clock.ticks;
    void write(run);
  }
  function frame(timestamp: number): void {
    if (!document.hidden && !run.data.collection && (lightTest || playing) && previous !== undefined) {
      clock.advance((timestamp - previous) / 1000, dt => {
        const inOnsen = stepScene(dt);
        run.advanceTo(clock.ticks, !!inOnsen, inOnsen === true);
      });
      interpolation = clock.interpolation;
      body.dataset.playTicks = String(clock.ticks);
      if (clock.ticks - savedTicks >= 30 * 10) persist();
    }
    previous = !document.hidden && (lightTest || playing) ? timestamp : undefined;
  }
  document.addEventListener('visibilitychange', () => {
    previous = undefined;
    clock.resetFrame();
    if (document.hidden) persist();
  });
  window.addEventListener('pagehide', persist);
  advanceFrame = frame;
  async function commit(candidate: PlayerRun) {
    if (committing || guestsWaiting) return false;
    const release = beginCommit();
    try {
      const stored = await write(candidate);
      // An unsaved first visit can explore. Closing or replacing a saved run must be durable.
      if (!stored && (recorded || candidate.data.cashOut || saves.notice.startsWith('Another tab'))) return false;
      heat?.reset();
      run = candidate; clock = new PlayClock(run.data.ticks); savedTicks = clock.ticks;
      body.dataset.simulationSeed = String(createRng(run.data.seed).seed);
      body.dataset.playTicks = String(clock.ticks);
      previous = undefined;
      interpolation = 1;
      return true;
    } finally { release(); }
  }
  return {
    get current() { return run; },
    heat,
    rope, books, battles,
    ledger(change: (next: SaveData) => boolean) {
      const expected = run;
      return guestCommit(async () => {
        if (expected !== run || playing) return false;
        const staged = run.stageLedger(change);
        return !!staged && await write(staged.candidate) && staged.apply();
      });
    },
    fresh: () => {
      const fresh = freshRun(runSeed(), run.data);
      if (watching) initialHeat(fresh, startHeat);
      if (books) startBook(fresh, opening);
      return new PlayerRun(fresh);
    },
    commit,
    beginLabor: laborPayroll(() => run, guestCommit, write),
    async cashOut(quotedBalanceCents: number) {
      const expected = run;
      while (committing) await released;
      if (run !== expected || run.data.balanceCents !== quotedBalanceCents) return false;
      const candidate = run.cashOut();
      return candidate ? commit(candidate) : false;
    },
    async npcWager(playerStation:string|undefined,resolve:NpcResolver) {
      if(committing || guestsWaiting || !run.data.name || run.ended || run.data.collection || !npcTurnDue(run.data.wagers,run.data.ticks))return;
      const release=beginCommit();
      try {
        const next=npcRound(run.data.seed,run.data.wagers,run.data.ticks,playerStation,resolve,watching);
        if(!next)return;
        const candidate=new PlayerRun({...run.data,wagers:next.wagers});
        if(!await write(candidate))return;
        run.applyWager({balanceCents:run.data.balanceCents,wagers:next.wagers});
        return 'event' in next?next.event:undefined;
      } finally {release();}
    },
    async wager(command: WagerCommand, profile: TableProfile, adapter: GameAdapter, resolveNpc:NpcResolver=()=>({profile,adapter})) {
      const expectedRun=run,seat=heat?.seat;
      return guestCommit(async () => {
        if(expectedRun!==run || !run.data.name || run.ended || command.station.startsWith('npc-'))throw Error('This guest wager is unavailable.');
        if(battles && !mayContinue(run.data,command))throw Error('An enforcer is waiting. Finish the current hand first.');
        if(rope && !vipWagerAllowed(run.data,command))throw Error(vipNotice);
        const prior=run.data.wagers[command.station]?.round;
        if(heat){
          let ticket:ReturnType<typeof visibleRound>|undefined;
          const staged=run.stageObservation(next=>{
            const round=watchedWager(next,command,profile,adapter,resolveNpc,seat);
            receipt(next,profile.gameId,command.action,prior,round);
            ticket=visibleRound(round);
            return true;
          });
          if(!staged || !ticket || !await write(staged.candidate) || !staged.apply())
            throw Error(saves.notice || 'Could not save this wager. Try again.');
          if(!command.action && seat?.station===command.station && seat.profile.id===command.profileId)heat.accepted(seat);
          return ticket;
        }
        const wagers=command.action?run.data.wagers:finishNpcShoe(run.data.seed,run.data.wagers,command.station,run.data.ticks,resolveNpc);
        const result = wagerTransition(run.data.seed,run.data.balanceCents,wagers,command,profile,adapter,run.data.ticks);
        const staged=run.stageObservation(next=>{
          next.balanceCents=result.balanceCents;
          next.wagers=result.wagers;
          receipt(next,profile.gameId,command.action,prior,result.round);
          return true;
        });
        if (!staged || !await write(staged.candidate) || !staged.apply()) throw Error(saves.notice || 'Could not save this wager. Try again.');
        return visibleRound(result.round);
      });
    },
  };
}
export type RunSession = Awaited<ReturnType<typeof startEngine>>;
const clockReady = listenTest ? undefined : startEngine();

const stamp = document.querySelector<HTMLElement>('#build-stamp');
if (stamp) stamp.textContent = formatStamp(buildInfo);

function supportsWebGL2(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#view');
const ready = () => { body.dataset.ready = 'true'; };
if (listenTest) {
  resort.hidden = true;
  void import('./audio/listen.ts').then(({ mountListen }) => { mountListen(); ready(); });
} else if (canvas && supportsWebGL2()) {
  if (lightTest) {
    resort.hidden = true;
    canvas.removeAttribute('aria-hidden');
    void import('./floor/light-test.ts').then(({ mountLightTest }) => {
      const room = mountLightTest(canvas, ready, time => advanceFrame(time));
      stepScene = dt => room.step(dt);
    });
  } else {
    const requested = query.get('tier');
    const tier = requested === 'desktop' || requested === 'low' || requested === 'phone'
      ? requested : matchMedia('(pointer:coarse)').matches ? 'phone' : 'desktop';
    const audioEnabled = flags.includes('audio') || features.flags.some(flag => flag.id === 'audio' && flag.enabled);
    const audio = audioEnabled ? createResortAudio(tier) : undefined;
    if (audio && storage) bindResortAudio(audio, buildInfo.channel, storage);
    // Fullscreen requires transient user activation. A tap on the splash,
    // movement surface, or portrait overlay can all supply it.
    if (matchMedia('(pointer:coarse)').matches) {
      document.addEventListener('pointerup', function firstTap(event) {
        if (!event.isTrusted || !event.isPrimary || event.pointerType !== 'touch') return;
        document.removeEventListener('pointerup', firstTap, true);
        if (document.fullscreenEnabled && !document.fullscreenElement) {
          void document.documentElement.requestFullscreen().then(() => {
            const orientation = screen.orientation as ScreenOrientation & {lock?: (mode: string) => Promise<void>};
            return orientation?.lock?.('landscape');
          }).catch(() => {});
        }
      }, true);
    }
    void Promise.all([import('./floor/resort.ts'), clockReady]).then(async ([{ mountResort }, session]) => {
      stepScene = await mountResort(canvas, tier, audio, storage!, buildInfo.channel, session!, time => { advanceFrame(time); return interpolation; }, state => { if(playing!==state)resetFrame(); playing = state; }, ready);
    }).catch(() => {
      const error = document.querySelector<HTMLElement>('#floor-error')!;
      error.textContent = 'The resort could not load. Reload to try again.';
      error.hidden = false;
      document.querySelector<HTMLElement>('#loading')!.hidden = true;
      body.dataset.ready = 'error';
    });
  }
} else {
  resort.hidden = true;
  document.querySelector<HTMLElement>('#unsupported')?.removeAttribute('hidden');
  body.dataset.ready = 'unsupported';
}

/** Proves version.json resolves under the base path; M0-2 grows this into the update notice. */
async function checkLiveBuild(): Promise<void> {
  try {
    const response = await fetch(siteUrl('version.json'), { cache: 'no-store' });
    const live = parseBuildInfo(await response.json());
    if (live === null) body.dataset.liveVersion = 'invalid';
    else body.dataset.liveVersion = isNewerBuild(buildInfo, live) ? 'newer' : 'ok';
  } catch {
    body.dataset.liveVersion = 'unreachable';
  }
}
void checkLiveBuild();
