import { afterEach, expect, it, vi } from 'vitest';
import { freshRun } from '../../src/core/player-run.ts';
import { browserStorage } from '../../src/save/browser-storage.ts';
import { SaveStore } from '../../src/save/store.ts';

afterEach(() => vi.unstubAllGlobals());
it('retains a failed-IDB fallback across subsequent opens', async () => {
  const data = new Map<string, string>();
  const localStorage = { getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); } };
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('indexedDB', { open() { throw new Error('denied'); } });
  const store = new SaveStore('dev', await browserStorage('dev'));
  expect(await store.write({ ...freshRun('a'), ticks: 30 })).toBe(true);
  const open = vi.fn(() => { throw new Error('must use established fallback'); });
  vi.stubGlobal('indexedDB', { open });
  expect((await new SaveStore('dev', await browserStorage('dev')).load('b')).data.seed).toBe('a');
  expect(open).not.toHaveBeenCalled();
});
it('allows memory-only play when both browser stores are denied', async () => {
  vi.stubGlobal('window', { get localStorage() { throw new Error('denied'); } });
  vi.stubGlobal('indexedDB', { open() { throw new Error('denied'); } });
  expect(await browserStorage('dev')).toBeUndefined();
});
it('never overwrites unreadable data when backup fails', async () => {
  const setItem = vi.fn(() => { throw new Error('full'); });
  const store = new SaveStore('dev', { getItem: () => 'broken', setItem });
  const loaded = await store.load('a');
  expect(store.notice).toContain('Saving is disabled');
  expect(await store.write(loaded.data)).toBe(false);
  expect(setItem).toHaveBeenCalledTimes(1);
});
