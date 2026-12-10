import type { StoragePort } from './store.ts';

function exclusive<T>(channel: string, operation: () => T | Promise<T>): Promise<T> {
  return globalThis.navigator?.locks
    ? navigator.locks.request(`capycasino:${channel}:storage`, operation)
    : Promise.resolve().then(operation);
}

function localPort(storage: Storage, channel: string): StoragePort {
  return {
    getItem: key => storage.getItem(key),
    setItem: (key, value) => storage.setItem(key, value),
    replaceItem: (key, previous, next) => exclusive(channel, () => {
      if (storage.getItem(key) !== previous) return false;
      storage.setItem(key, next);
      return true;
    }),
  };
}

/** Transaction completion, rather than request success, confirms durable writes. */
export async function browserStorage(channel: string): Promise<StoragePort | undefined> {
  let local: Storage | undefined;
  try { local = window.localStorage; } catch { /* Denied storage is an ordinary mode. */ }
  const fallback = local && localPort(local, channel);
  const marker = `capycasino:${channel}:fallback`;
  function useLocal(): boolean {
    try { return Boolean(local?.getItem(marker)); } catch { return false; }
  }
  try {
    if (useLocal()) return fallback;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(`capycasino-${channel}`, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('saves'); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Save database blocked'));
    });
    db.onversionchange = () => db.close();
    function transaction(key: string, value?: string, previous?: string | null): Promise<string | null> {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('saves', value === undefined ? 'readonly' : 'readwrite');
        const store = tx.objectStore('saves');
        let result: string | null = null;
        if (value !== undefined && previous === undefined) store.put(value, key);
        else {
          const read = store.get(key);
          read.onsuccess = () => {
            result = read.result ?? null;
            if (value !== undefined && result === previous) store.put(value, key);
          };
        }
        tx.oncomplete = () => resolve(result);
        tx.onabort = tx.onerror = () => reject(tx.error);
      });
    }
    // Check the channel marker on every operation, including in ports opened before a failover.
    async function access(key: string, value?: string): Promise<string | null> {
      if (!useLocal()) {
        try { return await transaction(key, value); }
        catch {
          if (!local) throw new Error('Save storage unavailable');
          const destination = local;
          await exclusive(channel, () => destination.setItem(marker, '1'));
        }
      }
      if (!local) throw new Error('Save storage unavailable');
      if (value === undefined) return local.getItem(key);
      local.setItem(key, value);
      return null;
    }
    async function replace(key: string, previous: string | null, next: string): Promise<boolean> {
      if (!useLocal()) {
        try { return await transaction(key, next, previous) === previous; }
        catch {
          if (!local) throw new Error('Save storage unavailable');
          // Verify the source again after an aborted transaction before handing off to localStorage.
          if (await transaction(key) !== previous) return false;
          const destination = local.getItem(key);
          if (destination !== null && destination !== previous) return false;
          // Write the successor first. A quota failure leaves the old IDB save selected.
          local.setItem(key, next);
          local.setItem(marker, '1');
          return true;
        }
      }
      if (!local || local.getItem(key) !== previous) return false;
      local.setItem(key, next);
      return true;
    }
    return {
      getItem: key => access(key),
      setItem: async (key, value) => { await access(key, value); },
      replaceItem: (key, previous, next) => exclusive(channel, () => replace(key, previous, next)),
    };
  } catch {
    try { local?.setItem(marker, '1'); } catch { return undefined; }
    return fallback;
  }
}
