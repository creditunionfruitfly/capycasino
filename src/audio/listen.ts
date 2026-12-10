import cues from '../../audio/cues.json' with { type: 'json' };
import flags from '../../data/flags.json' with { type: 'json' };
import { assetUrl } from '../core/assets.ts';

/** Audition authored fallback renders only after an explicit user gesture. */
export function mountListen(params = new URLSearchParams(location.search)): void {
  const requested = params.get('listen');
  const enabled = (id: string) => flags.flags.some(flag => flag.id === id && flag.enabled)
    || (params.get('flags') ?? '').split(',').includes(id);
  if (requested === null || !enabled('listen') || !enabled('audio')) return;
  const panel = document.createElement('section');
  panel.className = 'glass';
  panel.style.top = '12px';
  panel.style.bottom = 'auto';
  panel.setAttribute('aria-label', 'Music audition');
  const title = document.createElement('strong');
  title.textContent = 'Music audition';
  panel.append(title);
  type Audition = { id: string; status: string; caption?: string; loop?: boolean; fallback?: { opus: string; aac: string } };
  const layers: (Audition & { variants?: Record<string, Audition> })[] = cues.layers;
  const catalogue: Audition[] = [
    ...cues.cues, ...layers, ...layers.flatMap(layer => Object.values(layer.variants ?? {})), ...cues.stingers,
  ];
  const cue = catalogue.find(item => item.id === requested && item.status === 'ready');
  if (!cue?.fallback) {
    panel.append(document.createTextNode('Unknown music cue.'));
  } else {
    const caption = document.createElement('p');
    caption.textContent = cue.caption ?? cue.id;
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.loop = cue.loop ?? cue.id === 'lounge_m0';
    audio.preload = 'none';
    audio.setAttribute('aria-label', `${cue.id} playback`);
    for (const [path, type] of [
      [cue.fallback.opus, 'audio/webm; codecs="opus"'],
      [cue.fallback.aac, 'audio/mp4'],
    ]) {
      const source = document.createElement('source');
      source.src = assetUrl(path!);
      source.type = type!;
      audio.append(source);
    }
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'Ready. Press play to listen.';
    audio.addEventListener('playing', () => { status.textContent = `Playing ${cue.id}. ${cue.caption ?? ''}`; });
    audio.addEventListener('pause', () => { status.textContent = 'Paused.'; });
    audio.addEventListener('error', () => { status.textContent = 'Music could not load. Try reloading.'; });
    panel.append(caption, audio, status);
  }
  document.body.append(panel);
}
