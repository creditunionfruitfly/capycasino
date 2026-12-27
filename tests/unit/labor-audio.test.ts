import { afterEach, expect, it, vi } from 'vitest';
import catalog from '../../data/jobs.json' with { type: 'json' };
import { laborCaption, laborClip, laborSheet } from '../../src/audio/labor-foley.ts';
import { createResortAudio } from '../../src/audio/resort-audio.ts';

vi.mock('../../src/core/assets.ts', () => ({ assetUrl: (path: string) => '/decoy/assets/' + path }));
afterEach(() => vi.unstubAllGlobals());
const mix = { master:1, music:1, effects:1, voices:1, ambience:1, ui:1, mono:false, muted:false };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

async function room() {
  const connect = () => vi.fn((bus: unknown) => bus);
  function gain() {
    return { connect: connect(), disconnect: vi.fn(), gain: { value: 1, cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } };
  }
  function source() {
    return Object.assign(new EventTarget(), { connect: connect(), disconnect: vi.fn(), loop: false,
      loopStart: 0, loopEnd: 0, start: vi.fn(), stop: vi.fn(), buffer: { foley: false } });
  }
  const gains: ReturnType<typeof gain>[] = [], sources: ReturnType<typeof source>[] = [];
  let now = 1, tick = () => {}, missing = '';
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden:false }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    setInterval(next: () => void) { tick = next; }, clearInterval: vi.fn(),
  }));
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url);
    return { ok: !missing || !url.includes(missing), arrayBuffer: async () => new ArrayBuffer(url.endsWith(laborSheet) ? 1 : 2) };
  });
  vi.stubGlobal('AudioContext', class {
    get currentTime() { return now; }
    state = 'running';
    async resume() {}
    async close() {}
    createGain() { const bus = gain(); gains.push(bus); return bus; }
    createBufferSource() { const node = source(); sources.push(node); return node; }
    async decodeAudioData(bytes: ArrayBuffer) { return { duration: 30, foley: bytes.byteLength === 1 }; }
  });
  const advance = async () => { await flush(); now += .3; tick(); };
  const audio = createResortAudio('lowPhone');
  audio.setTitle(false);
  await audio.unlock();
  await advance();
  return { audio, requests, advance, gains, drop(path: string) { missing = path; },
    effects: () => sources.filter(source => source.buffer.foley) };
}

it('follows the job catalog without waiting a bar, then restores the room even offline', async () => {
  const { audio, requests, advance, drop } = await room();
  expect(requests).toEqual(['/decoy/assets/audio/music/grand_lobby.webm']);
  for (const job of catalog.jobs) {
    audio.setLabor(job.musicCue);
    await advance();
    expect(audio.getPlaybackState()).toMatchObject({ cue: job.musicCue, mode: 'opus' });
  }
  expect(requests.filter(url => url.endsWith(laborSheet))).toHaveLength(1);
  drop('grand_lobby');
  audio.setLabor();
  await advance();
  expect(audio.getPlaybackState().cue).toBe('grand_lobby');
  expect(requests.filter(url => url.includes('grand_lobby'))).toHaveLength(1);
  audio.dispose();
});

it('remembers floor movement during work and drops abandoned and unavailable cues', async () => {
  const { audio, advance, drop } = await room();
  audio.setLabor('job_housekeeping');
  audio.setZone('Sportsbook and Racebook');
  await advance();
  expect(audio.getPlaybackState().cue).toBe('job_housekeeping');
  drop('sportsbook');
  audio.setLabor();
  await advance();
  expect(audio.getPlaybackState().cue).toBeNull();
  drop('');
  window.dispatchEvent(new Event('online'));
  await advance();
  expect(audio.getPlaybackState().cue).toBe('sportsbook');
  audio.setLabor('job_chip_runner');
  audio.setLabor();
  await advance();
  expect(audio.getPlaybackState().cue).toBe('sportsbook');
  audio.dispose();
});

it('routes the approach tick to Effects and limits simultaneous hits', async () => {
  const { audio, effects, gains } = await room();
  audio.setLabor('job_card_shuffler');
  expect(audio.playLabor('stem-tick')).toBe('[ribbon approaches]');
  for (let i = 0; i < 5; i++) audio.playLabor('stem-snip');
  await flush();
  const { offset, duration } = laborClip('stem-tick');
  expect(effects()).toHaveLength(3);
  expect(effects()[0]!.connect).toHaveBeenCalledWith(gains[2]);
  expect(effects()[0]!.start).toHaveBeenCalledWith(0, offset, duration);
  audio.setLabor();
  for (const node of effects()) expect(node.stop).toHaveBeenCalledOnce();
  audio.dispose();
});

it('loops only the water, cancels pending pours and needs fresh input after blur or mute', async () => {
  const { audio, effects } = await room();
  audio.setLabor('job_onsen_attendant');
  audio.playLabor('seedling-pour');
  audio.stopLabor();
  await flush();
  expect(effects()).toHaveLength(0);
  const { offset, duration } = laborClip('seedling-pour');
  for (const stop of [() => window.dispatchEvent(new Event('blur')), () => audio.setVolumes({...mix, muted:true}),
    () => audio.setVolumes({...mix, effects:0}), () => audio.stopLabor(), () => audio.dispose()]) {
    const before = effects().length;
    audio.playLabor('seedling-pour');
    audio.playLabor('seedling-pour');
    await flush();
    const stream = effects().at(-1)!;
    expect(stream).toMatchObject({ loop:true, loopStart:offset, loopEnd:offset + duration });
    expect(stream.start).toHaveBeenCalledWith(0, offset);
    stop();
    expect(stream.stop).toHaveBeenCalledOnce();
    audio.setVolumes(mix);
    await flush();
    expect(effects()).toHaveLength(before + 1);
  }
});

it('returns captions with effects disabled or missing, and retries the next action', async () => {
  const { audio, effects, requests, drop } = await room();
  const caption = laborCaption('parcel-return');
  audio.setVolumes({...mix, effects:0});
  audio.setLabor('job_count_room');
  expect(audio.playLabor('parcel-return')).toBe(caption);
  expect(requests.some(url => url.endsWith(laborSheet))).toBe(false);
  audio.setVolumes(mix);
  drop(laborSheet);
  expect(audio.playLabor('parcel-return')).toBe(caption);
  await flush();
  expect(effects()).toHaveLength(0);
  drop('');
  expect(audio.playLabor('parcel-return')).toBe(caption);
  await flush();
  expect(effects()).toHaveLength(1);
  audio.dispose();
});
