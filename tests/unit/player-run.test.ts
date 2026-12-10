import { describe, expect, it } from 'vitest';
import { PlayerRun, freshRun, normalizeName, ticksPerMinute } from '../../src/core/player-run.ts';
import { SaveStore, migrateSave, type StoragePort } from '../../src/save/store.ts';

describe('player run', () => {
  it('names a new run, and resumes both legacy clocks with configured starting values', () => {
    const fresh = freshRun('hotel');
    expect(fresh).toMatchObject({ name: '', balance: 100_000, heat: 0, consecutiveLosses: 0, ticks: 0 });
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
    for (let i = 0; i < 4; i++) resumed.applyHeatSignal('luck');
    expect(resumed.data.heat).toBe(100);
    resumed.advanceTo(2000 + 100 * ticksPerMinute, false);
    expect(resumed.data).toMatchObject({ heat: 0, coolingTicks: 0 });
  });

  it('charges actual enforcer losses, resets the streak on a win, and freezes on the third straight loss', () => {
    const run = new PlayerRun(freshRun('battle'));
    run.setName('Miso');
    expect(run.changeBalance(500)).toBe(true);
    run.finishBattle('loss');
    expect(run.data.balance).toBe(90_450);
    expect(run.lossesRemaining).toBe(2);
    run.finishBattle('win');
    expect(run.lossesRemaining).toBe(3);
    expect(run.changeBalance(-100_000)).toBe(false);
    expect(run.changeBalance(Infinity)).toBe(false);
    expect(run.changeBalance(-88_950)).toBe(true);
    run.finishBattle('loss');
    expect(run.data.balance).toBe(500);
    run.finishBattle('loss');
    expect(run.data.balance).toBe(0);
    run.finishBattle('loss');
    const resumed = new PlayerRun(migrateSave(run.data)!);
    expect(resumed.ended).toBe(true);
    expect(resumed.lossesRemaining).toBe(0);
    resumed.advanceTo(10, true);
    resumed.applyHeatSignal('luck');
    resumed.finishBattle('win');
    expect(resumed.changeBalance(100)).toBe(false);
    expect(resumed.setName('extra')).toBe(false);
    expect(resumed.data).toEqual(run.data);
  });

  it('rejects malformed player fields before replacing a save', () => {
    for (const invalid of [{ name: 'a'.repeat(17) }, { name: null }, { balance: -1 }, { balance: Infinity },
      { heat: -1 }, { heat: 101 }, { coolingTicks: ticksPerMinute }, { consecutiveLosses: 4 },
      { consecutiveLosses: -1 }, { consecutiveLosses: 2.5 }]) {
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
