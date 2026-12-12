import manifest from '../../audio/cues.json' with { type: 'json' };
import { audioBytes, barSeconds, nextBar, renderedTheme, type Cue, type Deck, type MusicMode, type Theme } from './music.ts';

import { renderVoiceLine, voiceLineTiming, voiceSpeaker } from './dialogue.ts';
import { contactCaption, contactClip, settlementCue, type StationContact } from './station-foley.ts';

const buses = ['music', 'effects', 'voices', 'ambience', 'ui'] as const;
type Bus = typeof buses[number];
export type ResortVolumes = Record<Bus | 'master', number> & { mono: boolean; muted: boolean };
type Mix = Record<Bus, GainNode> & { master: GainNode };
type Track = { cue: Cue; mode: MusicMode; at: number; slot: number; deck: Deck; fade: number };

const score: { cues: Cue[]; zoneCues?: Record<string, string> } = manifest;
export function createResortAudio(tier: 'desktop' | 'phone' | 'low' | 'lowPhone') {
  let ctx: AudioContext | undefined, mix: Mix | undefined;
  let volumes: ResortVolumes = { master: 1, music: 1, effects: 1, voices: 1, ambience: 1, ui: 1, mono: false, muted: false };
  let title = true, zone = 'Grand Lobby', disposed = false, pageHidden = false;
  let current: Track | undefined, outgoing: Track | undefined;
  let pending: { cue: Cue; theme: Theme; at: number } | undefined;
  let requested = '', loading: Promise<void> | undefined, request = new AbortController();
  const synthLife = new AbortController();
  let synth: ReturnType<typeof import('./midi-theme.ts').openSynth> | undefined;
  let renderedOnly = false, error: string | null = null;
  const lifetime = new AbortController();
  let preview: Promise<AudioBuffer> | undefined, lastPreview = -Infinity;
  let timer: number | undefined, lastTick = 0, missed: number[] = [];

  function setVolumes(value: ResortVolumes) {
    volumes = { ...value };
    if (value.muted || value.master <= 0 || value.voices <= 0) silenceVoice();
    if (!mix || !ctx) return;
    mix.master.channelCountMode = 'explicit';
    mix.master.channelCount = value.mono ? 1 : 2;
    for (const bus of ['master', ...buses] as const) {
      const gain = value.muted && bus === 'master' ? 0 : Math.max(0, Math.min(1, value[bus]));
      const parameter = mix[bus].gain, now = ctx.currentTime;
      parameter.cancelScheduledValues(now);
      if (gain === 0) parameter.setValueAtTime(0, now);
      else parameter.setTargetAtTime(gain, now, 0.01);
    }
  }
  function useRenders() {
    if (renderedOnly || disposed) return;
    renderedOnly = true;
    if (!current) synthLife.abort();
    requested = '';
    void select();
  }

  async function startSynth(context: AudioContext, music: GainNode) {
    const budget = 12_000, deadline = performance.now() + budget;
    const timeout = new Error('Music synthesizer startup timed out');
    let timer: number | undefined;
    const opening = import('./midi-theme.ts').then(module => {
      synthLife.signal.throwIfAborted();
      if (performance.now() >= deadline) throw timeout;
      return module.openSynth(context, music, manifest.bank.file,
        manifest.voiceCaps[tier === 'low' ? 'lowPhone' : tier], synthLife.signal, useRenders);
    });
    try {
      const load = await Promise.race([opening, new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(timeout), budget);
      })]);
      // A blocked main thread can finish initialization before the overdue timer runs.
      if (performance.now() >= deadline) throw timeout;
      return load;
    } catch (reason) {
      synthLife.abort();
      throw reason;
    } finally { window.clearTimeout(timer); }
  }

  async function prepare(cue: Cue, signal: AbortSignal) {
    const context = ctx!, music = mix!.music;
    if (!renderedOnly && context.audioWorklet) {
      synth ??= startSynth(context, music);
      try {
        const load = await synth;
        signal.throwIfAborted();
        return await load(cue, signal);
      } catch (reason) {
        if (signal.aborted) throw reason;
        // A missing MIDI affects this cue only. A failed bank or worklet affects the session.
        await synth.catch(() => { renderedOnly = true; });
      }
    }
    return renderedTheme(context, music, cue, signal);
  }

  function select() {
    if (!ctx || disposed) return;
    const id = title ? 'menu' : score.zoneCues?.[zone] ?? 'main_pit';
    const cue = score.cues.find(c => c.id === id && c.status === 'ready' && c.trigger !== 'deferred')
      ?? score.cues.find(c => c.id === 'lounge_m0');
    if (!cue || requested === cue.id) return loading;
    request.abort();
    request = new AbortController();
    const signal = request.signal;
    requested = cue.id;
    pending = undefined;
    error = null;
    if (cue === current?.cue && !(renderedOnly && current.mode === 'midi')) return;
    loading = prepare(cue, signal).then(theme => {
      if (signal.aborted) return;
      const now = ctx!.currentTime + 0.035;
      const at = current ? nextBar(current.at, barSeconds(current.cue), now) : now;
      pending = { cue, theme, at };
      tick();
    }).catch(reason => {
      if (!signal.aborted) error = reason instanceof Error ? reason.message : String(reason);
    });
    return loading;
  }

  function tick() {
    if (ctx?.state !== 'running' || document.hidden || pageHidden || disposed) return;
    const now = ctx.currentTime;
    if (current?.mode === 'midi' && lastTick && now - lastTick > 0.22 && !renderedOnly) {
      missed = missed.filter(time => now - time < 6);
      missed.push(now);
      if (missed.length >= 3) useRenders();
    }
    lastTick = now;
    if (outgoing && current && now >= current.at + current.fade) {
      outgoing.deck.stop();
      outgoing = undefined;
      if (renderedOnly && current.mode !== 'midi') synthLife.abort();
    }
    if (pending && !outgoing && now + 0.065 >= pending.at) {
      const { cue, theme, at } = pending;
      // A throttled main thread may miss a whole boundary. Keep the old band playing to the next one.
      if (current && now > at + 0.02) pending.at = nextBar(current.at, barSeconds(current.cue), now + 0.035);
      else {
        pending = undefined;
        const start = Math.max(now, at), fade = current ? Math.min(0.5, barSeconds(current.cue) / 4) : 0;
        const slot = current?.slot === 0 ? 1 : 0;
        const deck = theme.start(start, fade, slot);
        outgoing = current;
        outgoing?.deck.fadeOut(start, start + fade);
        current = { cue, mode: theme.mode, at: start, slot, deck, fade };
      }
    }
    outgoing?.deck.tick(now, now + 0.2);
    current?.deck.tick(now, now + 0.2);
  }

  let duck: GainNode | undefined, ducking = 0;
  function playSound(buffer: AudioBuffer, bus: Exclude<Bus, 'music'>, options: {
    position?: [number, number, number]; stinger?: boolean; offset?: number; duration?: number; at?: number;
  } = {}) {
    if (disposed || ctx?.state !== 'running' || !mix || hidden()) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    let panner: PannerNode | undefined;
    if (options.position) {
      panner = ctx.createPanner();
      panner.panningModel = tier === 'desktop' ? 'HRTF' : 'equalpower';
      const [x,y,z] = options.position;
      panner.positionX.value = x; panner.positionY.value = y; panner.positionZ.value = z;
      source.connect(panner).connect(mix[bus]);
    } else source.connect(mix[bus]);
    const shouldDuck = bus === 'voices' || options.stinger;
    if (shouldDuck && ++ducking === 1) duck!.gain.setTargetAtTime(0.72, ctx.currentTime, 0.04);
    source.onended = () => {
      source.disconnect(); panner?.disconnect();
      if (shouldDuck && --ducking === 0 && !disposed) duck!.gain.setTargetAtTime(1, ctx!.currentTime, 0.15);
    };
    source.start(options.at ?? 0, options.offset ?? 0, options.duration);
    return source;
  }

  const buffers = new Map<string, Promise<AudioBuffer>>();
  const contactsPlaying = new Set<AudioBufferSourceNode>();
  let settlement: AudioBufferSourceNode | undefined;
  let settlementNumber = 0, soundEpoch = 0;
  function readSound(path: string) {
    let buffer = buffers.get(path);
    if (!buffer) {
      buffer = audioBytes(path, lifetime.signal).then(bytes => ctx!.decodeAudioData(bytes)).catch(reason => {
        buffers.delete(path);
        throw reason;
      });
      buffers.set(path, buffer);
    }
    return buffer;
  }
  let voice: AudioBufferSourceNode | undefined, voiceNumber = 0;
  let beginReveal: (() => void) | undefined, revealTimer: number | undefined;
  function beginVoiceLine() {
    if (revealTimer !== undefined) window.clearTimeout(revealTimer);
    revealTimer = undefined;
    const begin = beginReveal;
    beginReveal = undefined;
    begin?.();
  }
  function stopVoice() {
    voiceNumber++;
    voice?.stop();
    voice = undefined;
    beginReveal = undefined;
    beginVoiceLine();
  }
  function silenceVoice() {
    const begin = beginReveal;
    stopVoice();
    begin?.();
  }
  function playVoice(speakerId: string, line: string, onStart?: () => void) {
    stopVoice();
    const speaker = voiceSpeaker(speakerId), timing = voiceLineTiming(speakerId, line);
    if (!speaker || !timing.reveals.length || ctx?.state !== 'running' || disposed || hidden() ||
        volumes.muted || volumes.voices <= 0 || volumes.master <= 0) {
      onStart?.();
      return speaker?.caption ?? '';
    }
    const sequence = voiceNumber, context = ctx;
    let startedAt: number | undefined;
    beginReveal = () => { startedAt = performance.now(); onStart?.(); };
    // A slow first download must never hold the written conversation hostage.
    revealTimer = window.setTimeout(beginVoiceLine, 180);
    void readSound(speaker.path).then(sheet => {
      if (sequence !== voiceNumber || disposed || hidden()) return;
      const buffer = renderVoiceLine(context, sheet, timing);
      const elapsed = startedAt === undefined ? 0 : (performance.now() - startedAt) / 1000;
      if (elapsed < buffer.duration) voice = playSound(buffer, 'voices', {offset: elapsed});
      beginVoiceLine();
    }).catch(() => { if (sequence === voiceNumber) beginVoiceLine(); });
    return speaker.caption;
  }
  function effectsEnabled() {
    return !disposed && !hidden() && ctx?.state === 'running' && !volumes.muted && volumes.master > 0 && volumes.effects > 0;
  }
  function playContact(name: StationContact, position?: [number, number, number]) {
    if (effectsEnabled()) {
      const { path, offset, duration } = contactClip(name);
      const epoch = soundEpoch, deadline = ctx!.currentTime + .35;
      void readSound(path).then(buffer => {
        if (!effectsEnabled() || epoch !== soundEpoch || ctx!.currentTime > deadline ||
          contactsPlaying.size >= (tier === 'desktop' ? 8 : 4)) return;
        const source = playSound(buffer, 'effects', { position, offset, duration });
        if (source) {
          contactsPlaying.add(source);
          source.addEventListener('ended', () => contactsPlaying.delete(source), { once: true });
        }
      }).catch(() => {});
    }
    return contactCaption(name);
  }
  function playSettlement(stakeCents: number, grossCents: number, jackpot = false, position?: [number, number, number]) {
    const cue = settlementCue(stakeCents, grossCents, jackpot);
    if (!cue) return '';
    const sequence = ++settlementNumber, epoch = soundEpoch;
    settlement?.stop();
    settlement = undefined;
    if (effectsEnabled()) {
      const deadline = ctx!.currentTime + 1;
      void readSound(cue.fallback.opus).catch(() => {
        if (disposed) throw Error('Audio closed');
        return readSound(cue.fallback.aac);
      }).then(buffer => {
        if (!effectsEnabled() || sequence !== settlementNumber || epoch !== soundEpoch || ctx!.currentTime > deadline) return;
        const now = ctx!.currentTime;
        const beat = current && 60 / current.cue.tempoBpm;
        const at = current && beat && current.at <= now ? current.at + Math.ceil((now-current.at) / beat) * beat : now;
        settlement = playSound(buffer, 'effects', { position, stinger: true, at });
      }).catch(() => {});
    }
    return cue.caption;
  }

  const hidden = () => pageHidden || document.hidden;
  function visibility() {
    if (!ctx || disposed) return;
    lastTick = 0;
    if (hidden()) {
      soundEpoch++;
      silenceVoice();
      settlement?.stop();
      for (const source of contactsPlaying) source.stop();
      void ctx.suspend().catch(() => {});
    }
    else void ctx.resume().then(() => tick()).catch(() => {});
  }
  function hide() { pageHidden = true; visibility(); }
  function show() { pageHidden = false; visibility(); }
  function retry() {
    if (error) { requested = ''; void select(); }
  }

  return {
    async unlock() {
      if (disposed || hidden()) throw new Error('Music is unavailable while the page is hidden');
      if (!ctx) {
        ctx = new AudioContext();
        mix = Object.fromEntries(['master', ...buses].map(bus => [bus, ctx!.createGain()])) as Mix;
        duck = ctx.createGain();
        duck.connect(mix.master);
        for (const bus of buses) mix[bus].connect(bus === 'music' ? duck : mix.master);
        mix.master.connect(ctx.destination);
        setVolumes(volumes);
        document.addEventListener('visibilitychange', visibility);
        window.addEventListener('pagehide', hide);
        window.addEventListener('pageshow', show);
        window.addEventListener('online', retry);
        timer = window.setInterval(tick, 30);
      }
      await ctx.resume();
      if (ctx.state !== 'running' || hidden()) throw new Error('Music needs a foreground gesture');
      if (error) requested = '';
      await select();
      if (error) throw new Error(error);
    },
    playSound, playContact, playSettlement, playVoice, stopVoice,
    playInteraction(kind: 'pie-open' | 'pie-choose' | 'chip') { return playContact(kind); },
    async auditionEffects() {
      if (ctx?.state !== 'running' || !mix || disposed || hidden()) return false;
      try {
        preview ??= audioBytes('audio/sfx/chip-clack.wav', lifetime.signal).then(bytes => ctx!.decodeAudioData(bytes));
        const buffer = await preview;
        if (disposed || hidden() || ctx.state !== 'running' || ctx.currentTime - lastPreview < Math.max(0.12, buffer.duration)) return false;
        playSound(buffer, 'effects');
        lastPreview = ctx.currentTime;
        return true;
      } catch { preview = undefined; return false; }
    },
    setVolumes,
    setTitle(onTitle: boolean) { title = onTitle; void select(); },
    setZone(name: string) { zone = name; void select(); },
    getPlaybackState() {
      const track = current && ctx!.currentTime >= current.at ? current : outgoing;
      return {
        cue: track?.cue.id ?? null, mode: track?.mode ?? null, startedAt: track?.at ?? 0,
        barSeconds: track ? barSeconds(track.cue) : 0, fadingUntil: track ? track.at + track.fade : 0, error,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopVoice();
      request.abort();
      lifetime.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      window.removeEventListener('online', retry);
      current?.deck.stop();
      outgoing?.deck.stop();
      synthLife.abort();
      if (ctx) void ctx.close().catch(() => {});
    },
  };
}
