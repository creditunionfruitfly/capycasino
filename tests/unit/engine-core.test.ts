import { describe, expect, it } from 'vitest';
import { freshRun } from '../../src/core/player-run.ts';
import { PlayClock } from '../../src/core/clock.ts';
import { SaveStore, migrateSave, saveKey } from '../../src/save/store.ts';
import { createRng } from '../../src/core/rng.ts';

describe('play clock', () => {
  it('produces the same simulation at different render rates', () => {
    const run = (fps: number) => {
      const clock = new PlayClock();
      const rng = createRng('world').fork('game');
      let sum = 0;
      for (let i = 0; i < fps * 10; i++) clock.advance(1 / fps, (dt) => {
        expect(dt).toBe(1 / 30);
        sum += rng.next();
      });
      return [clock.ticks, clock.seconds, sum];
    };
    expect(run(60)).toEqual(run(144));
    expect(run(60).slice(0, 2)).toEqual([300, 10]);
  });
  it('bounds catch-up and discards partial frames on pause', () => {
    const clock = new PlayClock(12);
    clock.advance(1 / 60, () => {});
    clock.resetFrame();
    expect(clock.advance(1 / 60, () => {})).toBe(0);
    expect(clock.advance(100, () => {})).toBe(5);
    expect(clock.ticks).toBe(17);
    expect(() => clock.advance(NaN, () => {})).toThrow();
    expect(() => new PlayClock(-1)).toThrow();
  });
});

describe('channel saves', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { data, getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); } };
  };
  it('isolates channels and round-trips ticks and seed', async () => {
    const port = memory();
    const main = new SaveStore('main', port);
    const data = (await main.load('original')).data;
    expect(await main.write({ ...data, ticks: 90 })).toBe(true);
    expect((await main.load('other')).data).toEqual({ ...data, ticks: 90 });
    expect((await new SaveStore('m0', port).load('other')).status).toBe('new');
    expect(saveKey('main')).toBe('capycasino:main:run');
    expect(() => saveKey('../main')).toThrow();
  });
  it('migrates whole play seconds and rejects invalid data', () => {
    expect(migrateSave({ schemaVersion: 0, seed: 'a', playSeconds: 2 })).toEqual({ ...freshRun('a'), ticks: 60 });
    for (const ticks of [-1, 0.5, Infinity, '1']) {
      expect(migrateSave({ schemaVersion: 1, seed: 'a', ticks })).toBeNull();
    }
  });
  it('recovers corrupt saves and handles denied or full storage', async () => {
    const port = memory();
    port.data.set('capycasino:main:run', '{bad');
    expect((await new SaveStore('main', port).load('a')).status).toBe('recovered');
    const denied = new SaveStore('main', {
      getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); },
    });
    expect((await denied.load('a')).data.ticks).toBe(0);
    expect(await denied.write({ ...freshRun('a'), ticks: 1 })).toBe(false);
    expect((await new SaveStore('main').load('a')).status).toBe('unavailable');
  });
  it('preserves future saves instead of overwriting them', async () => {
    const port = memory();
    const raw = JSON.stringify({ schemaVersion: 4, seed: 'future', ticks: 30 });
    port.data.set('capycasino:main:run', raw);
    const store = new SaveStore('main', port);
    const loaded = await store.load('a');
    expect(loaded.status).toBe('future');
    expect(await store.write(loaded.data)).toBe(false);
    expect(port.data.get(store.key)).toBe(raw);
  });
});
