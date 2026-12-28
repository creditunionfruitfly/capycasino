import { afterEach, expect, it, vi } from 'vitest';
import manifest from '../../audio/cues.json' with { type: 'json' };
import { heatArrangement, shorten } from '../../src/audio/heat-score.ts';
import { barSeconds, nextBar } from '../../src/audio/music.ts';
import { createResortAudio } from '../../src/audio/resort-audio.ts';
import { debtCaption } from '../../src/audio/debt-score.ts';
import { contactClip } from '../../src/audio/station-foley.ts';

vi.mock('../../src/core/assets.ts', () => ({ assetUrl: (path: string) => '/decoy/assets/' + path }));
afterEach(() => vi.unstubAllGlobals());

it('pairs each room with its own authored parts on a common loop clock', () => {
  for (const cue of manifest.cues) {
    if (cue.trigger !== 'zone') {
      expect(heatArrangement(cue, 90)).toBe(cue);
      continue;
    }
    const first = heatArrangement(cue, 25), second = heatArrangement(cue, 50), third = heatArrangement(cue, 75);
    expect(heatArrangement(cue, 24)).toBe(cue);
    expect(first.midi).toBe(cue.midi);
    expect(first.overlay?.id).toBe('heat_25_' + cue.id);
    expect(heatArrangement(cue, 49)).toBe(first);
    expect(second.id).toBe('heat_50_' + cue.id);
    expect(second.overlay).toBeUndefined();
    expect(heatArrangement(cue, 74)).toBe(second);
    expect(third.midi).toBe(second.midi);
    expect(third.overlay?.id).toBe('heat_75_' + cue.id);
    expect(barSeconds(third)).toBeCloseTo(barSeconds(cue) / 1.06);
    for (const part of [first, third]) {
      expect(part.overlay!.bars).toBe(part.bars);
      expect(barSeconds(part.overlay!)).toBeCloseTo(barSeconds(part));
    }
  }
});

it('fits the fallback to the faster bass without raising the pitch', () => {
  const rate = 24_000;
  const samples = Float32Array.from({ length: rate * 2 }, (_, i) => Math.sin(2 * Math.PI * i * 220 / rate));
  const end = shorten(samples, rate, 1.06);
  expect(end).toBe(Math.floor(rate * 2 / 1.06));
  let cycles = 0;
  for (let i = 1; i < end; i++) if (samples[i - 1]! <= 0 && samples[i]! > 0) cycles++;
  expect(Math.abs(cycles * rate / end - 220)).toBeLessThan(2);
  expect(samples.every(Number.isFinite)).toBe(true);
});

async function floor() {
  const connect = () => vi.fn((destination: unknown) => destination);
  const bus = () => ({ connect: connect(), disconnect: vi.fn(), gain: { cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } });
  const source = () => Object.assign(new EventTarget(), { buffer: { name: '' }, loop: false, loopEnd: 0,
    connect: connect(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() });
  const sources: ReturnType<typeof source>[] = [], buses: ReturnType<typeof bus>[] = [];
  let now = 1, tick = () => {}, missing = '';
  const paths: string[] = [];
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { clearInterval: vi.fn(), setInterval(fn: () => void) { tick = fn; } }));
  vi.stubGlobal('fetch', async (path: string) => {
    const key = paths.push(path);
    return { ok: !missing || !path.includes(missing), arrayBuffer: async () => new ArrayBuffer(key) };
  });
  vi.stubGlobal('AudioContext', class {
    state = 'running';
    get currentTime() { return now; }
    async resume() {}
    async close() {}
    createGain() { const node = bus(); buses.push(node); return node; }
    createBufferSource() { const node = source(); sources.push(node); return node; }
    createBuffer(_: number, size: number, sampleRate: number) {
      const data = new Float32Array(size);
      return { name: 'generated', duration: size / sampleRate, sampleRate, getChannelData: () => data };
    }
    async decodeAudioData(bytes: ArrayBuffer) {
      return { ...this.createBuffer(1, 16_000, 16_000), name: paths[bytes.byteLength - 1] };
    }
  });
  const audio = createResortAudio('lowPhone');
  audio.setTitle(false);
  await audio.unlock();
  now += .3; tick();
  async function advance(bar = false) {
    await new Promise(resolve => setTimeout(resolve, 0));
    const state = audio.getPlaybackState();
    if (bar) now = nextBar(state.startedAt, state.barSeconds, now + .035) - .03;
    tick(); now += .6; tick();
    return audio.getPlaybackState();
  }
  return { audio, advance, sources, buses, paths, drop(name: string) { missing = name; }, effects: () =>
    sources.filter(node => node.connect.mock.calls[0]?.[0] === buses[2]) };
}

it('cuts to hum and brass on one downbeat, with one radio, one page turn and a release cue', async () => {
  const { audio, advance, effects } = await floor();
  audio.setHeat(75, 'backoff');
  expect((await advance(true)).cue).toBe('heat_75_grand_lobby');
  audio.setHeat(100, 'surround');
  audio.setHeat(100, 'surround');
  const cut = await advance(true);
  expect(cut.cue).toBe('surround_hum');
  expect(effects().map(n => n.buffer.name)).toEqual(['generated', expect.stringContaining('surround.webm')]);
  expect(effects()[1]!.start.mock.calls[0]![0]).toBeCloseTo(cut.startedAt);
  audio.setHeat(100, 'escort');
  expect((await advance()).startedAt).toBe(cut.startedAt);
  audio.setHeat(100, 'room');
  expect((await advance()).cue).toBe('timeout_room');
  audio.setHeat(25, 'release');
  await advance();
  expect(effects().slice(2).map(n => n.buffer.name)).toEqual(['generated', expect.stringContaining('timeout_release.webm')]);
  audio.setHeat(25);
  expect((await advance(true)).cue).toBe('heat_25_grand_lobby');
  audio.dispose();
});

