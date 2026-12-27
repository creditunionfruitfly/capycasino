import { afterEach, expect, it, vi } from 'vitest';
import { freshRun, PlayerRun, type SaveData } from '../../src/core/player-run.ts';
import { adapterFor, resolveProfile } from '../../src/games/floor-catalog.ts';
import { wagerTransition } from '../../src/games/station-ledger.ts';
import { laborPayroll } from '../../src/labor/payroll.ts';
import { duration } from '../../src/labor/shift.ts';
import { browserStorage } from '../../src/save/browser-storage.ts';
import { SaveStore, type StoragePort } from '../../src/save/store.ts';

afterEach(() => vi.unstubAllGlobals());
function guest(overrides: Partial<SaveData> = {}) {
  return { ...freshRun('dawn'), name: 'Clover', balanceCents: 50007, ...overrides };
}
function memory(data: object = guest()) {
  return {
    raw: JSON.stringify(data), quota: false,
    getItem() { return this.raw; },
    setItem(_key: string, next: string) { this.raw = next; },
    async replaceItem(_key: string, previous: string | null, next: string) {
      if (this.quota) throw Error('Storage full');
      if (this.raw !== previous) return false;
      this.raw = next;
      return true;
    },
  };
}
function gate() {
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  return { ready, release };
}
async function visit(port: StoragePort, wait?: Promise<void>) {
  const saves = new SaveStore('dev', port);
  const run = new PlayerRun((await saves.load('same-seed')).data);
  const begin = laborPayroll(() => run, async operation => {
    if (wait) await wait;
    return operation();
  }, candidate => saves.write(candidate.data));
  return { run, begin, saves };
}

it('credits cents, completion tick and allowance in one write only after a full shift', async () => {
  const port = memory(guest({ ticks: 113, runNumber: 7, bestScoreCents: 900 }));
  const { run, begin } = await visit(port);
  expect(begin('unknown')).toBeUndefined();
  const work = begin('griddle-stack')!;
  expect(begin('shelf-shuffle')).toBeUndefined();
  run.advanceTo(113 + duration - 1, false);
  expect(await work.complete(24)).toBe(false);
  run.advanceTo(113 + duration, false);
  for (const marks of [25, -1, .5, NaN]) expect(await work.complete(marks)).toBe(false);
  const original = run.data.balanceCents;
  const submit = work.complete(22);
  expect(run.data.balanceCents).toBe(original);
  expect(run.data.consecutiveLaborGigs).toBe(0);
  expect(await work.complete(22)).toBe(false);
  expect(await submit).toBe(true);
  expect(await work.complete(22)).toBe(false);
  expect(run.data).toEqual(guest({ ticks: 3713, balanceCents: original + 75000, runNumber: 7,
    bestScoreCents: 900, consecutiveLaborGigs: 1, lastLaborCompletionTick: 3713 }));
  expect((await visit(port)).run.data).toEqual(run.data);
});

it('counts the streak at start, pays shift ten and checks the precise expiry after reload', async () => {
  const last = 32400;
  const port = memory(guest({ consecutiveLaborGigs: 9, lastLaborCompletionTick: last, ticks: last + 107999 }));
  const { run, begin } = await visit(port);
  expect(run.laborStreak).toBe(9);
  const tenth = begin('bento-by-bike')!;
  run.advanceTo(run.data.ticks + duration, false);
  expect(await tenth.complete(23)).toBe(true);
  expect(run.data.balanceCents).toBe(150007);
  expect(run.laborCooldownTicks).toBe(108000);
  const reload = await visit(port);
  reload.run.advanceTo(run.data.ticks + 107999, false);
  expect(reload.run.laborStreak).toBe(10);
  expect(reload.begin('parcel-post')).toBeUndefined();
  reload.run.advanceTo(run.data.ticks + 108000, false);
  expect(reload.run.laborStreak).toBe(0);
  const first = reload.begin('sock-hop')!;
  reload.run.advanceTo(reload.run.data.ticks + duration, false);
  expect(await first.complete(0)).toBe(true);
  expect(reload.run.data).toMatchObject({ balanceCents: 165007, consecutiveLaborGigs: 1 });
});

it('cancels a queued wage without cancelling its successor, and rejects a replaced same-seed run', async () => {
  let run = new PlayerRun(guest());
  const lock = gate(), write = vi.fn(async () => true);
  const begin = laborPayroll(() => run, async operation => { await lock.ready; return operation(); }, write);
  const first = begin('stem-trim')!;
  run.advanceTo(duration, false);
  const pending = first.complete(22);
  first.abandon();
  const next = begin('seedling-squad')!;
  first.abandon();
  lock.release();
  expect(await pending).toBe(false);
  run.advanceTo(duration * 2, false);
  const stale = next.complete(24);
  run = new PlayerRun({ ...run.data, runNumber: 2 });
  expect(await stale).toBe(false);
  expect(write).not.toHaveBeenCalled();
  expect(run.data.consecutiveLaborGigs).toBe(0);
});

