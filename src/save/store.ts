import { cashOutTotals, freshRun, lossLimit, maxHeat, normalizeName, pendingWagers, ticksPerMinute, type SaveData } from '../core/player-run.ts';
import { validCollection } from '../debt/collection.ts';
import { validBook } from '../debt/valid-book.ts';
import { validPit } from '../heat/valid-pit.ts';
import { validLedger } from '../games/station-ledger.ts';
import jobs from '../../data/jobs.json' with { type: 'json' };
import { PlayClock } from '../core/clock.ts';

export type { SaveData };
export interface StoragePort {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  replaceItem?(key: string, previous: string | null, next: string): Promise<boolean>;
}
export type LoadStatus = 'loaded' | 'new' | 'recovered' | 'unavailable' | 'future';
export function saveKey(channel: string): string {
  if (!/^[a-z0-9-]+$/.test(channel)) throw new RangeError('Invalid save channel');
  return `capycasino:${channel}:run`;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function whole(value: unknown, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
}
/** V0 seconds, V1 ticks, V2 player stats, V3 Labor, V4 cents and station rounds, V5 run numbers and scores, V6 signed scores and debt. */
export function migrateSave(value: unknown): SaveData | null {
  if (!record(value) || typeof value.seed !== 'string' || !value.seed) return null;
  if (value.schemaVersion === 0 || value.schemaVersion === 1) {
    const ticks = value.schemaVersion === 0 && typeof value.playSeconds === 'number'
      ? Math.floor(value.playSeconds * PlayClock.hz) : value.ticks;
    return whole(ticks) ? { ...freshRun(value.seed), ticks } : null;
  }
  const { name, ticks, balance, heat, coolingTicks, consecutiveLosses } = value;
  const modern = value.schemaVersion === 5 || value.schemaVersion === 6;
  const legacy = value.schemaVersion === 2 || value.schemaVersion === 3;
  const balanceCents = legacy && typeof balance === 'number' ? Math.round(balance * 100) : value.balanceCents;
  const wagers = legacy ? {} : value.wagers;
  if ((!legacy && value.schemaVersion !== 4 && !modern) || !whole(ticks) || typeof name !== 'string' || normalizeName(name) !== name
    || !whole(balanceCents) || !validLedger(wagers) || (legacy && (typeof balance !== 'number' || balance < 0))
    || !whole(heat, maxHeat) || !whole(coolingTicks, ticksPerMinute - 1) || (heat === 0 && coolingTicks !== 0)
    || !whole(consecutiveLosses, lossLimit)) return null;
  const consecutiveLaborGigs = value.schemaVersion === 2 ? 0 : value.consecutiveLaborGigs;
  const lastLaborCompletionTick = value.schemaVersion === 2 ? 0 : value.lastLaborCompletionTick;
  if (!whole(consecutiveLaborGigs, jobs.workLimit.maxConsecutiveGigs) || !whole(lastLaborCompletionTick, ticks)
    || ((consecutiveLaborGigs === 0) !== (lastLaborCompletionTick === 0))) return null;
  const { runNumber, bestScoreCents, cashOut } = modern ? value : freshRun(value.seed);
  if (!whole(runNumber) || !runNumber || (bestScoreCents !== null && !(typeof bestScoreCents === 'number'
    && Number.isSafeInteger(bestScoreCents) && (value.schemaVersion === 6 || bestScoreCents >= 0)))) return null;
  const data: SaveData = { schemaVersion: 6, runNumber, bestScoreCents, seed: value.seed, ticks, name, balanceCents, wagers, heat, coolingTicks, consecutiveLosses,
    consecutiveLaborGigs, lastLaborCompletionTick };
  if (value.schemaVersion === 6 && value.ledger !== undefined) {
    if (!validBook(value.ledger, ticks)) return null;
    data.ledger = value.ledger;
  }
  if (modern && value.pit !== undefined) {
    if (!validPit(value.pit, ticks, heat)) return null;
    if (cashOut !== undefined && (value.pit.warning || value.pit.custody)) return null;
    data.pit = value.pit;
  }
  if (value.schemaVersion === 6 && value.collection !== undefined) {
    if (cashOut !== undefined || consecutiveLosses === lossLimit || !validCollection(data,value.collection)) return null;
    data.collection = value.collection;
  }
  if (cashOut !== undefined) {
    const totals = cashOutTotals(balanceCents, data.ledger?.owed);
    if (!record(cashOut) || !name || consecutiveLosses === lossLimit || pendingWagers(wagers).length
      || cashOut.reason !== totals.reason || cashOut.balanceCents !== totals.balanceCents || cashOut.debtCents !== totals.debtCents
      || cashOut.scoreCents !== totals.scoreCents || bestScoreCents === null || bestScoreCents < totals.scoreCents) return null;
    data.cashOut = totals;
  }
  return data;
}
export class SaveStore {
  readonly key: string;
  #storage: StoragePort | undefined;
  #writable = true;
  #previous: string | null = null;
  #pending = Promise.resolve(true);
  notice = '';
  constructor(channel: string, storage?: StoragePort) {
    this.key = saveKey(channel);
    this.#storage = storage;
  }
  async load(seed: string): Promise<{ data: SaveData; status: LoadStatus }> {
    const fresh = freshRun(seed);
    try {
      if (!this.#storage) return { data: fresh, status: 'unavailable' };
      await this.#pending;
      const raw = await this.#storage.getItem(this.key);
      this.#previous = raw;
      if (raw === null) return { data: fresh, status: 'new' };
      let value: unknown;
      try { value = JSON.parse(raw); } catch { value = null; }
      if (record(value) && typeof value.schemaVersion === 'number' && value.schemaVersion > fresh.schemaVersion) {
        this.#writable = false;
        return { data: fresh, status: 'future' };
      }
      const data = migrateSave(value);
      if (!data) {
        this.notice = 'Your save could not be read. A fresh run was started; the original was kept as a backup.';
        try { await this.#storage.setItem(`${this.key}:backup`, raw); } catch {
          this.#writable = false;
          this.notice = 'Your save could not be read or backed up. Saving is disabled to preserve it.';
        }
      }
      if (data && record(value) && value.schemaVersion !== data.schemaVersion) {
        const migrated = await this.write(data);
        if (!migrated && !this.notice) this.notice = 'The upgraded save could not be written. Your previous save is preserved.';
      }
      return { data: data ?? fresh, status: data ? 'loaded' : 'recovered' };
    } catch {
      this.#writable = false;
      this.notice = 'Save storage is unavailable. This run cannot be saved.';
      return { data: fresh, status: 'unavailable' };
    }
  }
  write(data: SaveData): Promise<boolean> {
    const storage = this.#storage;
    if (!storage || !this.#writable || !migrateSave(data)) return Promise.resolve(false);
    // Snapshot before queueing, so later ticks cannot change a pending confirmation.
    const next = JSON.stringify(data);
    this.#pending = this.#pending.then(async () => {
      if (!this.#writable) return false;
      try {
        const previous = this.#previous;
        let replaced: boolean;
        if (storage.replaceItem) replaced = await storage.replaceItem(this.key, previous, next);
        else {
          replaced = await storage.getItem(this.key) === previous;
          if (replaced) await storage.setItem(this.key, next);
        }
        if (replaced) this.#previous = next;
        else {
          this.#writable = false;
          this.notice = 'Another tab saved this run. Reload to use that save.';
        }
        return replaced;
      } catch (error) {
        if(error instanceof Error && error.name==='WagerLockRequired')this.notice=error.message;
        return false;
      }
    });
    return this.#pending;
  }
}
