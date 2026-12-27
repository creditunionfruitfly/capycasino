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
  overlay?: Cue;
  speed?: number;
}

export type MusicMode = 'midi' | 'opus' | 'aac';
export interface Deck {
  tick(now: number, until: number): void;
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

export async function renderedTheme(ctx: AudioContext, bus: GainNode, cue: Cue, signal: AbortSignal): Promise<Theme> {
  for (const mode of ['opus', 'aac'] as const) {
    try {
      const decode = async (part: Cue) => ctx.decodeAudioData(await audioBytes(part.fallback[mode], signal));
      const [buffer, overlay] = await Promise.all([decode(cue), cue.overlay && decode(cue.overlay)]);
      signal.throwIfAborted();
      // Mix the mono fallback once. Only the final buffer survives the load.
      if (overlay) {
        const target = buffer.getChannelData(0), source = overlay.getChannelData(0);
        const length = Math.min(shorten(target, buffer.sampleRate, cue.speed ?? 1), source.length);
        for (let i = 0; i < length; i++) target[i] = .85 * (target[i]! + source[i]!);
      }
      return { mode, start(at, fade) {
        const gain = ctx.createGain(), source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopEnd = Math.min(buffer.duration / (cue.speed ?? 1), barSeconds(cue) * cue.bars);
        source.connect(gain).connect(bus);
        gain.gain.setValueAtTime(fade ? 0 : 1, at);
        if (fade) gain.gain.linearRampToValueAtTime(1, at + fade);
        source.start(at);
        return {
          tick() {},
          fadeOut(start, end) {
            gain.gain.setValueAtTime(1, start);
            gain.gain.linearRampToValueAtTime(0, end);
          },
          stop() { source.stop(); source.disconnect(); gain.disconnect(); },
        };
      } };
    } catch (error) {
      if (signal.aborted || mode === 'aac') throw error;
    }
  }
  throw new Error('No music render available');
}
