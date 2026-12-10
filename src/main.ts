import { PlayClock } from './core/clock.ts';
import { browserStorage } from './save/browser-storage.ts';
import { createRng } from './core/rng.ts';
import { SaveStore } from './save/store.ts';
import buildInfo from 'virtual:build-info';
import { siteUrl } from './core/assets.ts';
import { formatStamp, isNewerBuild, parseBuildInfo } from './core/build-info.ts';
import { mountPlaceholderFloor } from './floor/placeholder-floor.ts';

const body = document.body;
async function startEngine(): Promise<void> {
  const query = new URLSearchParams(location.search);
  if (!query.get('flags')?.split(',').includes('engine-core')) return;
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
    if (!document.hidden && previous !== undefined) {
      clock.advance((timestamp - previous) / 1000, () => {});
      body.dataset.playTicks = String(clock.ticks);
      if (clock.ticks - savedTicks >= 30 * 10) persist();
    }
    previous = document.hidden ? undefined : timestamp;
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    previous = undefined;
    clock.resetFrame();
    if (document.hidden) persist();
  });
  window.addEventListener('pagehide', persist);
  requestAnimationFrame(frame);
}
void startEngine();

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
  mountPlaceholderFloor(canvas, () => {
    body.dataset.ready = 'true';
  });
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

if (new URLSearchParams(location.search).has('listen')) {
  void import('./audio/listen.ts').then(({ mountListen }) => mountListen());
}
