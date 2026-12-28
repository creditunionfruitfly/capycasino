import { describe, expect, it } from 'vitest';
import jobs from '../../data/jobs.json' with { type: 'json' };
import { PlayerRun, freshRun, normalizeName, ticksPerMinute } from '../../src/core/player-run.ts';
import { SaveStore, migrateSave, type StoragePort } from '../../src/save/store.ts';

describe('player run', () => {
  it('names a new run, and resumes both legacy clocks with configured starting values', () => {
    const fresh = freshRun('hotel');
    expect(fresh).toMatchObject({ name: '', balanceCents: 10_000_000, heat: 0, consecutiveLosses: 0, ticks: 0 });
    expect(migrateSave({ schemaVersion: 0, seed: 'hotel', playSeconds: 5 })).toEqual({ ...fresh, ticks: 150 });
    expect(migrateSave({ schemaVersion: 1, seed: 'hotel', ticks: 97 })).toEqual({ ...fresh, ticks: 97 });
    const run = new PlayerRun(fresh);
    expect(run.lossesRemaining).toBe(3);
    expect(run.setName('  ')).toBe(false);
    expect(normalizeName('🌴'.repeat(15) + '👩‍🌾abc')).toBe('🌴'.repeat(15) + '👩‍🌾');
    expect(run.setName('   Pip   ')).toBe(true);
    expect(migrateSave(run.data)?.name).toBe('Pip');
    expect(fresh.name).toBe('');
  });

  it('migrates version two with a fresh Labor allowance and preserves every existing player field', () => {
    const player = { seed: 'legacy', name: 'Miso', ticks: 1900, balance: 99210.5,
      heat: 42, coolingTicks: 17, consecutiveLosses: 2 };
    const {balance,...stats} = player;
    expect(migrateSave({ ...player, schemaVersion: 2 })).toEqual({ ...stats, balanceCents:balance*100, wagers:{}, schemaVersion: 5,
      runNumber: 1, bestScoreCents: null,
      consecutiveLaborGigs: 0, lastLaborCompletionTick: 0 });
  });

  it('counts completed shifts across all jobs and restores a full allowance after one play hour', () => {
    let run = new PlayerRun(freshRun('labor'));
    expect(run.startLaborShift('griddle-stack')).toBeUndefined();
    run.setName('Cedar');
    expect(run.startLaborShift('missing-gig')).toBeUndefined();
    const abandoned = run.startLaborShift('griddle-stack')!;
    expect(run.startLaborShift('mop-sweep')).toBeUndefined();
    abandoned.abandon();
    const shiftTicks = 120 * 30;
    for (let i = 0; i < 10; i++) {
      const shift = run.startLaborShift(jobs.jobs[i % jobs.jobs.length]!.id)!;
      abandoned.abandon(); // A stale handle cannot cancel another gig.
      run.advanceTo(run.data.ticks + shiftTicks - 1, false);
      expect(abandoned.complete()).toBe(false);
      expect(shift.complete()).toBe(false);
      expect(run.data.consecutiveLaborGigs).toBe(i);
      run.advanceTo(run.data.ticks + 1, false);
      expect(shift.complete()).toBe(true);
      expect(shift.complete()).toBe(false);
      run = new PlayerRun(migrateSave(JSON.parse(JSON.stringify(run.data)))!);
      expect(run.data.consecutiveLaborGigs).toBe(i + 1);
    }
    const last = run.data.ticks;
    expect(run.laborCooldownTicks).toBe(108_000);
    for (const job of jobs.jobs) expect(run.startLaborShift(job.id)).toBeUndefined();
    run.advanceTo(last + 107_999, false);
    run = new PlayerRun(migrateSave(run.data)!);
    expect(run.laborCooldownTicks).toBe(1);
    expect(run.startLaborShift('mop-sweep')).toBeUndefined();
    run.advanceTo(last + 108_000, false);
    expect(run.laborCooldownTicks).toBe(0);
    const next = run.startLaborShift('mop-sweep')!;
    run.advanceTo(run.data.ticks + shiftTicks, false);
    expect(next.complete()).toBe(true);
    expect(run.data.consecutiveLaborGigs).toBe(1);
  });

  it('measures a partial streak’s rest before the next shift starts', () => {
    const prior = { ...freshRun('labor'), name: 'Cedar', ticks: 7200, consecutiveLaborGigs: 2,
      lastLaborCompletionTick: 7200 };
    for (const [rest, expected] of [[107_999, 3], [108_000, 1]] as const) {
      const run = new PlayerRun(prior);
      run.advanceTo(prior.ticks + rest, false);
      const shift = run.startLaborShift('bento-by-bike')!;
      run.advanceTo(run.data.ticks + 3600, false);
      expect(shift.complete()).toBe(true);
      expect(run.data.consecutiveLaborGigs).toBe(expected);
    }
  });

  it('credits mixed onsen and floor ticks, resumes fractional minutes, and restarts cooling after signals', () => {
    const run = new PlayerRun(freshRun('a'));
    run.advanceTo(225, false);
    run.applyHeatSignal('wonging');
    run.advanceTo(225 + 900, false);
    const resumed = new PlayerRun(migrateSave(run.data)!);
    resumed.advanceTo(225 + 900 + 299, true);
    expect(resumed.data.heat).toBe(8);
    resumed.advanceTo(225 + 900 + 300, true);
    expect(resumed.data).toMatchObject({ heat: 7, coolingTicks: 0 });
    resumed.advanceTo(2000, false);
    resumed.applyHeatSignal('slotScouting');
    expect(resumed.data).toMatchObject({ heat: 11, coolingTicks: 0 });
    const quiet = new PlayerRun(migrateSave(resumed.data)!);
    quiet.advanceTo(2000 + 100 * ticksPerMinute, false);
    expect(quiet.data).toMatchObject({ heat: 0, coolingTicks: 0 });
    for (let i = 0; i < 4; i++) resumed.applyHeatSignal('luck');
    expect(resumed.data.heat).toBe(100);
    resumed.advanceTo(2000 + 100 * ticksPerMinute, false);
    expect(resumed.data).toMatchObject({ heat: 100, coolingTicks: 0, pit: { timeOuts: 1 } });
    expect(resumed.data.pit?.custody).toBeDefined();
  });

  it('charges actual enforcer losses, resets the streak on a win, and freezes on the third straight loss', () => {
    const run = new PlayerRun(freshRun('battle'));
    run.setName('Miso');
    expect(run.changeBalance(500)).toBe(true);
    run.finishBattle('loss');
    expect(run.data.balanceCents).toBe(9_045_000);
    expect(run.lossesRemaining).toBe(2);
    run.finishBattle('win');
    expect(run.lossesRemaining).toBe(3);
    expect(run.changeBalance(-100_000)).toBe(false);
    expect(run.changeBalance(Infinity)).toBe(false);
    expect(run.changeBalance(-88_950)).toBe(true);
    run.finishBattle('loss');
    expect(run.data.balanceCents).toBe(50_000);
    run.finishBattle('loss');
    expect(run.data.balanceCents).toBe(0);
    run.finishBattle('loss');
    const resumed = new PlayerRun(migrateSave(run.data)!);
    expect(resumed.ended).toBe(true);
    expect(resumed.lossesRemaining).toBe(0);
    expect(resumed.cashOut()).toBeUndefined();
    resumed.advanceTo(10, true);
    resumed.applyHeatSignal('luck');
    resumed.finishBattle('win');
    expect(resumed.changeBalance(100)).toBe(false);
    expect(resumed.setName('extra')).toBe(false);
    expect(resumed.data).toEqual(run.data);
  });

  it('stages a separate closing balance in cents, freezes the result and carries only the best across runs', () => {
    const run = new PlayerRun(freshRun('daily:2026-12-27'));
    expect(run.cashOut()).toBeUndefined();
    run.setName('Basil');
    const shift = run.startLaborShift('griddle-stack')!;
    expect(run.cashOut()).toBeUndefined();
    shift.abandon();
    run.advanceTo(88, false);
    run.changeBalance(0.07);
    const closed = run.cashOut()!;
    expect(run.ended).toBe(false);
    expect(run.data.bestScoreCents).toBeNull();
    expect(closed.data.cashOut).toEqual({ reason: 'cash-out', balanceCents: 10000007, debtCents: 0, scoreCents: 10000007 });
    const loaded = new PlayerRun(migrateSave(JSON.parse(JSON.stringify(closed.data)))!);
    expect(loaded.ended).toBe(true);
    expect(loaded.lossesRemaining).toBe(3);
    expect(loaded.cashOut()).toBeUndefined();
    expect(loaded.startLaborShift('griddle-stack')).toBeUndefined();
    loaded.applyWager({ balanceCents: 123, wagers: {} });
    loaded.finishBattle('loss');
    loaded.advanceTo(90, true);
    expect(loaded.data).toEqual(closed.data);
    const next = new PlayerRun(freshRun(run.data.seed, loaded.data));
    expect(next.data).toEqual({ ...freshRun(run.data.seed), runNumber: 2, bestScoreCents: 10000007 });
    next.setName('Basil');
    expect(next.cashOut()!.data.bestScoreCents).toBe(10000007);
    next.changeBalance(100);
    expect(next.cashOut()!.data.bestScoreCents).toBe(10010000);
  });

  it('distinguishes a zero score from no score and rejects inconsistent summaries', () => {
    const { data } = new PlayerRun({ ...freshRun('guest'), name: 'Fig', balanceCents: 0 }).cashOut()!;
    expect(migrateSave(data)?.bestScoreCents).toBe(0);
    for (const invalid of [{ name: '' }, { runNumber: 0 }, { runNumber: 1.5 }, { consecutiveLosses: 3 }, { bestScoreCents: null },
      { bestScoreCents: -1 }, { balanceCents: 1 }, ...[{ scoreCents: 1 }, { debtCents: 1 }, { reason: 'loss' }]
        .map(change => ({ cashOut: { ...data.cashOut, ...change } }))]) {
      expect(migrateSave({ ...data, ...invalid })).toBeNull();
    }
  });

  it('rejects malformed player fields before replacing a save', () => {
    for (const invalid of [{ name: 'a'.repeat(17) }, { name: null }, { balanceCents: -1 }, { balanceCents: Infinity }, { balanceCents: .5 },
      { heat: -1 }, { heat: 101 }, { coolingTicks: ticksPerMinute }, { consecutiveLosses: 4 },
      { consecutiveLosses: -1 }, { consecutiveLosses: 2.5 }, { consecutiveLaborGigs: 11 },
      { consecutiveLaborGigs: -1 }, { consecutiveLaborGigs: 2.5 }, { consecutiveLaborGigs: 1 }, { lastLaborCompletionTick: 1 },
      { lastLaborCompletionTick: -1 }, { ticks: 1, lastLaborCompletionTick: 1, consecutiveLaborGigs: 0 }]) {
      expect(migrateSave({ ...freshRun('hotel'), ...invalid })).toBeNull();
    }
  });
});

it('confirms saves in invocation order and preserves a replacement from another tab', async () => {
  let raw: string | null = null;
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const storage: StoragePort = {
    getItem: () => raw, setItem: async (_key, next) => { await blocked; raw = next; },
  };
  const active = new SaveStore('main', storage);
  const stale = new SaveStore('main', storage);
  const run = new PlayerRun((await active.load('hotel')).data);
  const old = (await stale.load('old')).data;
  const autosave = active.write(run.data);
  run.setName('Pip');
  const confirmation = active.write(run.data);
  run.advanceTo(180, false);
  expect(raw).toBeNull();
  release();
  expect(await autosave).toBe(true);
  expect(await confirmation).toBe(true);
  expect((await new SaveStore('main', storage).load('other')).data).toMatchObject({ name: 'Pip', ticks: 0 });
  expect(await stale.write(old)).toBe(false);

  const secondTab = new SaveStore('main', storage);
  await secondTab.load('unused');
  const replacement = new PlayerRun(freshRun('replacement'));
  replacement.setName('Coco');
  expect(await secondTab.write(replacement.data)).toBe(true);
  expect(await active.write(run.data)).toBe(false);
  expect((await new SaveStore('main', storage).load('other')).data).toEqual(replacement.data);
});
