import features from '../data/flags.json' with { type: 'json' };
import { PlayClock } from './core/clock.ts';
import { createResortAudio } from './audio/resort-audio.ts';
import { bindResortAudio } from './floor/resort-audio-controls.ts';
import { browserStorage } from './save/browser-storage.ts';
import { createRng } from './core/rng.ts';
import { SaveStore } from './save/store.ts';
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
let interpolation = 1;
let advanceFrame = (_time: number): void => { void _time; };
let stepScene = (_dt: number): void => { void _dt; };
const storage = listenTest ? undefined : browserStorage(buildInfo.channel);
async function startEngine(): Promise<void> {
  if (listenTest) return;
  const saves = new SaveStore(buildInfo.channel, await storage);
  const requestedSeed = query.get('seed');
  const seed = requestedSeed === 'daily' ? `daily:${new Date().toISOString().slice(0, 10)}`
    : requestedSeed || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const loaded = await saves.load(seed);
  const clock = new PlayClock(loaded.data.ticks);
  const rng = createRng(loaded.data.seed);
  // Forks are created once per system; rendering must never consume this stream.
  body.dataset.simulationSeed = String(rng.seed);
  body.dataset.saveStatus = loaded.status;
  if (saves.notice || loaded.status === 'future') {
    const notice = document.createElement('p');
    notice.setAttribute('role', 'status');
    notice.textContent = saves.notice || 'This save is from a newer build and has been preserved.';
    body.append(notice);
  }
  let previous: number | undefined;
  let savedTicks = clock.ticks;
  let pending = Promise.resolve();
  function persist(): void {
    const data = { ...loaded.data, ticks: clock.ticks };
    pending = pending.then(async () => { body.dataset.saveWritable = String(await saves.write(data)); });
    savedTicks = clock.ticks;
  }
  function frame(timestamp: number): void {
    if (!document.hidden && (lightTest || playing) && previous !== undefined) {
      clock.advance((timestamp - previous) / 1000, stepScene);
      interpolation = clock.interpolation;
      body.dataset.playTicks = String(clock.ticks);
      if (clock.ticks - savedTicks >= 30 * 10) persist();
    }
    previous = document.hidden ? undefined : timestamp;

  }
  document.addEventListener('visibilitychange', () => {
    previous = undefined;
    clock.resetFrame();
    if (document.hidden) persist();
  });
  window.addEventListener('pagehide', persist);
  advanceFrame = frame;
}
const clockReady = startEngine();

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
    void Promise.all([import('./floor/resort.ts'), clockReady]).then(async ([{ mountResort }]) => {
      stepScene = await mountResort(canvas, tier, audio, time => { advanceFrame(time); return interpolation; }, state => { playing = state; }, ready);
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
