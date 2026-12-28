import { assetUrl } from '../core/assets.ts';
import { shorten } from './heat-score.ts';

export interface Cue {
  id: string;
  midi: string;
  fallback: { opus: string; aac: string };
  meter: number[];
  tempoBpm: number;
  bars: number;
  status: string;
  trigger?: string;
  loop?: boolean;
  overlay?: Cue;
  motif?: Cue;
  speed?: number;
}

export type MusicMode = 'midi' | 'opus' | 'aac';
export interface Deck {
  tick(now: number, until: number): void;
  setMotifGain?(level: number): void;
  fadeOut(start: number, end: number): void;
  stop(): void;
}
export interface Theme {
  mode: MusicMode;
  start(at: number, fade: number, slot: number): Deck;
}

export const barSeconds = (cue: Cue) => 60 / cue.tempoBpm * cue.meter[0]! * 4 / cue.meter[1]!;
export function nextBar(origin: number, bar: number, after: number) {
  return origin + Math.max(1, Math.ceil((after - origin) / bar)) * bar;
}
export async function audioBytes(path: string, signal: AbortSignal) {
  const response = await fetch(assetUrl(path.replace(/^public\/assets\//, '')), { signal });
  if (!response.ok) throw new Error(`Music asset unavailable (${response.status})`);
  return response.arrayBuffer();
}

// The sparse baritone is mono and low in register. Keep just 16–24 kHz for
// this extra voice on the render path, filtering before dropping samples.
function reed(ctx: AudioContext, decoded: AudioBuffer, speed: number) {
  const step = Math.floor(decoded.sampleRate / 16000);
  let buffer = decoded;
  if (step > 1) {
    buffer = ctx.createBuffer(1, Math.floor(decoded.length / step), decoded.sampleRate / step);
    const input = decoded.getChannelData(0), out = buffer.getChannelData(0);
    for (let i = 0, j = 0; i < out.length; i++) {
      let sum = 0;
      for (let n = 0; n < step; n++) sum += input[j++]!;
      out[i] = sum / step;
    }
  }
  shorten(buffer.getChannelData(0), buffer.sampleRate, speed);
  return buffer;
}

export async function renderedTheme(ctx: AudioContext, bus: GainNode, cue: Cue, signal: AbortSignal): Promise<Theme> {
  for (const mode of ['opus', 'aac'] as const) {
    try {
      const decode = async (part: Cue) => ctx.decodeAudioData(await audioBytes(part.fallback[mode], signal));
      const [buffer, overlay, part] = await Promise.all([decode(cue), cue.overlay && decode(cue.overlay),
        cue.motif && decode(cue.motif)]);
      signal.throwIfAborted();
      const motif = part && reed(ctx, part, cue.tempoBpm / cue.motif!.tempoBpm);
      // Mix the mono fallback once. Only the final buffer survives the load.
      if (overlay) {
        const target = buffer.getChannelData(0), source = overlay.getChannelData(0);
        const length = Math.min(shorten(target, buffer.sampleRate, cue.speed ?? 1), source.length);
        for (let i = 0; i < length; i++) target[i] = .85 * (target[i]! + source[i]!);
      }
      return { mode, start(at, fade) {
        const gain = ctx.createGain(), source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = cue.loop !== false;
        if (source.loop) source.loopEnd = Math.min(buffer.duration / (cue.speed ?? 1), barSeconds(cue) * cue.bars);
        source.connect(gain).connect(bus);
        gain.gain.setValueAtTime(fade ? 0 : 1, at);
        if (fade) gain.gain.linearRampToValueAtTime(1, at + fade);
        source.start(at);
        let stem: AudioBufferSourceNode | undefined, level: GainNode | undefined;
        if (motif) {
          stem = ctx.createBufferSource(); level = ctx.createGain();
          stem.buffer = motif; stem.loop = true; stem.loopEnd = source.loopEnd;
          level.gain.value = 0;
          stem.connect(level).connect(gain);
          stem.start(at);
        }
        return {
          tick() {},
          setMotifGain(value) { level?.gain.setTargetAtTime(value, ctx.currentTime, .06); },
          fadeOut(start, end) {
            gain.gain.setValueAtTime(1, start);
            gain.gain.linearRampToValueAtTime(0, end);
          },
          stop() {
            stem?.stop(); stem?.disconnect(); level?.disconnect();
            source.stop(); source.disconnect(); gain.disconnect();
          },
        };
      } };
    } catch (error) {
      if (signal.aborted || mode === 'aac') throw error;
    }
  }
  throw new Error('No music render available');
}
