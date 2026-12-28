import { expect, it, vi } from 'vitest';
import cast from '../../audio/dialogue.json' with { type: 'json' };
import lines from '../../data/heat-dialogue.json' with { type: 'json' };
import { renderVoiceLine, voiceLineTiming, voiceSpeaker } from '../../src/audio/dialogue.ts';
import { heatCaptions, heatClip, heatVoices } from '../../src/audio/heat-foley.ts';

const context = {
  createBuffer(_: number, length: number, sampleRate: number): AudioBuffer {
    const data = new Float32Array(length);
    return { getChannelData: () => data, sampleRate, duration: length / sampleRate, length,
      numberOfChannels: 1, copyFromChannel: vi.fn(), copyToChannel: vi.fn() };
  },
};

function audible(buffer: AudioBuffer) {
  let peak = 0, energy = 0;
  for (const sample of buffer.getChannelData(0)) {
    peak = Math.max(peak, Math.abs(sample));
    energy += sample ** 2;
  }
  expect(Math.sqrt(energy / buffer.length)).toBeGreaterThan(.012);
  expect(peak).toBeLessThan(.75);
}

it('times the staff voices to the recorded cast, punctuation and complete transcript', () => {
  for (const id of ['primrose', 'officer-doze', 'dealer'] as const) {
    const speaker = heatVoices[id], sheet = speaker.generate(context);
    expect(voiceSpeaker(id)?.caption).toContain(speaker.name);
    expect(sheet.length).toBe(cast.frames.reduce((a, b) => a + b, 0));
    for (const line of id === 'dealer' ? ['Checks play.'] : Object.values(lines[id])) {
      const timing = voiceLineTiming(id, line);
      expect(timing.reveals.at(-1)?.end).toBe(line.length);
      if (id === 'dealer') {
        expect(timing.durationMs).toBeLessThan(700);
        expect(timing.reveals.map(mark => mark.end)).toEqual([3, 7, 12]);
      }
      const rendered = renderVoiceLine(context, sheet, timing);
      expect(Math.abs(rendered.duration * 1000 - timing.durationMs)).toBeLessThan(.05);
      audible(rendered);
    }
  }
  const phrase = 'After you.';
  expect(voiceLineTiming('officer-doze', phrase).durationMs).toBeGreaterThan(voiceLineTiming('primrose', phrase).durationMs);
});

it('generates the short captioned radio and paper effects deterministically with clean edges', () => {
  for (const id of ['radio', 'newspaper'] as const) {
    const clip = heatClip(context, id), samples = clip.getChannelData(0);
    expect(heatCaptions[id]).toContain(id);
    expect(clip.duration).toBeLessThan(.65);
    expect(Math.abs(samples[0]!)).toBe(0);
    expect(Math.abs(samples.at(-1)!)).toBe(0);
    expect(samples).toEqual(heatClip(context, id).getChannelData(0));
    audible(clip);
  }
});