it('pins the grade after quota failure and never replays an already issued write', async () => {
  const port = memory();
  const { run, begin } = await visit(port);
  const job = begin('mop-sweep')!;
  run.advanceTo(duration, false);
  port.quota = true;
  expect(await job.complete(17)).toBe(false);
  expect(run.data).toEqual(guest({ ticks: duration }));
  expect(JSON.parse(port.raw)).toEqual(guest());
  port.quota = false;
  expect(await job.complete(24)).toBe(false);
  const retry = job.complete(17);
  job.abandon();
  expect(await retry).toBe(true);
  expect(await job.complete(17)).toBe(false);
  expect(run.data.balanceCents).toBe(100007);
  expect(JSON.parse(port.raw)).toEqual(run.data);
});

it('protects a future save and refuses unsafe cents without spending an allowance', async () => {
  for (const port of [memory({ schemaVersion: 6, seed: 'future' }), memory(guest({ balanceCents: Number.MAX_SAFE_INTEGER }))]) {
    const raw = port.raw;
    const { run, begin } = await visit(port);
    run.setName('Clover');
    const job = begin('shelf-shuffle')!;
    run.advanceTo(duration, false);
    expect(await job.complete(24)).toBe(false);
    expect(run.data.consecutiveLaborGigs).toBe(0);
    job.abandon();
    expect(run.cashOut()).toBeDefined();
    expect(port.raw).toBe(raw);
  }
});

it('lets only one tab pay the same run even when both produce identical receipts', async () => {
  const port = memory();
  const tabs = await Promise.all([visit(port), visit(port)]);
  const results = await Promise.all(tabs.map(({ run, begin }) => {
    const work = begin('griddle-stack')!;
    run.advanceTo(duration, false);
    return work.complete(23);
  }));
  expect(results.sort()).toEqual([false, true]);
  expect(tabs.map(tab => tab.run.data.consecutiveLaborGigs).sort()).toEqual([0, 1]);
  expect((await visit(port)).run.data.balanceCents).toBe(150007);
});

it('keeps the NPC ledger and a ticket redeemed while payroll waited, including across reload', async () => {
  const profile = resolveProfile('keno')!, game = adapterFor(profile)!;
  const command = { station: 'keno-booth', sequence: 0, step: 0, profileId: 'keno',
    selection: ['3'], bet: profile.bets[0]!, stakeCents: profile.minCents };
  const ticket = wagerTransition('dawn', 50007, {}, command, profile, game, 0);
  const port = memory(guest({ balanceCents: ticket.balanceCents, wagers: ticket.wagers, ticks: 1800 }));
  const lock = gate();
  const { run, begin, saves } = await visit(port, lock.ready);
  const work = begin('sock-hop')!;
  run.advanceTo(5400, false);
  const pending = work.complete(12);
  const ledger = { ...run.data.wagers, 'npc-table': { sequence: 0, memory: { seat: 2 } } };
  const redeem = { ...command, action: 'Redeem', sequence: 1 };
  const receipt = wagerTransition('dawn', run.data.balanceCents, ledger, redeem, profile, game, 5400);
  expect(receipt.balanceCents).toBeGreaterThan(ticket.balanceCents);
  expect(await saves.write({ ...run.data, wagers: receipt.wagers, balanceCents: receipt.balanceCents })).toBe(true);
  run.applyWager(receipt);
  lock.release();
  expect(await pending).toBe(true);
  const loaded = (await visit(port)).run;
  expect(loaded.data.wagers).toEqual(receipt.wagers);
  expect(loaded.data.balanceCents).toBe(receipt.balanceCents + 30000);
  expect(() => wagerTransition('dawn', loaded.data.balanceCents, loaded.data.wagers, redeem, profile, game, 5400)).toThrow();
});

it('requires Web Locks for either side of a local wage save when IndexedDB is unavailable', async () => {
  const values = new Map<string, string>([['capycasino:dev:run', JSON.stringify(guest())]]);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('window', { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  } });
  vi.stubGlobal('indexedDB', { open() { throw Error('Unavailable'); } });
  const port = (await browserStorage('dev'))!;
  const { run, begin, saves } = await visit(port);
  const job = begin('parcel-post')!;
  run.advanceTo(duration, false);
  expect(await job.complete(23)).toBe(false);
  expect(saves.notice).toContain('Web Locks');
  expect(run.data.balanceCents).toBe(50007);
  vi.stubGlobal('navigator', { locks: { request: (_key: string, f: () => unknown) => Promise.resolve(f()) } });
  expect(await job.complete(23)).toBe(true);
  vi.stubGlobal('navigator', {});
  expect(await saves.write(guest())).toBe(false);
  expect((await visit(port)).run.data.balanceCents).toBe(150007);
});
