import { afterEach, expect, it, vi } from 'vitest';
import { cashOutCue, createResortAudio } from '../../src/audio/resort-audio.ts';

vi.mock('../../src/core/assets.ts', () => ({ assetUrl: (path: string) => '/decoy/assets/' + path }));
afterEach(() => vi.unstubAllGlobals());
const mix = { master:1, music:1, effects:1, voices:1, ambience:1, ui:1, mono:false, muted:false };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

async function visit(missing = false) {
  const connect = () => vi.fn((bus: unknown) => bus);
  function gain() {
    return { connect: connect(), disconnect: vi.fn(), gain: { cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } };
  }
  function source() {
    const node = { connect: connect(), disconnect: vi.fn(), start: vi.fn(), onended: null as (() => void) | null,
      stop: vi.fn(() => { node.onended?.(); }) };
    return node;
  }
  const gains: ReturnType<typeof gain>[] = [], sources: ReturnType<typeof source>[] = [];
  const requests: string[] = [];
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval: vi.fn(), clearInterval: vi.fn() }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('cash_out.')) requests.push(url);
    const fail = url.endsWith('cash_out.webm') || (missing && url.endsWith('cash_out.m4a'));
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(fail ? 0 : 1) };
  });
  let now = 1;
  vi.stubGlobal('AudioContext', class {
    get currentTime() { return now; }
    state = 'running';
    async resume() {}
    async close() {}
    createGain() { const bus = gain(); gains.push(bus); return bus; }
    createBufferSource() { const node = source(); sources.push(node); return node; }
    async decodeAudioData(bytes: ArrayBuffer) {
      if (!bytes.byteLength) throw Error('Unsupported codec');
      return { duration: 20 };
    }
  });
  const audio = createResortAudio('phone');
  await audio.unlock();
  now += .17;
  return { audio, sources, requests, effects: gains[2], duck: gains[6]!.gain, now };
}

it('uses the existing closing caption and AAC fallback on the active theme beat, then releases the music duck', async () => {
  const { audio, sources, requests, effects, duck, now } = await visit();
  const theme = audio.getPlaybackState(), edition = new AbortController();
  expect(requests).toEqual([]);
  expect(audio.playCashOut(edition.signal)).toBe(cashOutCue.caption);
  await flush();
  expect(requests).toEqual(['/decoy/assets/audio/music/cash_out.webm', '/decoy/assets/audio/music/cash_out.m4a']);
  expect(sources).toHaveLength(2);
  const signOff = sources[1]!;
  expect(signOff.connect).toHaveBeenCalledWith(effects);
  // The menu is in 3/4. Its beat controls the event, independent of the stinger tempo.
  expect(signOff.start.mock.calls[0]![0]).toBeCloseTo(theme.startedAt + theme.barSeconds / 3);
  expect(duck.setTargetAtTime).toHaveBeenCalledWith(.72, now, .04);
  edition.abort();
  expect(signOff.stop).toHaveBeenCalledOnce();
  expect(duck.setTargetAtTime).toHaveBeenLastCalledWith(1, now, .15);
  audio.dispose();
});

it('keeps captions without sound and never plays a late effect after leaving or muting', async () => {
  const { audio, requests, sources } = await visit();
  for (const value of [{ muted: true }, { effects: 0 }, { master: 0 }]) {
    audio.setVolumes({ ...mix, ...value });
    expect(audio.playCashOut()).toBe(cashOutCue.caption);
  }
  expect(requests).toEqual([]);
  audio.setVolumes(mix);
  const edition = new AbortController();
  audio.playCashOut(edition.signal);
  edition.abort();
  await flush();
  audio.playCashOut();
  audio.setVolumes({ ...mix, muted: true });
  audio.setVolumes(mix);
  await flush();
  expect(sources).toHaveLength(1);
  audio.dispose();
});

it('leaves the background theme running when neither closing codec can decode', async () => {
  const { audio, requests, sources, duck } = await visit(true);
  expect(audio.playCashOut()).toBe(cashOutCue.caption);
  await flush();
  expect(requests).toHaveLength(2);
  expect(sources).toHaveLength(1);
  expect(duck.setTargetAtTime).not.toHaveBeenCalled();
  audio.dispose();
});
