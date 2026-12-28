import { expect, it } from 'vitest';
import heat from '../../data/heat.json' with { type: 'json' };
import crew from '../../data/resort-staff.json' with { type: 'json' };
import { PlayClock } from '../../src/core/clock.ts';
import { voiceLineTiming } from '../../src/audio/dialogue.ts';
import { heatBoss, response, roomTime, staffLine, type HeatView } from '../../src/heat/encounter-model.ts';

const seat = { phase: 'notice', seated: true, ticks: 0, heat: 25 } as const;
const ids = (view: HeatView, confirm = false) => response(view, confirm).choices.filter(c => !c.disabled).map(c => c.id);
it('matches the roster on shift boundaries and keeps a chosen speaker across the escort', () => {
  const shift = crew.bossShiftSeconds * PlayClock.hz;
  expect([0, shift - 1, shift, shift * 2].map(heatBoss)).toEqual(['mrs-tusk', 'mrs-tusk', 'mr-marlowe', 'mrs-tusk']);
  expect(staffLine({ ...seat, ticks: shift, phase: 'escort', boss: 'mrs-tusk' }).id).toBe('mrs-tusk');
  for (const phase of ['notice','watch','backoff','host','surround','escort','room','release'] as const) {
    for (const ticks of [0, shift]) {
      const { id, line } = staffLine({ ...seat, phase, ticks });
      const timing = voiceLineTiming(id, line);
      expect(timing.reveals.at(-1)?.end).toBe(line.length);
      if (phase === 'surround' || phase === 'escort') expect(timing.durationMs).toBeLessThan(5000);
    }
  }
});
it('describes every signal and only offers actions the current seat can take', () => {
  const signals = Object.keys(heat.signals) as (keyof typeof heat.signals)[];
  const reasons = signals.map(signal => response({ ...seat, signal }, false).reason);
  expect(reasons.every(Boolean)).toBe(true);
  expect(new Set(reasons).size).toBe(signals.length);
  for (const phase of ['notice', 'watch', 'backoff', 'host'] as const) {
    expect(ids({ ...seat, phase, seated: false })).toEqual(['continue']);
  }
  expect(ids(seat)).toEqual(['continue', 'leave']);
  expect(ids({ ...seat, phase: 'backoff', flatCents: 500 })).toEqual(['flat', 'leave']);
  expect(ids({ ...seat, phase: 'backoff', flatCents: 0 })).toEqual(['leave']);
  expect(ids({ ...seat, phase: 'host' })).toEqual(['leave']);
  for (const phase of ['surround', 'escort'] as const) expect(ids({ ...seat, phase })).toEqual([]);
});
it('gives each shift its own words for the cause of a backoff and Doze a second crossword', () => {
  for (const boss of ['mrs-tusk', 'mr-marlowe'] as const) {
    const report = { ...seat, phase: 'backoff', boss, heat: 75 } as const;
    const variants = (['luck','edgeSortRequest','indexPlay','tableHopping','holeCard'] as const)
      .map(signal => staffLine({ ...report, signal }).line);
    expect(new Set(variants).size).toBe(variants.length);
    const order = staffLine({ ...report, phase: 'surround', heat: 100, repeat: true });
    expect(voiceLineTiming(order.id, order.line).durationMs).toBeLessThan(5000);
    expect(staffLine({ ...seat, boss, signal: 'luck' }).line).not.toBe(staffLine({ ...seat, boss }).line);
  }
  expect(staffLine({ ...seat, phase: 'host', signal: 'swoop' }).line).toContain('warm');
  expect(staffLine({ ...seat, phase: 'room', repeat: true }).line).toContain('Eight letters');
  expect(staffLine({ ...seat, phase: 'release', repeat: true }).line).toContain('Patience');
});

it('keeps the last second visible and quotes the resulting wallet before a paid skip', () => {
  const cost = heat.timeOut.skipCost * 100;
  const room = { ...seat, phase: 'room', balanceCents: cost } as const;
  expect([0, 1, 30, 31, 9000].map(roomTime)).toEqual(['00:00','00:01','00:01','00:02','05:00']);
  expect(ids(room)).toEqual(['pause', 'offer']);
  expect(ids({ ...room, paused: true })).toEqual(['resume', 'offer']);
  expect(ids({ ...room, balanceCents: cost - 1 }, true)).toEqual(['pause']);
  expect(ids(room, true)).toEqual(['skip', 'back']);
  expect(response({ ...room, balanceCents: cost + 24 }, true).reason).toContain('CB$ 0.24');
  expect(ids({ ...room, error: 'Save failed' }, true)).toEqual(['retry']);
  expect(ids({ ...room, phase: 'release' }, true)).toEqual(['continue']);
});
