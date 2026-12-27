import { MIDIData, WorkletSynthesizer } from 'spessasynth_lib';
import workletUrl from 'spessasynth_lib/dist/spessasynth_processor.min.js?url';
import { audioBytes, barSeconds, type Cue, type Theme } from './music.ts';

export async function openSynth(ctx: AudioContext, bus: GainNode, bank: string, cap: number, signal: AbortSignal, onFailure: () => void) {
  const [, bytes] = await Promise.all([ctx.audioWorklet.addModule(workletUrl), audioBytes(bank, signal)]);
  signal.throwIfAborted();
  const synth = new WorkletSynthesizer(ctx, {
    eventsEnabled: false, convolverMode: false, decodedSampleBudget: 4 * 1024 * 1024,
    audioNodeCreators: { worklet(context, name, options) {
      const node = new AudioWorkletNode(context, name, options);
      node.addEventListener('processorerror', onFailure, { once: true });
      return node;
    } },
  });
  const destroy = () => synth.destroy();
  signal.addEventListener('abort', destroy, { once: true });
  try {
    await synth.isReady;
    synth.setLogLevel(false, false, false);
    synth.setSystemParameter('voiceCap', cap);
    for (let channel = 0; channel < 16; channel++) synth.addNewChannel();
    await synth.soundBankManager.addSoundBank(bytes, 'resort');
    signal.throwIfAborted();
    synth.connect(bus);
  } catch (error) {
    signal.removeEventListener('abort', destroy);
    if (!signal.aborted) destroy();
    throw error;
  }

  return async function load(cue: Cue, request: AbortSignal): Promise<Theme> {
    async function read(part: Cue, shift: number, speed: number) {
      const midi = MIDIData.fromArrayBuffer(await audioBytes(part.midi, request));
      return midi.tracks.flatMap(track => track.events)
        .filter(event => event.statusByte >= 0x80 && event.statusByte < 0xf0)
        .map(event => ({ time: midi.midiTicksToSeconds(event.ticks) / speed,
          bytes: [event.statusByte + shift, ...event.data] }));
    }
    // In the authored overlays channels 0 and 9 become 6 and 15. Both parts
    // run in one deck, on one loop clock and under the existing voice cap.
    const [lead, layer] = await Promise.all([read(cue, 0, cue.speed ?? 1), cue.overlay ? read(cue.overlay, 6, 1) : []]);
    const events = lead.concat(layer).sort((a, b) => a.time - b.time);
    if (!events.length) throw new Error('Empty MIDI theme');
    const channels = [...new Set(events.map(event => event.bytes[0]! & 15))];
    const duration = barSeconds(cue) * cue.bars;

    return { mode: 'midi', start(at, fade, slot) {
      const offset = slot * 16;
      let index = 0, loop = at, fadeOutAt = Infinity, ends = Infinity, lastGain = -1;
      function gain(value: number) {
        if (lastGain === value) return;
        lastGain = value;
        for (const ch of channels) synth.midiChannels[offset + ch]!.setSystemParameter('gain', value);
      }
      for (const ch of channels) {
        synth.controllerChange(offset + ch, 121, 0);
        synth.midiChannels[offset + ch]!.setDrums(ch === 9 || ch === 15);
      }
      gain(fade ? 0 : 1);
      return {
        tick(now, until) {
          const up = fade ? Math.max(0, (now - at) / fade) : 1;
          const down = now < fadeOutAt ? 1 : Math.max(0, (ends - now) / (ends - fadeOutAt));
          gain(Math.min(1, up, down));
          while (loop + events[index]!.time < Math.min(ends, until)) {
            const event = events[index++]!;
            synth.sendMessage(event.bytes, offset, { time: loop + event.time });
            if (index === events.length) { index = 0; loop += duration; }
          }
        },
        fadeOut(start, end) { fadeOutAt = start; ends = end; },
        stop() {
          gain(0);
          for (const ch of channels) synth.controllerChange(offset + ch, 120, 0);
        },
      };
    } };
  };
}
