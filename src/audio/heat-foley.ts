import cast from '../../audio/dialogue.json' with { type: 'json' };
const { frames, sampleRate } = cast;

type Writer = Pick<AudioContext, 'createBuffer'>;
const turn = 2 * Math.PI;
function breath(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
}

// The same frame index as the recorded cast. A pair of moving vowel resonances
// follow a voiced pulse. Primrose glides up quickly, Doze lets each vowel sag.
function syllables(ctx: Writer, host: boolean) {
  const sheet = ctx.createBuffer(1, frames.reduce((sum, n) => sum + n, 0), sampleRate);
  const pcm = sheet.getChannelData(0), noise = breath(host ? 107 : 583);
  let start = 0;
  for (const [unit, length] of frames.entries()) {
    const first = [710, 340, 530, 390][unit % 4]!, second = [1220, 2110, 1490][unit % 3]!;
    let phase = 0, a = 0, b = 0, c = 0, d = 0, low = 0, high = 0, energy = 0, peak = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate, u = i / (length - 1), open = Math.min(1, t / (host ? .032 : .065));
      const bend = (unit % 3 - 1) * .06 + (host ? .12 * u : -.13 * u) + .03 * Math.sin(turn * 5 * t);
      phase = (phase + (host ? 192 : 127) * (1 + bend) / sampleRate) % 1;
      const pulse = (phase < .56 ? Math.sin(Math.PI * phase / .56) ** 2 : 0) - .28;
      const air = noise(), excitation = (.3 + .7 * open) * pulse + (host ? .04 : .11) * air;
      if (!(i % 16)) {
        const k = turn * (host ? 1.09 : .85) / sampleRate;
        low = 2 * .987 * Math.cos(k * (310 + (first - 310) * open));
        high = 2 * .98 * Math.cos(k * (990 + (second - 990) * open));
      }
      const v1 = .013 * excitation + low * a - .987 ** 2 * b;
      const v2 = .02 * excitation + high * c - .98 ** 2 * d;
      b = a; a = v1;
      d = c; c = v2;
      const attack = unit % 3 === 1 ? .13 * air * (1 - open) : 0;
      const value = (a + .78 * c + attack) * Math.min(1, t / .012, (1 - u) * 4);
      pcm[start + i] = value;
      energy += value * value;
      peak = Math.max(peak, Math.abs(value));
    }
    const gain = Math.min(.095 / Math.sqrt(energy / length), .62 / peak);
    for (let i = start; i < start + length; i++) pcm[i] = pcm[i]! * gain;
    start += length;
  }
  return sheet;
}

export const heatVoices = {
  primrose: { name: 'Primrose', caption: '[Primrose: bright, buoyant chirrups]', speed: 1.08,
    generate: (ctx: Writer) => syllables(ctx, true) },
  'officer-doze': { name: 'Officer Doze', caption: '[Officer Doze: drowsy, airy grumbles]', speed: .83,
    generate: (ctx: Writer) => syllables(ctx, false) },
};

export const heatCaptions = { radio: '[radio chimes]', newspaper: '[newspaper rustles]' };
export type HeatSound = keyof typeof heatCaptions;
export function isHeatSound(value: string): value is HeatSound { return Object.hasOwn(heatCaptions, value); }

// One short radio squelch enclosing a single chirp, or two strokes of newsprint.
// Both are generated on demand from seeded breath, without a network round trip.
export function heatClip(ctx: Writer, sound: HeatSound) {
  const radio = sound === 'radio', noise = breath(487);
  const output = ctx.createBuffer(1, Math.round(sampleRate * (radio ? .39 : .62)), sampleRate);
  const pcm = output.getChannelData(0);
  let previous = 0, filtered = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / sampleRate, white = noise();
    filtered += .4 * (white - filtered);
    const hiss = filtered - previous;
    previous = filtered;
    const edge = Math.min(1, t * 150, (pcm.length - i - 1) * 150 / sampleRate);
    if (radio) {
      const bell = Math.max(0, Math.min(1, (t - .05) * 120, (.29 - t) * 16));
      const squelch = Math.exp(-44 * t) + Math.exp(-45 * Math.abs(t - .305));
      pcm[i] = edge * (.24 * hiss * squelch + .115 * bell * Math.sin(turn * t * (968 + 135 * t)));
    } else {
      const page = Math.exp(-18 * Math.abs(t - .105)) + .7 * Math.exp(-10 * Math.abs(t - .353));
      const crease = Math.sin(turn * (97 + 54 * t) * t) ** 12;
      pcm[i] = edge * page * (.21 + .34 * crease) * hiss;
    }
  }
  return output;
}
