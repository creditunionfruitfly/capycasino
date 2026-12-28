import heat from '../../data/heat.json' with { type: 'json' };
import { voiceLineTiming, voiceSpeaker } from '../audio/dialogue.ts';
import type { ResortAudio } from '../floor/resort-audio-controls.ts';
import { heatBoss, response, roomTime, staffLine, type Choice, type HeatAction, type HeatView } from './encounter-model.ts';
import './encounter.css';

export { heatBoss, type HeatBoss, type HeatAction, type HeatView } from './encounter-model.ts';
export type { HeatPhase } from '../audio/heat-score.ts';

const layout = `
  <header>
    <div class="heat-post">
      <h2 id="heat-heading"></h2><span id="heat-time" role="timer" aria-label="Time remaining"></span>
      <small id="heat-caption"></small>
    </div>
    <div class="heat-number">
      <svg viewBox="0 0 56 44" aria-hidden="true">
        <path d="M9 10l6 4m3-11 3 7m7-10v8m10-5-3 7m12 0-6 4M9 34l6-4m3 11 3-7m7 10v-8m10 5-3-7m12 0-6-4"/>
        <path id="heat-lid"/><circle id="heat-iris" cx="28" cy="22"/>
      </svg>
      <span>Heat <b id="heat-count"></b></span>
    </div>
  </header>
  <section class="heat-desk">
    <div class="heat-credit">
      <strong id="heat-speaker"></strong><span id="heat-reason" role="status"></span>
    </div>
    <div id="heat-actions" role="group" aria-label="Your response"></div>
    <button type="button" id="heat-read">
      <svg viewBox="0 0 640 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M26 10Q36 4 58 7L64 1L88 7Q205 3 302 6T555 6Q624 0 622 21Q645 28 635 55Q643 78 618 81Q613 98 555 93Q448 98 333 94Q205 98 152 94Q57 99 34 91Q11 92 12 74Q-4 67 6 46Q0 26 19 21Z"/>
      </svg>
      <span id="heat-line" aria-hidden="true"></span>
    </button>
  </section>
  <span id="heat-transcript" role="status" aria-atomic="true"></span>`;

const fields = ['phase','heat','signal','boss','balanceCents','flatCents','paused','busy','seated','disabled','error','repeat'] as const;

/** The floor owns every decision and every tick. This view only owns the local
 * skip confirmation and the reveal synchronized with the Voices bus. */
