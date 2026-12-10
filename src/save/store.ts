export interface SaveData { schemaVersion: 1; seed: string; ticks: number }
export interface StoragePort { getItem(key: string): string | null | Promise<string | null>; setItem(key: string, value: string): void | Promise<void> }
export type LoadStatus = 'loaded' | 'new' | 'recovered' | 'unavailable' | 'future';
export function saveKey(channel: string): string {
  if (!/^[a-z0-9-]+$/.test(channel)) throw new RangeError('Invalid save channel');
  return `capycasino:${channel}:run`;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
/** Version zero used whole play seconds; migrate without granting offline time. */
export function migrateSave(value: unknown): SaveData | null {
  if (!record(value) || typeof value.seed !== 'string' || value.seed.length === 0) return null;
  const ticks = value.schemaVersion === 0 && typeof value.playSeconds === 'number'
    ? Math.floor(value.playSeconds * 30) : value.ticks;
  if ((value.schemaVersion !== 0 && value.schemaVersion !== 1) || typeof ticks !== 'number'
    || !Number.isSafeInteger(ticks) || ticks < 0) return null;
  return { schemaVersion: 1, seed: value.seed, ticks };
}
export class SaveStore {
  readonly key: string;
  #storage: StoragePort | undefined;
  #writable = true;
  notice = '';
  constructor(channel: string, storage?: StoragePort) {
    this.key = saveKey(channel);
    this.#storage = storage;
  }
  async load(seed: string): Promise<{ data: SaveData; status: LoadStatus }> {
    const fresh: SaveData = { schemaVersion: 1, seed, ticks: 0 };
    try {
      if (!this.#storage) return { data: fresh, status: 'unavailable' };
      const raw = await this.#storage.getItem(this.key);
      if (raw === null) return { data: fresh, status: 'new' };
      let value: unknown;
      try { value = JSON.parse(raw); } catch { value = null; }
      if (record(value) && typeof value.schemaVersion === 'number' && value.schemaVersion > 1) {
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
      return { data: data ?? fresh, status: data ? 'loaded' : 'recovered' };
    } catch {
      this.#writable = false;
      this.notice = 'Save storage is unavailable. This run cannot be saved.';
      return { data: fresh, status: 'unavailable' };
    }
  }
  async write(data: SaveData): Promise<boolean> {
    if (!this.#storage || !this.#writable || !migrateSave(data)) return false;
    try { await this.#storage.setItem(this.key, JSON.stringify(data)); return true; }
    catch { return false; }
  }
}
