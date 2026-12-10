import type { createResortAudio, ResortVolumes } from '../audio/resort-audio.ts';
import type { StoragePort } from '../save/store.ts';

export type ResortAudio = ReturnType<typeof createResortAudio>;
const levels = { master: 'Master', music: 'BGM', effects: 'SFX', voices: 'Voices', ambience: 'Ambience', ui: 'Interface' } as const;
type Level = keyof typeof levels;

export function bindResortAudio(audio: ResortAudio, channel: string, storage: Promise<StoragePort | undefined>) {
  document.getElementById('audio-settings')!.hidden = false;
  const mix: ResortVolumes = { master: 1, music: 1, effects: 1, voices: 1, ambience: 1, ui: 1, muted: false, mono: false };
  // Honour a saved mute even when the first gesture arrives during the IndexedDB read.
  let loaded = false;
  audio.setVolumes({ ...mix, muted: true });
  let unlocking = false;
  const gestures = new AbortController();
  function unlock(event: Event) {
    if (!event.isTrusted || unlocking || document.hidden) return;
    // Touch and pen gain transient activation on release. A mouse gains it on press.
    if (event instanceof PointerEvent && (event.button !== 0 || !event.isPrimary ||
      (event.type === 'pointerdown' && event.pointerType !== 'mouse'))) return;
    if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key === 'Escape')) return;
    unlocking = true;
    void audio.unlock().then(() => gestures.abort()).catch(() => { unlocking = false; });
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) {
    document.addEventListener(type, unlock, { capture: true, signal: gestures.signal });
  }

  const preview = document.querySelector<HTMLButtonElement>('#preview-effects')!;
  const caption = document.getElementById('effects-caption')!;
  preview.onclick = async () => {
    caption.textContent = '';
    try {
      await audio.unlock();
      if (await audio.auditionEffects()) caption.textContent = '[chip clack]';
    } catch { /* Playback may be unavailable on this device. */ }
  };

  function localValue(key: string) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  const prefix = `capycasino:${channel}:audio:`;
  let changes: BroadcastChannel | undefined;
  try { changes = new BroadcastChannel(prefix); } catch { /* Restricted storage. */ }
  const reload = new Map<string, () => Promise<void>>();
  if (changes) changes.onmessage = event => { void reload.get(event.data)?.(); };
  window.addEventListener('storage', event => {
    if (event.key?.startsWith(prefix)) void reload.get(event.key.slice(prefix.length))?.();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) for (const read of reload.values()) void read();
  });

  function addLevel(key: Level): HTMLInputElement {
    const row = document.createElement('div');
    row.className = 'volume';
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.htmlFor = input.id = `volume-${key}`;
    label.textContent = levels[key];
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    const value = document.createElement('span');
    value.setAttribute('aria-hidden', 'true');
    row.append(label, input, value);
    document.getElementById(['master', 'music', 'effects'].includes(key) ? 'main-mix' : 'extra-mix')!.append(row);
    return input;
  }

  for (const key of Object.keys(mix) as (keyof ResortVolumes)[]) {
    const toggle = key === 'mono' || key === 'muted';
    const input = toggle ? document.querySelector<HTMLInputElement>(`#${key}`)! : addLevel(key);
    let revision = 0;
    function show() {
      if (toggle) input.checked = mix[key];
      else {
        input.value = String(Math.round(mix[key] * 100));
        input.nextElementSibling!.textContent = input.value + '%';
        input.setAttribute('aria-valuetext', input.value + '%');
      }
      if (loaded) audio.setVolumes({ ...mix });
    }
    show();
    reload.set(key, async () => {
      const start = ++revision;
      try {
        const raw = localValue(prefix + key) ?? await (await storage)?.getItem(prefix + key);
        if (start !== revision || raw == null) return;
        if (toggle) {
          if (raw !== 'true' && raw !== 'false') return;
          mix[key] = raw === 'true';
        } else {
          const value = Number(raw);
          if (!raw.trim() || !Number.isFinite(value) || value < 0 || value > 1) return;
          mix[key] = value;
        }
        show();
      } catch { /* Keep the current in-memory mix. */ }
    });
    input.oninput = () => {
      revision++;
      if (toggle) mix[key] = input.checked;
      else mix[key] = input.valueAsNumber / 100;
      show();
    };
    input.onchange = async () => {
      const value = String(mix[key]);
      try {
        // A committed slider edit must survive an immediate reload. The storage event syncs other tabs.
        localStorage.setItem(prefix + key, value);
      } catch {
        try {
          await (await storage)?.setItem(prefix + key, value);
          changes?.postMessage(key);
        } catch { /* Controls continue to work if persistence is denied. */ }
      }
    };
  }
  void Promise.all(Array.from(reload.values(), read => read())).then(() => {
    loaded = true;
    audio.setVolumes({ ...mix });
  });
}
