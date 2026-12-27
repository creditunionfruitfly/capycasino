import sheet from '../../audio/labor-foley.json' with { type: 'json' };

export const laborSheet = sheet.path;
export type LaborSound = keyof typeof sheet.clips;
export function isLaborSound(id: string): id is LaborSound {
  return Object.hasOwn(sheet.clips, id);
}
export function laborCaption(id: LaborSound) { return sheet.clips[id].caption; }
export function laborClip(id: LaborSound) {
  const {startFrame, frames} = sheet.clips[id];
  return { path: sheet.path, offset: startFrame / sheet.sampleRate, duration: frames / sheet.sampleRate };
}

// A pour can outlast the recorded stream. Loop only that slice of the sheet
// and taper both edges, including an interruption between browser frames.
export function pour(context: AudioContext, bus: GainNode, buffer: AudioBuffer) {
  const source = context.createBufferSource(), gate = context.createGain();
  const {offset, duration} = laborClip('seedling-pour');
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = offset;
  source.loopEnd = offset + duration;
  source.connect(gate).connect(bus);
  source.onended = () => { source.disconnect(); gate.disconnect(); };
  gate.gain.setValueAtTime(0, context.currentTime);
  gate.gain.linearRampToValueAtTime(1, context.currentTime + .008);
  source.start(0, offset);
  return () => {
    const now = context.currentTime;
    gate.gain.cancelScheduledValues(now);
    gate.gain.setValueAtTime(gate.gain.value, now);
    gate.gain.linearRampToValueAtTime(0, now + .01);
    source.stop(now + .01);
  };
}
