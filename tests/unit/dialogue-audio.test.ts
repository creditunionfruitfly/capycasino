import { afterEach, expect, it, vi } from 'vitest';
import cast from '../../audio/dialogue.json' with {type:'json'};
import { renderVoiceLine, voiceLineTiming } from '../../src/audio/dialogue.ts';
import { createResortAudio } from '../../src/audio/resort-audio.ts';

vi.mock('../../src/core/assets.ts', () => ({assetUrl:(path:string) => '/decoy/assets/' + path}));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function mono(frames: number, sampleRate: number): AudioBuffer {
  const data = new Float32Array(frames);
  return {getChannelData: () => data, sampleRate, duration: frames / sampleRate, length:frames, numberOfChannels:1,
    copyFromChannel:vi.fn(),copyToChannel:vi.fn()};
}
it('uses one clock for written syllables, sentence pauses and audio, including when the device resamples a sheet', () => {
  const line = 'Wait, 🍊 please. Really?';
  const timing = voiceLineTiming('mrs-tusk', line);
  expect(timing).toEqual(voiceLineTiming('mrs-tusk', line));
  expect(timing.reveals.at(-1)?.end).toBe(line.length);
  expect(timing.reveals.every((p,i) => !line.slice(0,p.end).endsWith('\ud83c') &&
    (!i || p.atMs > timing.reveals[i-1]!.atMs && p.end > timing.reveals[i-1]!.end))).toBe(true);
  const slow = voiceLineTiming('the-big-cheese', line);
  expect(slow.durationMs).toBeGreaterThan(voiceLineTiming('lefty', line).durationMs);
  const rate = 48000, sheet = mono(Math.ceil(cast.frames.reduce((a,b)=>a+b,0) * rate/cast.sampleRate),rate);
  sheet.getChannelData(0).fill(.2);
  const ctx = {createBuffer: (_channels:number, n:number, hz:number) => mono(n,hz)};
  const output = renderVoiceLine(ctx,sheet,timing);
  expect(Math.abs(output.duration * 1000 - timing.durationMs)).toBeLessThan(.05);
  for (const mark of timing.reveals) expect(output.getChannelData(0)[Math.round(mark.atMs * output.sampleRate / 1000)]).toBeCloseTo(.2*mark.gain);
  expect(voiceLineTiming('missing',line).reveals).toEqual([]);
});

function installMixer() {
  const gains: ReturnType<typeof gain>[] = [], sources: ReturnType<typeof source>[] = [];
  function gain() {
    return {gain:{cancelScheduledValues:vi.fn(),setValueAtTime:vi.fn(),setTargetAtTime:vi.fn()}, connect:vi.fn()};
  }
  function source() {
    const node = Object.assign(new EventTarget(), {buffer:null as AudioBuffer|null, connect:vi.fn(),disconnect:vi.fn(),
      start:vi.fn(), stop:vi.fn(), onended:null as (()=>void)|null});
    node.stop.mockImplementation(() => { node.onended?.(); node.dispatchEvent(new Event('ended')); });
    return node;
  }
  vi.stubGlobal('document',Object.assign(new EventTarget(),{hidden:false}));
  vi.stubGlobal('window',Object.assign(new EventTarget(),{setTimeout,clearTimeout,setInterval:vi.fn(),clearInterval:vi.fn()}));
  let decode = async () => mono(96000,48000);
  vi.stubGlobal('fetch',vi.fn(async () => ({ok:true,arrayBuffer:async () => new ArrayBuffer(8)})));
  vi.stubGlobal('AudioContext',class {
    currentTime = 1;
    state = 'running';
    createGain() { const node=gain(); gains.push(node); return node; }
    createBufferSource() { const node=source(); sources.push(node); return node; }
    createBuffer(_:number,n:number,rate:number) { return mono(n,rate); }
    decodeAudioData() { return decode(); }
    resume() { return new Promise(() => {}); }
    close() { return Promise.resolve(); }
  });
  const audio = createResortAudio('phone');
  void audio.unlock();
  return {audio, gains, sources, setDecoder(next:()=>Promise<AudioBuffer>) { decode=next; }};
}
it('routes speech through Voices, ducks music and releases on skip; interactions use Effects', async () => {
  const {audio,gains,sources} = installMixer(), started=vi.fn();
  expect(audio.playVoice('lefty','Here you are!',started)).toBe(cast.speakers.lefty.caption);
  await vi.waitFor(()=>expect(started).toHaveBeenCalledOnce());
  expect(sources[0]!.connect).toHaveBeenCalledWith(gains[3]);
  expect(gains[6]!.gain.setTargetAtTime).toHaveBeenCalledWith(.72,1,.04);
  audio.stopVoice();
  expect(sources[0]!.stop).toHaveBeenCalledOnce();
  expect(gains[6]!.gain.setTargetAtTime).toHaveBeenLastCalledWith(1,1,.15);
  expect(audio.playInteraction('pie-open')).toContain('rustle');
  await vi.waitFor(()=>expect(sources[1]?.connect).toHaveBeenCalledWith(gains[2]));
  audio.dispose();
});
it('keeps the caption when rotation interrupts a cold enforcer line', async () => {
  const {audio,sources}=installMixer(), started=vi.fn();
  audio.playVoice('lefty','Would you look at the time?',started);
  audio.silenceVoice();
  await Promise.resolve();
  expect(started).toHaveBeenCalledOnce();
  expect(sources).toHaveLength(0);
  audio.dispose();
});
it('skips an undecoded line, never replays speech across mute and starts captions when speech is silent', async () => {
  const {audio,sources,setDecoder}=installMixer();
  let ready!: (sheet:AudioBuffer)=>void;
  const pending = new Promise<AudioBuffer>(resolve=>{ ready=resolve; });
  setDecoder(()=>pending);
  const first = vi.fn(), second = vi.fn(), third = vi.fn();
  audio.playVoice('mrs-tusk','First line.',first);
  audio.stopVoice();
  audio.playVoice('mrs-tusk','Second line.',second);
  const mix = {master:1,music:1,effects:1,voices:0,ambience:1,ui:1,mono:false,muted:false};
  audio.setVolumes(mix);
  expect(second).toHaveBeenCalledOnce();
  expect(audio.playVoice('lefty','Third line.',third)).toContain('Lefty');
  expect(third).toHaveBeenCalledOnce();
  audio.setVolumes({...mix,voices:1});
  ready(mono(96000,48000));
  await new Promise(resolve=>setTimeout(resolve,0));
  expect(first).not.toHaveBeenCalled();
  expect(sources).toHaveLength(0);
  audio.dispose();
});