it('recovers the zone theme on a missing part and respects a muted Effects bus', async () => {
  const { audio, advance, drop, effects } = await floor();
  drop('heat_25');
  audio.setHeat(26);
  expect((await advance(true)).cue).toBe('grand_lobby');
  audio.setVolumes({ master:1, music:1, effects:0, voices:1, ambience:1, ui:1, mono:false, muted:false });
  audio.setHeat(100, 'surround');
  expect((await advance(true)).cue).toBe('surround_hum');
  expect(effects()).toEqual([]);
  audio.dispose();
});

it('moves the reed fader on the room clock without requesting another loop and yields to security', async () => {
  const { audio, advance, sources, buses, paths, effects } = await floor();
  expect(paths.some(path => path.includes('debt_red'))).toBe(false);
  audio.setDebt(1, 0, 'floor');
  const first = await advance(true);
  expect(first.motifGain).toBeGreaterThan(0);
  const reed = sources.at(-1)!, room = sources.at(-2)!;
  expect(reed.buffer.name).toContain('debt_red_grand_lobby');
  expect(reed.start.mock.calls).toEqual(room.start.mock.calls);
  expect(reed.loopEnd).toBe(room.loopEnd);
  const level = buses.find(bus => bus === reed.connect.mock.calls[0]![0])!.gain;
  const count = paths.length;
  audio.setDebt(3, 1, 'approach');
  expect(audio.playDebt('approach')).toBe('[enforcer approaching]');
  const near = await advance();
  expect(near.startedAt).toBe(first.startedAt);
  expect(near.motifGain).toBeGreaterThan(first.motifGain);
  expect(level.setTargetAtTime).toHaveBeenLastCalledWith(near.motifGain, expect.any(Number), .06);
  expect(paths).toHaveLength(count);
  audio.setHeat(75);
  expect((await advance(true)).cue).toBe('heat_75_grand_lobby');
  expect(reed.stop).toHaveBeenCalledOnce();
  expect(sources.at(-1)!.loopEnd).toBeCloseTo(1/1.06);
  audio.setHeat(100, 'surround');
  expect((await advance(true)).motifGain).toBe(0);
  const before = effects().length;
  expect(audio.playDebt('item')).toBe(debtCaption('item'));
  expect(effects()).toHaveLength(before);
  audio.dispose();
});

it('starts the mambo on a brass hit, releases its contacts and lets the ending play only once', async () => {
  const { audio, advance, effects, sources } = await floor();
  audio.setDebt(2, 1, 'battle');
  expect(audio.playDebt('start')).toBe(debtCaption('start'));
  const duel = await advance();
  expect(duel.cue).toBe('poker_battle');
  expect(effects()[0]!.buffer.name).toContain('battle_start');
  expect(effects()[0]!.start.mock.calls[0]![0]).toBeCloseTo(duel.startedAt);
  for (const cue of ['item', 'card', 'reveal'] as const) expect(audio.playDebt(cue)).toBe(debtCaption(cue));
  await advance();
  const hits = effects().slice(1);
  expect(hits).toHaveLength(3);
  for (const name of ['card-pitch', 'card-flip'] as const) {
    const {offset,duration} = contactClip(name);
    expect(hits.some(hit => hit.start.mock.calls[0]![1] === offset && hit.start.mock.calls[0]![2] === duration)).toBe(true);
  }
  for (const outcome of ['won','lost'] as const) {
    expect(audio.playDebt(outcome)).toBe(debtCaption(outcome));
    await advance();
    expect(effects().at(-1)!.buffer.name).toContain('battle_' + outcome);
  }
  audio.setDebt(0, 0, 'ending');
  expect((await advance()).cue).toBe('kill_screen');
  for (const hit of hits) expect(hit.stop).toHaveBeenCalledOnce();
  const tail = sources.at(-1)!;
  expect(tail.loop).toBe(false);
  audio.setZone('Loan Shark Booth');
  for (let i = 0; i < 6; i++) await advance(true);
  expect(sources.at(-1)).toBe(tail);
  expect(tail.start).toHaveBeenCalledOnce();
  audio.setTitle(true);
  expect((await advance()).cue).toBe('menu');
  audio.dispose();
});

it('retains the Heat arrangement if only the debt stem is unavailable and captions a silent battle', async () => {
  const { audio, advance, effects, drop } = await floor();
  drop('debt_red');
  audio.setHeat(50);
  audio.setDebt(1, .5, 'floor');
  expect(await advance(true)).toMatchObject({ cue:'heat_50_grand_lobby', motifGain:0 });
  audio.setVolumes({ master:1, music:1, effects:0, voices:1, ambience:1, ui:1, mono:true, muted:false });
  audio.setDebt(1, 1, 'battle');
  for (const cue of ['card','item','start','won','lost','reveal'] as const)
    expect(audio.playDebt(cue)).toBe(debtCaption(cue));
  await advance();
  expect(effects()).toHaveLength(0);
  audio.dispose();
});
