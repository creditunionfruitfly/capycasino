import type { StoragePort } from './store.ts';

/** Transaction completion, rather than request success, confirms durable writes. */
export async function browserStorage(channel: string): Promise<StoragePort | undefined> {
  let local: Storage | undefined;
  try { local = window.localStorage; } catch { /* Denied storage is an ordinary mode. */ }
  const marker = `capycasino:${channel}:fallback`;
  try {
    if (local?.getItem(marker)) return local;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(`capycasino-${channel}`, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('saves'); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Save database blocked'));
    });
    db.onversionchange = () => db.close();
    let fallback = false;
    async function access(key: string, value?: string): Promise<string | null> {
      if (!fallback) {
        try {
          return await new Promise<string | null>((resolve, reject) => {
            const tx = db.transaction('saves', value === undefined ? 'readonly' : 'readwrite');
            const store = tx.objectStore('saves');
            const request = value === undefined ? store.get(key) : store.put(value, key);
            tx.oncomplete = () => resolve(typeof request.result === 'string' ? request.result : null);
            tx.onabort = tx.onerror = () => reject(tx.error);
          });
        } catch {
          fallback = true;
          // Persist the choice so a later successful IDB open cannot resurrect stale data.
          if (!local) throw new Error('Save storage unavailable');
          local.setItem(marker, '1');
        }
      }
      if (!local) throw new Error('Save storage unavailable');
      if (value === undefined) return local.getItem(key);
      local.setItem(key, value);
      return null;
    }
    return { getItem: (key) => access(key), setItem: async (key, value) => { await access(key, value); } };
  } catch {
    try { local?.setItem(marker, '1'); } catch { return undefined; }
    return local;
  }
}
