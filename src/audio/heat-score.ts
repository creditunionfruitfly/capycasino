import manifest from '../../audio/cues.json' with { type: 'json' };
import heat from '../../data/heat.json' with { type: 'json' };
import type { Cue } from './music.ts';

export type HeatPhase = 'notice' | 'watch' | 'backoff' | 'host' | 'surround' | 'escort' | 'room' | 'release';
export const surround = manifest.layers.find(layer => layer.id === 'surround')!;
export const release = manifest.stingers.find(cue => cue.id === 'timeout_release')!;
const layers = manifest.layers as Array<{ id: string; variants?: Record<string, Cue> }>;
const variants = (name: string) => layers.find(layer => layer.id === name)!.variants!;
const brass = variants('heat_25'), minor = variants('heat_50'), bass = variants('heat_75');
const arrangements = new Map<string, Cue>();

/** Only zone loops have companion parts. Keep catalog identities stable across
 * visits so leaving a job can recover the exact deck even when offline. */
export function heatArrangement(base: Cue, value: number): Cue {
  const { noticed, watched, backedOff } = heat.thresholds;
  if (base.trigger !== 'zone' || value < noticed) return base;
  const layer = (value >= backedOff ? bass : value >= watched ? minor : brass)[base.id];
  if (!layer) return base;
  const cached = arrangements.get(layer.id);
  if (cached) return cached;
  const lead = value >= watched ? minor[base.id]! : base;
  const cue = { ...lead, id: layer.id, trigger: base.trigger,
    overlay: lead === layer ? undefined : layer,
    speed: layer.tempoBpm / lead.tempoBpm, tempoBpm: layer.tempoBpm };
  arrangements.set(layer.id, cue);
  return cue;
}

/** The bass part was recorded at the faster tempo. Preserve pitch in the
 * companion render by overlapping short grains, splicing at the closest
 * waveform match. The destination trails the read heads so this runs in place. */
export function shorten(samples: Float32Array, rate: number, speed: number) {
  if (speed <= 1) return samples.length;
  const hop = Math.round(rate * .12), overlap = Math.round(rate * .014), search = Math.round(rate * .003);
  const end = Math.floor(samples.length / speed);
  let previous = 0;
  for (let i = hop; i < end; i += hop) {
    const target = Math.round(i * (speed - 1));
    let best = Math.min(target, samples.length - end), error = Infinity;
    if (i + hop + overlap < end) {
      for (let shift = Math.max(0, target - search); shift <= Math.min(target + search, samples.length - end); shift += 2) {
        let sum = 0;
        for (let j = i; j < i + overlap; j += 8) {
          sum += (samples[j + previous]! - samples[j + shift]!) ** 2;
          if (sum >= error) break;
        }
        if (sum < error) { error = sum; best = shift; }
      }
    } else best = samples.length - end;
    const boundary = Math.min(end, i + overlap);
    for (let j = i; j < boundary; j++) {
      const f = (j - i) / overlap;
      samples[j] = samples[j + previous]! * (1 - f) + samples[j + best]! * f;
    }
    samples.copyWithin(boundary, boundary + best, Math.min(end, i + hop) + best);
    previous = best;
  }
  return end;
}
