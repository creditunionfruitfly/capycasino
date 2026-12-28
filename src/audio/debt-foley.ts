// Two soft heels on carpet, or the spring and catch of a pocket clasp.
// The noise belongs to the sound alone and never advances a game fork.
export function debtClip(ctx: Pick<AudioContext, 'createBuffer'>, sound: 'approach' | 'item') {
  const rate = 24000, step = sound === 'approach';
  const clip = ctx.createBuffer(1, rate * (step ? .72 : .24), rate);
  const out = clip.getChannelData(0);
  let seed = 175;
  for (const second of [false, true]) {
    const offset = second ? Math.floor(rate * (step ? .36 : .057)) : 0;
    const pitch = step ? (second ? 119 : 132) : (second ? 1710 : 2480);
    let filtered = 0;
    for (let i = offset; i < out.length; i++) {
      const t = (i - offset) / rate, phase = 2 * Math.PI * pitch * t;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      filtered += .13 * (noise - filtered);
      const body = step ? Math.sin(phase + .8 * Math.sin(42*t)) + filtered * 3
        : Math.sin(phase) + .46 * Math.sin(phase * 1.68) + (noise - filtered) * Math.exp(-t * 170);
      const env = Math.min(1, t * 900) * Math.exp(-t * (step ? 21 : 57));
      out[i] = out[i]! + (second ? .31 : .19) * env * body;
    }
  }
  return clip;
}
