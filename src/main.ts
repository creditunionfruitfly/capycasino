import './floor/resort.css';
import { PlayClock } from './core/clock.ts';
import { browserStorage } from './save/browser-storage.ts';
import { createRng } from './core/rng.ts';
import { SaveStore } from './save/store.ts';
import buildInfo from 'virtual:build-info';
import { siteUrl } from './core/assets.ts';
import { formatStamp, isNewerBuild, parseBuildInfo } from './core/build-info.ts';
import featureFlags from '../data/flags.json' with { type: 'json' };

const body = document.body;
const query = new URLSearchParams(location.search);
const flags = query.get('flags')?.split(',') ?? [];
const lightTest = flags.includes('light-test') || (flags.includes('lookdev') && query.get('lookdev') === 'capy_player_lod2');
const resort = !lightTest && !query.has('listen') && (flags.includes('floor') || featureFlags.flags.some(f => f.id === 'floor' && f.enabled));
let playing = false;
let interpolation = 1;
let advanceFrame = (_time: number): void => { void _time; };
let stepScene = (_dt: number): void => { void _dt; };
async function startEngine(): Promise<void> {
  if (!flags.includes('engine-core') && !lightTest && !resort) return;
  const saves = new SaveStore(buildInfo.channel, await browserStorage(buildInfo.channel));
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
    if (!document.hidden && (!resort || playing) && previous !== undefined) {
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
if (canvas && supportsWebGL2()) {
  const ready = () => { body.dataset.ready = 'true'; };
  if (lightTest) {
    void import('./floor/light-test.ts').then(({ mountLightTest }) => {
      const room = mountLightTest(canvas, ready, time => advanceFrame(time));
      stepScene = dt => room.step(dt);
    });
  } else if (resort) {
    document.querySelector<HTMLElement>('#hud')!.hidden = true;
    document.querySelector<HTMLElement>('#resort')!.hidden = false;
    void Promise.all([import('./floor/resort.ts'), clockReady]).then(async ([{ mountResort }]) => {
      stepScene = await mountResort(canvas, time => { advanceFrame(time); return interpolation; }, state => { playing = state; });
      ready();
    }).catch(() => {
      const error = document.querySelector<HTMLElement>('#floor-error')!;
      error.textContent = 'The resort could not load. Reload to try again.';
      error.hidden = false;
      document.querySelector('#enter')?.setAttribute('hidden', '');
      body.dataset.ready = 'error';
    });
  } else {
    void import('./floor/placeholder-floor.ts').then(({ mountPlaceholderFloor }) => {
      mountPlaceholderFloor(canvas, ready, time => advanceFrame(time));
    });
  }
} else {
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

if (!lightTest && !resort) {
  const entry = document.createElement('a');
  entry.href = '?flags=light-test';
  entry.textContent = 'Open light-test room';
  entry.style.cssText = 'display:inline-flex;align-items:center;min-height:44px';
  document.querySelector('#hud')?.append(entry);
  if (!query.has('listen')) {
    const resortEntry = entry.cloneNode() as HTMLAnchorElement;
    resortEntry.href = '?flags=floor'; resortEntry.textContent = 'Enter the resort';
    document.querySelector('#hud')?.append(resortEntry);
  }
}

if (new URLSearchParams(location.search).has('listen')) {
  void import('./audio/listen.ts').then(({ mountListen }) => mountListen());
}
