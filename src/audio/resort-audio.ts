import manifest from '../../audio/cues.json' with { type: 'json' };
import { audioBytes, barSeconds, nextBar, renderedTheme, type Cue, type Deck, type MusicMode, type Theme } from './music.ts';

import { renderVoiceLine, voiceLineTiming, voiceSpeaker } from './dialogue.ts';
import { heatClip } from './heat-foley.ts';
import { heatArrangement, release, surround, type HeatPhase } from './heat-score.ts';
import { battleCards, battleStings, debtArrangement, debtCaption, debtLevel, duel, ending, type DebtMode, type DebtSound } from './debt-score.ts';
import { debtClip } from './debt-foley.ts';
import { laborCaption, laborClip, laborSheet, pour, type LaborSound } from './labor-foley.ts';
import { contactCaption, contactClip, settlementCue, type StationContact } from './station-foley.ts';

const buses = ['music', 'effects', 'voices', 'ambience', 'ui'] as const;
type Bus = typeof buses[number];
export type ResortVolumes = Record<Bus | 'master', number> & { mono: boolean; muted: boolean };
type Mix = Record<Bus, GainNode> & { master: GainNode };
type Track = { cue: Cue; theme: Theme; mode: MusicMode; at: number; slot: number; deck: Deck; fade: number };

