import { expect, it } from 'vitest';
import manifest from '../../audio/cues.json' with { type: 'json' };
import renders from '../../audio/score-render.json' with { type: 'json' };
import { battleStings, debtArrangement, debtCaption, debtLevel, duel, ending } from '../../src/audio/debt-score.ts';
import { voiceLineTiming, voiceSpeaker } from '../../src/audio/dialogue.ts';
import { heatArrangement } from '../../src/audio/heat-score.ts';
import { barSeconds, type Cue } from '../../src/audio/music.ts';

it('fits the room-specific reed over every level of Heat under the Low synth cap', () => {
  const measured: Record<string, {voices:number}> = renders.renders;
  for (const base of manifest.cues) {
    if (base.trigger !== 'zone') {
      expect(debtArrangement(base, base)).toBe(base);
      continue;
    }
    for (const heat of [0, 25, 50, 75]) {
      const lead = heatArrangement(base, heat), cue = debtArrangement(base, lead);
      expect(debtArrangement(base, lead)).toBe(cue);
      expect(cue.overlay).toBe(lead.overlay);
      expect(cue.motif!.id).toBe('debt_red_' + base.id);
      expect(cue.motif!.bars).toBe(lead.bars);
      expect(barSeconds(cue.motif!) / (cue.speed ?? 1)).toBeCloseTo(barSeconds(cue));
      const voices = (part?: Cue) => part ? measured[part.midi]!.voices : 0;
      expect(voices(cue) + voices(cue.overlay) + voices(cue.motif)).toBeLessThanOrEqual(manifest.voiceCaps.lowPhone);
    }
  }
});

it('grows with tier and proximity, then yields to the mambo and one unlooped ending', () => {
  expect(debtLevel(0, 1, 'floor')).toBe(0);
  for (const tier of [1, 2, 3]) {
    expect(debtLevel(tier, 0, 'floor')).toBeGreaterThan(debtLevel(tier-1, 0, 'floor'));
    expect(debtLevel(tier, 1, 'floor')).toBeGreaterThan(debtLevel(tier, 0, 'floor'));
    expect(debtLevel(tier, 1, 'approach')).toBeLessThan(1);
    for (const mode of ['quiet', 'battle', 'ending'] as const) expect(debtLevel(tier, 1, mode)).toBe(0);
  }
  expect(duel).toMatchObject({tempoBpm:180, loop:true});
  expect(ending).toMatchObject({timing:'free', loop:false});
  expect(debtCaption('ending')).toContain('one low trombone');
  expect(new Set(Object.values(battleStings).map(c => c.caption)).size).toBe(3);
});

it('voices the five opponents, lender and host through separate captioned instruments', () => {
  const ids = ['mudslide','pinstripe','knuckles','lefty','accountant','the-big-cheese','primrose'];
  const instruments = ids.map(id => {
    const voice = voiceSpeaker(id)!;
    expect(voice.caption).toContain(voice.name);
    expect(voiceLineTiming(id, 'Your move.').reveals.at(-1)?.end).toBe(10);
    return 'path' in voice ? voice.sha256 : voice.generate;
  });
  expect(new Set(instruments).size).toBe(ids.length);
});
