import cast from '../../audio/dialogue.json' with { type: 'json' };
import { heatVoices } from './heat-foley.ts';

export const voiceProfiles = { ...cast.speakers, ...heatVoices };
type SpeakerId = keyof typeof voiceProfiles;
export function isVoiceSpeaker(value: string): value is SpeakerId {
  return Object.hasOwn(voiceProfiles, value);
}
export function voiceSpeaker(id: string) { return isVoiceSpeaker(id) ? voiceProfiles[id] : undefined; }

interface Syllable { atMs: number; end: number; unit: number; rate: number; gain: number }
const offsets: number[] = [];
let frames = 0;
for (const count of cast.frames) { offsets.push(frames); frames += count; }

/** Every reveal ends on a complete code point. Commas, clauses and questions shape the same clock as the voice. */
export function voiceLineTiming(id: string, line: string) {
  const profile = voiceSpeaker(id);
  const reveals: Syllable[] = [];
  let atMs = 0, durationMs = 0, hash = 2166136261;
  for (const letter of id + line) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  if (profile) for (const match of line.matchAll(/\S+\s*/gu)) {
    const word = match[0].trimEnd(), chars = Array.from(word);
    const length = chars.filter(c => /[\p{L}\p{N}]/u.test(c)).length;
    const count = Math.max(1, Math.ceil(length / 4));
    let end = match.index, prior = 0;
    for (let n = 0; n < count; n++) {
      const boundary = Math.round(chars.length * (n + 1) / count);
      end += chars.slice(prior, boundary).join('').length;
      prior = boundary;
      const last = n === count - 1;
      if (last) end = match.index + match[0].length;
      hash = Math.imul(hash, 1664525) + 1013904223 | 0;
      const unit = (hash >>> 8) % cast.frames.length;
      const punctuation = last ? word.replace(/[”’"')\]]+$/u, '').slice(-1) : '';
      const contour = punctuation === '?' ? 1.18 : /[.!…]/.test(punctuation) ? .88 : 1;
      const rate = profile.speed * contour * (.93 + ((hash >>> 24) / 255) * .18);
      const gain = punctuation === '!' ? 1.08 : n === 0 ? .97 : .82;
      reveals.push({atMs, end, unit, rate, gain});
      durationMs = atMs + 1000 * cast.frames[unit]! / (cast.sampleRate * rate);
      const breath = /[.!?…]/.test(punctuation) ? 156 : /[,;:—]/.test(punctuation) ? 98 : last ? 28 : 7;
      atMs = durationMs + breath / profile.speed;
    }
  }
  return {durationMs, reveals};
}

export function renderVoiceLine(ctx: Pick<AudioContext, 'createBuffer'>, sheet: AudioBuffer, line: ReturnType<typeof voiceLineTiming>) {
  const rate = cast.sampleRate;
  const output = ctx.createBuffer(1, Math.max(1, Math.ceil(line.durationMs * rate / 1000)), rate);
  const samples = output.getChannelData(0), source = sheet.getChannelData(0);
  const resample = sheet.sampleRate / rate;
  for (const {unit, atMs, rate: playbackRate, gain} of line.reveals) {
    const start = offsets[unit]! * resample, length = cast.frames[unit]!;
    const at = Math.round(atMs * rate / 1000);
    const count = Math.min(samples.length - at, Math.floor(length / playbackRate));
    for (let i = 0; i < count; i++) {
      const index = start + i * playbackRate * resample, whole = Math.floor(index);
      const first = source[whole] ?? 0, second = source[whole + 1] ?? first;
      samples[at + i] = gain * (first + (second - first) * (index - whole));
    }
  }
  return output;
}
