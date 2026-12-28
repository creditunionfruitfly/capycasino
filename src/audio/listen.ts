import { isVoiceSpeaker, renderVoiceLine, voiceLineTiming, voiceProfiles } from './dialogue.ts';
import { heatCaptions, heatClip, isHeatSound, type HeatSound } from './heat-foley.ts';
import cues from '../../audio/cues.json' with { type: 'json' };
import flags from '../../data/flags.json' with { type: 'json' };
import { isLaborSound, laborCaption, laborClip, type LaborSound } from './labor-foley.ts';
import { contactClip, contactCaption, isStationContact, type StationContact } from './station-foley.ts';
import { audioBytes } from './music.ts';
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
  const speaker = requested.replace(/^voice-/, '');
  if (!requested || requested === 'voices' || isVoiceSpeaker(speaker)) {
    title.textContent = 'Dialogue voice audition';
    panel.setAttribute('aria-label', title.textContent);
    auditionVoice(panel, isVoiceSpeaker(speaker) ? speaker : 'mrs-tusk');
    document.body.append(panel);
    return;
  }
  if (isStationContact(requested) || isLaborSound(requested) || isHeatSound(requested)) {
    title.textContent = isHeatSound(requested) ? 'Staff sound audition'
      : isLaborSound(requested) ? 'Labor sound audition' : 'Station sound audition';
    panel.setAttribute('aria-label', title.textContent);
    auditionContact(panel, requested);
    document.body.append(panel);
    return;
  }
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

function auditionContact(panel: HTMLElement, name: StationContact | LaborSound | HeatSound) {
  const button = document.createElement('button');
  const status = document.createElement('p');
  button.textContent = 'Play ' + name.replaceAll('-', ' ');
  status.setAttribute('role', 'status');
  panel.append(button, status);
  const life = new AbortController();
  let ctx: AudioContext | undefined, buffer: AudioBuffer | undefined;
  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      life.abort();
      if (ctx) void ctx.close();
    }
  }, { signal: life.signal });
  button.onclick = async () => {
    button.disabled = true;
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      const clip = isHeatSound(name) ? undefined : isLaborSound(name) ? laborClip(name) : contactClip(name);
      buffer ??= isHeatSound(name) ? heatClip(ctx, name) : await ctx.decodeAudioData(await audioBytes(clip!.path, life.signal));
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => { source.disconnect(); button.disabled = false; };
      source.start(0, clip?.offset ?? 0, clip?.duration);
      status.textContent = isHeatSound(name) ? heatCaptions[name] : isLaborSound(name) ? laborCaption(name) : contactCaption(name);
    } catch {
      status.textContent = 'Sound unavailable.';
      button.disabled = false;
    }
  };
}

function auditionVoice(panel: HTMLElement, initial: keyof typeof voiceProfiles) {
  const speaker = document.createElement('select'), line = document.createElement('input');
  const play = document.createElement('button'), stop = document.createElement('button'), status = document.createElement('p');
  speaker.setAttribute('aria-label', 'Speaker');
  for (const [id, voice] of Object.entries(voiceProfiles)) speaker.add(new Option(voice.name, id));
  speaker.value = initial;
  line.setAttribute('aria-label', 'Line to audition');
  line.maxLength = 240;
  line.value = initial === 'dealer' ? 'Checks play.' : 'One moment, please. Have you seen the floor tonight?';
  play.textContent = 'Play voice';
  stop.textContent = 'Stop';
  status.setAttribute('role', 'status');
  panel.append(speaker, line, play, stop, status);
  const life = new AbortController();
  let ctx: AudioContext | undefined, source: AudioBufferSourceNode | undefined, request = 0;
  const buffers = new Map<string, AudioBuffer>();
  function silence() {
    request++;
    source?.stop();
    source = undefined;
    status.textContent = '';
  }
  stop.onclick = silence;
  speaker.onchange = silence;
  window.addEventListener('pagehide', event => {
    silence();
    if (!event.persisted) {
      life.abort();
      if (ctx) void ctx.close();
    }
  }, {signal: life.signal});
  play.onclick = async () => {
    silence();
    const id = speaker.value, seq = request;
    if (!isVoiceSpeaker(id) || !line.value.trim()) return;
    const voice = voiceProfiles[id], timing = voiceLineTiming(id, line.value);
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      const sheet = buffers.get(id) ?? ('generate' in voice ? voice.generate(ctx)
        : await ctx.decodeAudioData(await audioBytes(voice.path, life.signal)));
      buffers.set(id, sheet);
      if (seq !== request) return;
      source = ctx.createBufferSource();
      source.buffer = renderVoiceLine(ctx, sheet, timing);
      source.connect(ctx.destination);
      const playing = source;
      source.onended = () => { playing.disconnect(); if (source === playing) source = undefined; };
      source.start();
      status.textContent = voice.caption;
    } catch {
      if (seq === request) status.textContent = 'Voice unavailable.';
    }
  };
}
