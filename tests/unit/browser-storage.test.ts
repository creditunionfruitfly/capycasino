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

it('requires cross-tab coordination before replacing either side of a wagered local save',async()=>{
  const data=new Map<string,string>(),localStorage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
  vi.stubGlobal('window',{localStorage});vi.stubGlobal('navigator',{});
  vi.stubGlobal('indexedDB',{open(){throw Error('Unavailable');}});
  const port=(await browserStorage('test'))!;
  const old=JSON.stringify(freshRun('seed')),next=JSON.stringify({...freshRun('seed'),wagers:{station:{sequence:1}}});
  await port.setItem('run',old);
  await expect(port.replaceItem!('run',old,next)).rejects.toThrow('Web Locks');
  await expect(port.replaceItem!('run', old, JSON.stringify({ ...freshRun('seed'), bestScoreCents: 0 }))).rejects.toThrow('Web Locks');
  await expect(port.replaceItem!('run',old,JSON.stringify({...freshRun('seed'),ledger:{entries:[{kind:'spot'}]}}))).rejects.toThrow('Web Locks');
  expect(await port.getItem('run')).toBe(old);
  vi.stubGlobal('navigator',{locks:{request:(_key:string,fn:()=>unknown)=>Promise.resolve(fn())}});
  expect(await port.replaceItem!('run',old,next)).toBe(true);
  vi.stubGlobal('navigator',{});
  await expect(port.replaceItem!('run',next,old)).rejects.toThrow('Web Locks');
  expect(await port.getItem('run')).toBe(next);
});
it('preserves an established IndexedDB source when its read transaction fails',async()=>{
  const local=new Map<string,string>(),localStorage={getItem:(k:string)=>local.get(k)??null,setItem:(k:string,v:string)=>{local.set(k,v);}};
  vi.stubGlobal('window',{localStorage});
  vi.stubGlobal('indexedDB',{open(){
    const request={onsuccess:()=>{},result:{transaction(){throw Error('Read interrupted');}}};
    queueMicrotask(()=>request.onsuccess());return request;
  }});
  const store=new SaveStore('test',await browserStorage('test'));
  expect((await store.load('unused')).status).toBe('unavailable');
  expect(local.get('capycasino:test:fallback')).toBeUndefined();
  expect(await store.write(freshRun('replacement'))).toBe(false);
});
