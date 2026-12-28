import { afterEach, expect, it, vi } from 'vitest';
import manifest from '../../audio/cues.json' with { type: 'json' };
import { debtArrangement, ending } from '../../src/audio/debt-score.ts';
import { heatArrangement } from '../../src/audio/heat-score.ts';
import { openSynth } from '../../src/audio/midi-theme.ts';

// A single marked event per MIDI input isolates the live deck's clock. The
// real MIDI content, including tempo maps, is validated by audio:check.
const trace = vi.hoisted(() => ({
  messages: vi.fn<(data:number[], offset:number, when:{time:number})=>void>(), gain: vi.fn(),
}));
vi.mock('../../src/core/assets.ts', () => ({ assetUrl: (path: string) => path }));
vi.mock('spessasynth_lib', () => ({
  MIDIData: { fromArrayBuffer: () => ({
    tracks:[{events:[{statusByte:144, ticks:1, data:[64,84]}]}], midiTicksToSeconds: (n:number) => n,
  }) },
  WorkletSynthesizer: class {
    setLogLevel = vi.fn(); setSystemParameter = vi.fn(); addNewChannel = vi.fn(); connect = vi.fn();
    destroy = vi.fn(); sendMessage = trace.messages; controllerChange = vi.fn();
    soundBankManager = { addSoundBank:vi.fn() };
    midiChannels = Array.from({ length:32 }, (_, channel) => ({
      setDrums: vi.fn(), setSystemParameter: (_:string, value:number) => trace.gain(channel, value),
    }));
  },
}));
afterEach(() => vi.unstubAllGlobals());

it('keeps Heat and baritone channels separate, speeds the reed with the band and never loops the piano', async () => {
  vi.stubGlobal('fetch', async () => ({ok:true, arrayBuffer:async () => new ArrayBuffer(8)}));
  const ctx = { audioWorklet: { addModule:vi.fn() } } as unknown as AudioContext;
  const life = new AbortController();
  const load = await openSynth(ctx, {} as GainNode, 'house.sf3', 24, life.signal, vi.fn());
  const pit = manifest.cues.find(c => c.id === 'main_pit')!;
  const theme = await load(debtArrangement(pit, heatArrangement(pit,75)), life.signal);
  const deck = theme.start(0,0,1);
  trace.gain.mockClear();
  deck.setMotifGain!(.45);
  expect(trace.gain.mock.calls).toEqual([[23,.45]]);
  deck.tick(0,1.1);
  const sent = trace.messages.mock.calls;
  expect(sent.map(([data]) => data[0])).toEqual([144,151,150]);
  expect(sent[1]![2].time).toBeCloseTo(1/1.06);
  deck.stop();
  trace.messages.mockClear();
  const last = (await load(ending,life.signal)).start(2,0,0);
  last.tick(2,120);
  last.tick(120,240);
  expect(trace.messages).toHaveBeenCalledOnce();
  life.abort();
});