export function bindHeatEncounter(audio: ResortAudio | undefined, reduce: HTMLInputElement, choose: (action: HeatAction) => void) {
  const dialog = document.createElement('dialog');
  dialog.id = 'heat-encounter';
  dialog.setAttribute('aria-labelledby', 'heat-heading');
  dialog.innerHTML = layout;
  document.getElementById('resort')!.append(dialog);
  const get = (id: string) => dialog.querySelector<HTMLElement>('#heat-' + id)!;
  const actions = get('actions'), read = get('read'), transcript = get('transcript'), time = get('time');
  const spoken = document.createTextNode(''), rest = document.createElement('span');
  rest.style.visibility = 'hidden';
  get('line').append(spoken, rest);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let view: HeatView | undefined, confirming = false, disposed = false;
  let words: ReturnType<typeof staffLine> | undefined;
  let frame = 0, revision = 0, timer = 0, speaking = false;

  function finish() {
    revision++;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    if (speaking) audio?.stopVoice();
    speaking = false;
    spoken.data = words?.line ?? '';
    rest.textContent = '';
    read.setAttribute('aria-label', 'Replay line');
  }
  function say() {
    if (!words || !view || view.disabled || document.hidden) return;
    const { line, id } = words, token = revision;
    const timing = voiceLineTiming(id, line);
    const instant = reduce.checked || motion.matches;
    speaking = true;
    read.setAttribute('aria-label', 'Finish line');
    spoken.data = instant ? line : '';
    rest.textContent = instant ? '' : line;
    function begin() {
      if (revision !== token) return;
      timer = window.setTimeout(finish, timing.durationMs + 50);
      if (instant) return;
      const start = performance.now();
      let cursor = 0;
      function reveal(now: number) {
        if (revision !== token) return;
        const before = cursor;
        while (cursor < timing.reveals.length && timing.reveals[cursor]!.atMs <= now - start) cursor++;
        if (cursor !== before) {
          const end = timing.reveals[cursor - 1]!.end;
          spoken.data = line.slice(0, end);
          rest.textContent = line.slice(end);
        }
        if (cursor < timing.reveals.length) frame = requestAnimationFrame(reveal);
      }
      reveal(start);
    }
    if (audio) audio.playVoice(id, line, begin);
    else begin();
  }
  read.onclick = () => {
    if (blocked()) return;
    if (speaking) finish(); else say();
  };
  function blocked() { return !view || view.busy || view.disabled; }
  function act(id: Choice['id']) {
    if (blocked()) return;
    if (id === 'offer' || id === 'back') {
      confirming = id === 'offer';
      showChoices(true);
    } else {
      if (id === 'skip' && !confirming) return;
      choose(id);
    }
  }
  function showChoices(focus: boolean) {
    if (!view) return;
    const { reason, choices } = response(view, confirming);
    const hint = view.busy ? 'Saving…' : reason;
    if (get('reason').textContent !== hint) get('reason').textContent = hint;
    read.setAttribute('aria-disabled', String(!!blocked()));
    dialog.dataset.error = String(Boolean(view.error));
    const buttons = choices.map(choice => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = choice.label;
      button.dataset.action = choice.id;
      button.disabled = !!choice.disabled;
      button.setAttribute('aria-disabled', String(!!choice.disabled || !!blocked()));
      button.onclick = () => { if (!choice.disabled && button.isConnected) act(choice.id); };
      return button;
    });
    actions.replaceChildren(...buttons);
    actions.hidden = !buttons.length;
    const preferred = buttons.find(button => button.dataset.action === 'back') ?? buttons[0] ?? read;
    if (!dialog.open) {
      preferred.autofocus = true;
      dialog.showModal();
      preferred.autofocus = false;
    }
    if (focus && !view.disabled) preferred.focus({ preventScroll: true });
  }
  function escape() {
    if (blocked() || view?.error) return;
    if (confirming) act('back');
    else if (view?.phase === 'room') act(view.paused ? 'resume' : 'pause');
    else if (actions.querySelector('[data-action=continue]')) act('continue');
  }
  dialog.oncancel = e => { e.preventDefault(); escape(); };
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (e.repeat && ['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); return; }
    if (e.key === 'Escape') { e.preventDefault(); escape(); return; }
    const buttons = Array.from(actions.querySelectorAll<HTMLButtonElement>('button:enabled'));
    if (!buttons.length) return;
    const direction = ['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : ['ArrowRight','ArrowDown'].includes(e.key) ? 1 : 0;
    if (direction) {
      e.preventDefault();
      const index = buttons.findIndex(button => button === document.activeElement);
      buttons[(index + direction + buttons.length) % buttons.length]!.focus();
    }
  };
  function update(next?: HeatView) {
    if (disposed) return;
    if (!next) {
      if (view) {
        finish();
        audio?.setHeat(view.heat);
        view = words = undefined;
        confirming = false;
        transcript.textContent = '';
        dialog.close();
      }
      return;
    }
    const previous = view, changed = previous?.phase !== next.phase;
    if (next.phase === 'room') {
      const remaining = roomTime(next.remainingTicks ?? 0);
      if (time.textContent !== remaining) time.textContent = remaining;
    }
    const sameBoss = !changed || (previous?.phase === 'surround' && next.phase === 'escort');
    const boss = next.boss ?? (sameBoss ? previous?.boss : undefined) ?? heatBoss(next.ticks);
    view = { ...next, boss };
    if (previous && fields.every(key => previous[key] === view![key]) && dialog.open) return;
    if (changed || view.error || view.disabled || view.balanceCents !== previous?.balanceCents) confirming = false;
    const staff = staffLine(view);
    const fresh = changed || staff.id !== words?.id || staff.line !== words?.line;
    if (fresh || view.disabled) finish();
    words = staff;
    audio?.setHeat(view.heat, view.phase);
    const voice = voiceSpeaker(staff.id)!;
    dialog.dataset.phase = view.phase;
    dialog.dataset.speaker = staff.id;
    time.hidden = view.phase !== 'room';
    get('heading').textContent = staff.title;
    get('speaker').textContent = voice.name;
    get('caption').textContent = staff.detail;
    get('count').textContent = String(view.heat);
    const { noticed, watched, backedOff, surround } = heat.thresholds;
    const opening = view.heat >= surround ? 24 : view.heat >= backedOff ? 19 : view.heat >= watched ? 14 : view.heat >= noticed ? 8 : 0;
    get('lid').setAttribute('d', 'M3 22Q28 ' + (22 - opening) + ' 53 22Q28 ' + (22 + opening) + ' 3 22Z');
    get('iris').setAttribute('r', String(opening * .32));
    showChoices(fresh || !!view.error || actions.contains(document.activeElement) || !!previous?.disabled || !!previous?.busy);
    if (fresh) {
      transcript.textContent = [staff.title, 'Heat ' + view.heat, staff.detail, voice.caption, staff.line].join('. ');
      spoken.data = staff.line;
      say();
    }
  }
  function hidden() { if (document.hidden && view) finish(); }
  function reduceNow() { if (view && (reduce.checked || motion.matches)) finish(); }
  const life = new AbortController();
  document.addEventListener('visibilitychange', hidden, { signal: life.signal });
  motion.addEventListener('change', reduceNow, { signal: life.signal });
  reduce.addEventListener('change', reduceNow, { signal: life.signal });
  function dispose() {
    update();
    disposed = true;
    life.abort();
    dialog.remove();
  }
  return { dialog, update, dispose };
}