export const cashOutCue = manifest.stingers.find(cue => cue.id === 'cash_out')!;
const score: { cues: Cue[]; zoneCues?: Record<string, string> } = manifest;
export function createResortAudio(tier: 'desktop' | 'phone' | 'low' | 'lowPhone') {
  let ctx: AudioContext | undefined, mix: Mix | undefined;
  let volumes: ResortVolumes = { master: 1, music: 1, effects: 1, voices: 1, ambience: 1, ui: 1, mono: false, muted: false };
  let title = true, zone = 'Grand Lobby', disposed = false, pageHidden = false;
  let current: Track | undefined, outgoing: Track | undefined;
  let pending: { cue: Cue; theme: Theme; at: number; immediate: boolean } | undefined;
  let labor: string | undefined, floorTheme: { cue: Cue; theme: Theme } | undefined;
  let heat = 0, phase: HeatPhase | undefined, staffSound: AudioBufferSourceNode | undefined;
  let debtMode: DebtMode = 'floor', reed = 0, detail: AudioBufferSourceNode | undefined;
  let scene: AbortController | undefined;
  let battleEvent = 0;
  let staffEpoch = 0, brass: AudioBuffer | undefined;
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
    if (value.muted || value.master <= 0 || value.effects <= 0) { stopLabor(); stopStaff(); stopDebt(); }
    if (!mix || !ctx) return;
    if (value.muted || value.master <= 0 || value.effects <= 0) stopStinger();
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

  const motifGain = () => title || labor || phase ? 0 : reed;
  function mixMotif() {
    const gain = motifGain();
    current?.deck.setMotifGain?.(gain);
    outgoing?.deck.setMotifGain?.(gain);
  }
  const interlude = (cue?: Cue) => cue === duel || cue === ending || cue?.trigger === 'labor';
  function select() {
    if (!ctx || disposed) return;
    const escorted = phase === 'surround' || phase === 'escort';
    const room = phase === 'room' || phase === 'release';
    const story = phase || labor ? undefined : debtMode === 'ending' ? ending : !title && debtMode === 'battle' ? duel : undefined;
    const id = labor ?? (title ? 'menu' : escorted ? surround.afterCue : room ? 'timeout_room' : score.zoneCues?.[zone] ?? 'main_pit');
    const base: Cue | undefined = story ?? score.cues.find(c => c.id === id && c.status === 'ready' && (c.trigger !== 'deferred' || escorted))
      ?? score.cues.find(c => c.id === 'lounge_m0');
    if (!base) return;
    const lead = room ? base : heatArrangement(base, heat);
    // Keep an already loaded reed at zero when the ledger clears. The next
    // room drops it, without restarting the current arrangement mid-phrase.
    const retained = requested === lead.id + ':reed' || floorTheme?.cue.id === lead.id && floorTheme.cue.motif;
    const cue: Cue = motifGain() || retained ? debtArrangement(base, lead) : lead;
    const key = cue.motif ? cue.id + ':reed' : cue.id;
    if (requested === key) return loading;
    request.abort();
    request = new AbortController();
    const signal = request.signal;
    requested = key;
    pending = undefined;
    error = null;
    if (cue === current?.cue && !(renderedOnly && current.mode === 'midi')) return;
    // A shift or duel can restore the last room even after losing connection.
    const cached = floorTheme?.cue === cue && !(renderedOnly && floorTheme.theme.mode === 'midi')
      ? floorTheme.theme : undefined;
    if (phase === 'surround' && cue.id === surround.afterCue && current?.cue.id !== cue.id && effectsEnabled()) {
      const epoch = staffEpoch;
      // A slow sting must never delay the cut. Discard it if the downbeat passed.
      void readSound(surround.fallback.opus).catch(() => readSound(surround.fallback.aac)).then(buffer => {
        if (epoch === staffEpoch && !signal.aborted && current?.cue.id !== cue.id) brass = buffer;
      }).catch(() => {});
    }
    let playing = cue;
    const ready = cached ? Promise.resolve(cached) : prepare(cue, signal).catch(async reason => {
      if (signal.aborted || base === cue) throw reason;
      if (cue.motif && lead !== base) {
        playing = lead;
        try { return await prepare(lead, signal); } catch { signal.throwIfAborted(); }
      }
      playing = base;
      return prepare(base, signal);
    });
    loading = ready.then(theme => {
      if (signal.aborted) return;
      const now = ctx!.currentTime + 0.035;
      const immediate = interlude(cue) || interlude(current?.cue) || room || phase === 'escort';
      const at = current && !immediate ? nextBar(current.at, barSeconds(current.cue), now) : now;
      pending = { cue: playing, theme, at, immediate };
      tick();
    }).catch(reason => {
      if (signal.aborted) return;
      error = reason instanceof Error ? reason.message : String(reason);
      if (story || interlude(current?.cue) || escorted || room || current?.cue.id === surround.afterCue) {
        current?.deck.stop(); outgoing?.deck.stop();
        current = outgoing = undefined;
      }
    });
    return loading;
  }

  function tick() {
    if (ctx?.state !== 'running' || document.hidden || pageHidden || disposed) return;
    const now = ctx.currentTime;
    if (current?.mode === 'midi' && current.cue.loop !== false && lastTick && now - lastTick > 0.22 && !renderedOnly) {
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
      const { cue, theme, at, immediate } = pending;
      // A throttled main thread may miss a whole boundary. Keep the old band playing to the next one.
      if (current && !immediate && now > at + 0.02) pending.at = nextBar(current.at, barSeconds(current.cue), now + 0.035);
      else {
        pending = undefined;
        const start = Math.max(now, at);
        const fade = !current ? 0 : immediate || cue.id === surround.afterCue ? .22 : Math.min(0.5, barSeconds(current.cue) / 4);
        const slot = current?.slot === 0 ? 1 : 0;
        const deck = theme.start(start, fade, slot);
        deck.setMotifGain?.(motifGain());
        if (brass && cue.id === surround.afterCue && phase === 'surround' && effectsEnabled()) {
          stopStinger();
          settlement = playSound(brass, 'effects', { stinger: true, at: start });
          brass = undefined;
        }
        if (cue.trigger !== 'labor' && cue !== duel) floorTheme = undefined;
        else if (current?.cue.trigger === 'zone') floorTheme = {cue: current.cue, theme: current.theme};
        outgoing = current;
        outgoing?.deck.fadeOut(start, start + fade);
        current = { cue, theme, mode: theme.mode, at: start, slot, deck, fade };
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
  const generated = new Map<string, AudioBuffer>();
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
    const sheetReady = 'path' in speaker ? readSound(speaker.path) : Promise.resolve().then(() => {
      if (sequence !== voiceNumber || disposed || hidden()) return;
      const buffer = generated.get(speakerId) ?? speaker.generate(context);
      generated.set(speakerId, buffer);
      return buffer;
    });
    void sheetReady.then(sheet => {
      if (!sheet || sequence !== voiceNumber || disposed || hidden()) return;
      const buffer = renderVoiceLine(context, sheet, timing);
      const elapsed = startedAt === undefined ? 0 : (performance.now() - startedAt) / 1000;
      if (elapsed < buffer.duration) voice = playSound(buffer, 'voices', {offset: elapsed});
      beginVoiceLine();
    }).catch(() => { if (sequence === voiceNumber) beginVoiceLine(); });
    return speaker.caption;
  }
  function effectsEnabled() {
    return !disposed && ctx?.state === 'running' && !hidden() && !volumes.muted && volumes.master > 0 && volumes.effects > 0;
  }
  function stopDebt() {
    scene?.abort();
    scene = undefined;
    detail?.stop();
    detail = undefined;
  }
  function setDebt(tier: number, progress: number, mode: DebtMode) {
    const level = debtLevel(tier, progress, mode);
    if (disposed || (mode === debtMode && Math.abs(level - reed) < .001)) return;
    const change = mode !== debtMode;
    const selectPart = !reed && level > 0;
    if (change) stopDebt();
    debtMode = mode;
    reed = level;
    mixMotif();
    if (change || selectPart) void select();
  }
  function playDebt(sound: DebtSound) {
    const caption = debtCaption(sound);
    if (!effectsEnabled() || title || labor || phase || debtMode === 'quiet') return caption;
    const { signal } = (scene ??= new AbortController());
    if (sound === 'card' || sound === 'reveal') return playContact(battleCards[sound], undefined, signal);
    if (sound === 'item' || sound === 'approach') {
      detail?.stop();
      detail = playSound(debtClip(ctx!, sound), 'effects');
    } else {
      const event = ++battleEvent;
      const fire = () => { if (!signal.aborted && event === battleEvent) playStinger(battleStings[sound], undefined, signal); };
      if (sound === 'start' && requested === duel.id && loading) void loading.then(fire);
      else fire();
    }
    return caption;
  }
  function stopStaff() {
    staffEpoch++;
    staffSound?.stop();
    staffSound = undefined;
    brass = undefined;
  }
  function setHeat(value: number, next?: HeatPhase) {
    if (disposed || (heat === value && phase === next)) return;
    const changed = phase !== next;
    heat = value;
    phase = next;
    if (changed) {
      if (phase) stopDebt();
      mixMotif();
      stopStaff();
      if (phase === 'release') playStinger(release);
      if (effectsEnabled() && (phase === 'surround' || phase === 'room')) {
        staffSound = playSound(heatClip(ctx!, phase === 'surround' ? 'radio' : 'newspaper'), 'effects');
      }
    }
    void select();
  }
  const workshop = new Set<AudioBufferSourceNode>();
  let laborEpoch = 0, action = 0, stopPour: (() => void) | undefined;
  function stopLabor() {
    laborEpoch++;
    stopPour?.();
    stopPour = undefined;
    for (const sound of workshop) sound.stop();
    workshop.clear();
  }
  function setLabor(id?: string) {
    if (disposed) return;
    const cue = score.cues.find(c => c.id === id && c.trigger === 'labor' && c.status === 'ready');
    if (labor === cue?.id) return;
    stopLabor();
    labor = cue?.id;
    if (labor) stopDebt();
    mixMotif();
    if (labor && effectsEnabled()) void readSound(laborSheet).catch(() => {});
    void select();
  }
  function playLabor(name: LaborSound) {
    const caption = laborCaption(name);
    if (!labor || !effectsEnabled()) return caption;
    const loop = name === 'seedling-pour';
    if (loop && stopPour) return caption;
    stopPour?.();
    stopPour = undefined;
    const clip = laborClip(name), epoch = laborEpoch, sequence = ++action;
    const deadline = ctx!.currentTime + .35;
    void readSound(clip.path).then(buffer => {
      if (epoch !== laborEpoch || !effectsEnabled()) return;
      if (loop) {
        // A release or cancellation can arrive while the sheet is decoding.
        if (sequence === action) stopPour = pour(ctx!, mix!.effects, buffer);
      } else if (ctx!.currentTime <= deadline && workshop.size < 3) {
        const sound = playSound(buffer, 'effects', clip);
        if (sound) {
          workshop.add(sound);
          sound.addEventListener('ended', () => workshop.delete(sound), {once: true});
        }
      }
    }).catch(() => {});
    return caption;
  }

  function playContact(name: StationContact, position?: [number, number, number], signal?: AbortSignal) {
    if (effectsEnabled()) {
      const { path, offset, duration } = contactClip(name);
      const epoch = soundEpoch, deadline = ctx!.currentTime + .35;
      void readSound(path).then(buffer => {
        if (signal?.aborted || !effectsEnabled() || epoch !== soundEpoch || ctx!.currentTime > deadline ||
          contactsPlaying.size >= (tier === 'desktop' ? 8 : 4)) return;
        const source = playSound(buffer, 'effects', { position, offset, duration });
        if (source) {
          contactsPlaying.add(source);
          const stop = () => source.stop();
          signal?.addEventListener('abort', stop, { once: true });
          source.addEventListener('ended', () => {
            signal?.removeEventListener('abort', stop);
            contactsPlaying.delete(source);
          }, { once: true });
        }
      }).catch(() => {});
    }
    return contactCaption(name);
  }
  function playSettlement(stakeCents: number, grossCents: number, jackpot = false, position?: [number, number, number]) {
    return playStinger(settlementCue(stakeCents, grossCents, jackpot), position);
  }
  function stopStinger() {
    settlementNumber++;
    settlement?.stop();
    settlement = undefined;
  }
  function playStinger(cue: typeof cashOutCue | undefined, position?: [number, number, number], signal?: AbortSignal) {
    if (!cue) return '';
    stopStinger();
    if (effectsEnabled() && !signal?.aborted) {
      const sequence = settlementNumber, deadline = ctx!.currentTime + 1;
      const eligible = () => sequence === settlementNumber && effectsEnabled() && ctx!.currentTime <= deadline;
      signal?.addEventListener('abort', () => {
        if (sequence === settlementNumber) stopStinger();
      }, { once: true });
      void readSound(cue.fallback.opus).catch(error => {
        if (!eligible()) throw error;
        return readSound(cue.fallback.aac);
      }).then(buffer => {
        if (!eligible()) return;
        // The cashier can switch to the title as a room's final bar finishes.
        const now = ctx!.currentTime;
        const track = current && (current.at <= now || cue === battleStings.start && current.cue === duel)
          ? current : outgoing ?? current;
        const beat = track && 60 / track.cue.tempoBpm;
        const at = track && beat ? track.at + Math.max(0, Math.ceil((now-track.at) / beat)) * beat : now;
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
      stopDebt();
      stopLabor();
      stopStaff();
      silenceVoice();
      stopStinger();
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
        window.addEventListener('blur', stopLabor);
        timer = window.setInterval(tick, 30);
      }
      await ctx.resume();
      if (ctx.state !== 'running' || hidden()) throw new Error('Music needs a foreground gesture');
      if (error) requested = '';
      await select();
      if (error) throw new Error(error);
    },
    playSound, playContact, playSettlement, playVoice, stopVoice, silenceVoice, setHeat, setDebt, playDebt, setLabor, playLabor, stopLabor,
    playInteraction(kind: 'pie-open' | 'pie-choose' | 'chip') { return playContact(kind); },
    playCashOut(signal?: AbortSignal) { return playStinger(cashOutCue, undefined, signal); },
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
    setTitle(onTitle: boolean) {
      title = onTitle;
      if (title) { stopDebt(); reed = 0; debtMode = 'floor'; mixMotif(); }
      if (title) setHeat(0);
      if (title && labor) setLabor();
      else void select();
    },
    setZone(name: string) { zone = name; void select(); },
    getPlaybackState() {
      const track = current && ctx!.currentTime >= current.at ? current : outgoing;
      return {
        cue: track?.cue.id ?? null, mode: track?.mode ?? null, startedAt: track?.at ?? 0,
        motifGain: track?.cue.motif ? motifGain() : 0,
        barSeconds: track ? barSeconds(track.cue) : 0, fadingUntil: track ? track.at + track.fade : 0, error,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generated.clear();
      stopDebt();
      stopStaff();
      stopStinger();
      stopLabor();
      floorTheme = undefined;
      stopVoice();
      request.abort();
      lifetime.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      window.removeEventListener('online', retry);
      window.removeEventListener('blur', stopLabor);
      current?.deck.stop();
      outgoing?.deck.stop();
      synthLife.abort();
      if (ctx) void ctx.close().catch(() => {});
    },
  };
}
