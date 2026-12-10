import { afterEach, describe, expect, it, vi } from 'vitest';
import { barSeconds, nextBar, renderedTheme, type Cue } from '../../src/audio/music.ts';
import { createResortAudio } from '../../src/audio/resort-audio.ts';

vi.mock('../../src/core/assets.ts', () => ({ assetUrl: (path: string) => '/decoy/assets/' + path }));
const sampleCue: Cue = {
  id: 'test', status: 'ready', midi: '', fallback: { opus: 'audio/test.webm', aac: 'audio/test.m4a' },
  meter: [6, 8], tempoBpm: 120, bars: 8,
};
afterEach(() => vi.unstubAllGlobals());

describe('the resort score', () => {
  it('quantizes to the outgoing meter and preserves the exact boundary', () => {
    const bar = barSeconds(sampleCue);
    expect(bar).toBe(1.5);
    expect(nextBar(0.125, bar, 1.625)).toBe(1.625);
    expect(nextBar(0.125, bar, 1.627)).toBe(3.125);
  });

  it('uses the AAC render on an actual Opus decoder failure and honours the bar loop', async () => {
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      requests.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    });
    const gain = { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
    const source = { loop: false, loopEnd: 0, start: vi.fn(), stop: vi.fn(), connect: () => gain, disconnect: vi.fn() };
    const context = {
      createGain: () => gain, createBufferSource: () => source,
      decodeAudioData: vi.fn().mockRejectedValueOnce(new Error('Unsupported Opus')).mockResolvedValue({ duration: 12.04 }),
    };
    const theme = await renderedTheme(context as unknown as AudioContext, {} as GainNode, sampleCue, new AbortController().signal);
    expect(theme.mode).toBe('aac');
    expect(requests).toEqual(['/decoy/assets/audio/test.webm', '/decoy/assets/audio/test.m4a']);
    const deck = theme.start(1.625, 0.5, 0);
    expect(source.start).toHaveBeenCalledWith(1.625);
    expect(source.loopEnd).toBe(12);
    expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 2.125);
    deck.fadeOut(3.125, 3.625);
    expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 3.625);
    deck.stop();
    expect(source.stop).toHaveBeenCalledOnce();
  });

  it('keeps audio dormant until unlock and never starts a fallback for an obsolete request', async () => {
    const create = vi.fn(), fetch = vi.fn();
    vi.stubGlobal('AudioContext', create);
    vi.stubGlobal('fetch', fetch);
    const audio = createResortAudio('low');
    audio.setTitle(false);
    audio.setZone('Sportsbook and Racebook');
    expect(create).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(audio.getPlaybackState().cue).toBeNull();

    const aborted = new AbortController();
    aborted.abort();
    fetch.mockRejectedValue(aborted.signal.reason);
    await expect(renderedTheme({} as AudioContext, {} as GainNode, sampleCue, aborted.signal)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it('silences the mixer immediately at zero and restores gain on unmute', async () => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval: vi.fn(), clearInterval: vi.fn() }));
  const gains: { setValueAtTime: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> }[] = [];
  vi.stubGlobal('AudioContext', class {
    currentTime = 4;
    state = 'running';
    createGain() {
      const gain = { setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() };
      gains.push(gain);
      return { gain, connect: vi.fn() };
    }
    resume() { return new Promise(() => {}); }
    close() { return Promise.resolve(); }
  });
  const audio = createResortAudio('phone');
  void audio.unlock();
  const values = { master: 0.9, music: 0.5, effects: 0, voices: 1, ambience: 1, ui: 1, muted: true, mono: true };
  audio.setVolumes(values);
  expect(gains[0]!.setValueAtTime).toHaveBeenCalledWith(0, 4);
  expect(gains[2]!.setValueAtTime).toHaveBeenCalledWith(0, 4);
  audio.setVolumes({ ...values, muted: false });
  expect(gains[0]!.setTargetAtTime).toHaveBeenLastCalledWith(0.9, 4, 0.01);
  audio.dispose();
});
