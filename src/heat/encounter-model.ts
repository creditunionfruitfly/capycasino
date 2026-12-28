import dialogue from '../../data/heat-dialogue.json' with { type: 'json' };
import heat from '../../data/heat.json' with { type: 'json' };
import roster from '../../data/resort-staff.json' with { type: 'json' };
import { PlayClock } from '../core/clock.ts';
import { heatCaptions } from '../audio/heat-foley.ts';
import { release, type HeatPhase } from '../audio/heat-score.ts';

export type HeatBoss = 'mrs-tusk' | 'mr-marlowe';
export type HeatAction = 'continue' | 'leave' | 'flat' | 'pause' | 'resume' | 'skip' | 'retry';
export interface HeatView {
  phase: HeatPhase;
  heat: number;
  ticks: number;
  signal?: keyof typeof heat.signals;
  boss?: HeatBoss;
  remainingTicks?: number;
  balanceCents?: number;
  flatCents?: number;
  seated?: boolean;
  repeat?: boolean;
  paused?: boolean;
  busy?: boolean;
  disabled?: boolean;
  error?: string;
}
export type Choice = { id: HeatAction | 'offer' | 'back'; label: string; disabled?: boolean };

export function heatBoss(ticks: number): HeatBoss {
  return Math.floor(ticks / (PlayClock.hz * roster.bossShiftSeconds)) % 2 === 0 ? 'mrs-tusk' : 'mr-marlowe';
}
export function roomTime(ticks: number) {
  const seconds = Math.max(0, Math.ceil(ticks / PlayClock.hz));
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
const money = (cents: number) => 'CB$ ' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 });
const fee = heat.timeOut.skipCost * 100;
const leave: Choice = { id: 'leave', label: 'Leave' }, stay: Choice = { id: 'continue', label: 'Continue' };
const headings: Record<HeatPhase, [string, string]> = {
  notice: ['Pit notice', 'Earlier cut · ' + Math.round(100 * heat.countermeasures.noticedPenetration) + '% of the shoe'],
  watch: ['Under watch', 'No entry mid-shoe'],
  backoff: ['Table limit', 'One fixed stake'],
  host: ['Slot host', 'Change of scene'],
  surround: ['Security', heatCaptions.radio + ' [brass chord]'],
  escort: ['CCTV · Escort', '[fluorescent lights hum]'],
  room: ['Time out', heatCaptions.newspaper],
  release: ['Free to go', release.caption],
};
export function staffLine(view: HeatView) {
  const { phase, ticks } = view;
  const boss = view.boss ?? heatBoss(ticks);
  const [title, detail] = headings[phase];
  const { signal, repeat } = view;
  if (phase === 'host') {
    const key = signal === 'swoop' ? 'swoop' : signal === 'luck' ? 'lucky' : 'host';
    return { id: 'primrose', line: dialogue.primrose[key], title, detail };
  }
  if (phase === 'room' || phase === 'release') {
    const key = repeat ? (phase === 'room' ? 'again' : 'solved') : phase;
    return { id: 'officer-doze', line: dialogue['officer-doze'][key], title, detail };
  }
  const bank = signal === 'swoop' || signal === 'slotScouting';
  let key: keyof typeof dialogue['mrs-tusk'] = phase;
  if (phase === 'notice' && signal === 'luck') key = 'lucky';
  else if (phase === 'notice' && bank) key = 'machines';
  else if (phase === 'watch' && bank) key = 'watchBank';
  else if (phase === 'surround' && repeat) key = 'again';
  else if (phase === 'backoff') {
    if (!view.seated) key = 'standing';
    else if (signal === 'edgeSortRequest') key = 'turn';
    else if (signal === 'tableHopping') key = 'hopping';
    else if (signal === 'betTracksCount' || signal === 'indexPlay') key = 'count';
    else if (signal === 'luck') key = 'windfall';
  }
  return { id: boss, line: dialogue[boss][key], title, detail };
}
export function response(view: HeatView, confirming: boolean): { reason: string; choices: Choice[] } {
  const { phase, signal, seated, flatCents, balanceCents = 0, error } = view;
  if (error) return { reason: error, choices: [{ id: 'retry', label: 'Try again' }] };
  const reason = signal ? dialogue.signals[signal] : '';
  if (phase === 'surround' || phase === 'escort') return { reason: phase === 'escort' ? 'On the way to time out' : reason, choices: [] };
  if (phase === 'release') return { reason: 'Heat returns to ' + heat.timeOut.heatAfter, choices: [stay] };
  if (phase === 'room') {
    const enough = balanceCents >= fee;
    if (confirming && enough) return {
      reason: 'Skip time out? You’ll have ' + money(balanceCents - fee) + ' left.',
      choices: [{ id: 'skip', label: 'Pay ' + money(fee) }, { id: 'back', label: 'Back' }],
    };
    return {
      reason: (view.paused ? 'Paused · ' : '') + 'Balance ' + money(balanceCents) + (enough ? '' : ' · Short ' + money(fee - balanceCents)),
      choices: [view.paused ? { id: 'resume', label: 'Resume' } : { id: 'pause', label: 'Pause' },
        { id: 'offer', label: 'Skip · ' + money(fee), disabled: !enough }],
    };
  }
  if (!seated) return { reason, choices: [stay] };
  if (phase === 'host') return { reason, choices: [leave] };
  if (phase === 'backoff') return { reason, choices: flatCents && flatCents > 0
    ? [{ id: 'flat', label: 'Flat ' + money(flatCents) }, leave] : [leave] };
  return { reason, choices: [stay, leave] };
}
