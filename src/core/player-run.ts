import debt from '../../data/debt.json' with { type: 'json' };
import economy from '../../data/economy.json' with { type: 'json' };
import heat from '../../data/heat.json' with { type: 'json' };
import jobs from '../../data/jobs.json' with { type: 'json' };
import type { StationLedger } from '../games/station-ledger.ts';
import { PlayClock } from './clock.ts';

export interface SaveData {
  schemaVersion: 4;
  seed: string;
  ticks: number;
  name: string;
  balanceCents: number;
  wagers: StationLedger;
  heat: number;
  coolingTicks: number;
  consecutiveLosses: number;
  consecutiveLaborGigs: number;
  lastLaborCompletionTick: number;
}

export const ticksPerMinute = PlayClock.hz * 60;
export const lossLimit = debt.killScreen.straightLosses;
export const maxHeat = heat.thresholds.surround;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export function limitName(raw: string): string {
  let name = '';
  let count = 0;
  for (const { segment } of graphemes.segment(raw)) {
    if (++count > 16) break;
    name += segment;
  }
  return name;
}

export function normalizeName(raw: string): string {
  return limitName(raw.trim()).trimEnd();
}

export function freshRun(seed: string): SaveData {
  return { schemaVersion: 4, seed, ticks: 0, name: '', balanceCents: 100 * economy.startingBalance, wagers: {},
    heat: 0, coolingTicks: 0, consecutiveLosses: 0, consecutiveLaborGigs: 0, lastLaborCompletionTick: 0 };
}

export class PlayerRun {
  #data: SaveData;
  #laborAttempt?: symbol;
  constructor(data: SaveData) { this.#data = { ...data }; }
  get data(): Readonly<SaveData> { return this.#data; }
  get lossesRemaining(): number { return lossLimit - this.#data.consecutiveLosses; }
  get ended(): boolean { return this.lossesRemaining === 0; }

  get laborCooldownTicks(): number {
    if (this.#data.consecutiveLaborGigs < jobs.workLimit.maxConsecutiveGigs) return 0;
    return Math.max(0, jobs.workLimit.cooldownMinutes * ticksPerMinute - this.#ticksSinceLabor());
  }

  #ticksSinceLabor(): number { return this.#data.ticks - this.#data.lastLaborCompletionTick; }

  /** One attempt per run. Only a completed shift consumes an allowance. */
  startLaborShift(jobId: string) {
    if (!this.#data.name || this.ended || this.#laborAttempt || this.laborCooldownTicks > 0
      || !jobs.jobs.some(job => job.id === jobId)) return;
    const attempt = Symbol();
    this.#laborAttempt = attempt;
    const start = this.#data.ticks;
    const prior = this.#ticksSinceLabor() >= jobs.workLimit.cooldownMinutes * ticksPerMinute
      ? 0 : this.#data.consecutiveLaborGigs;
    return {
      abandon: () => {
        if (this.#laborAttempt === attempt) this.#laborAttempt = undefined;
      },
      complete: () => {
        if (this.#laborAttempt !== attempt || this.ended || this.#data.ticks - start < jobs.shiftSeconds * PlayClock.hz) return false;
        this.#laborAttempt = undefined;
        this.#data.consecutiveLaborGigs = prior + 1;
        this.#data.lastLaborCompletionTick = this.#data.ticks;
        return true;
      },
    };
  }

  setName(raw: string): boolean {
    const name = normalizeName(raw);
    if (!name || this.ended) return false;
    this.#data.name = name;
    return true;
  }

  /** Advance only from the fixed play clock. A signal restarts the quiet interval. */
  advanceTo(ticks: number, inOnsen: boolean): void {
    if (this.ended) return;
    const state = this.#data;
    if (!Number.isSafeInteger(ticks) || ticks < state.ticks) throw new RangeError('Invalid play ticks');
    if (state.heat > 0) {
      const rate = heat.cooling.perMinute * (inOnsen ? heat.cooling.onsenMultiplier : 1);
      const cooling = state.coolingTicks + (ticks - state.ticks) * rate;
      state.heat = Math.max(0, state.heat - Math.floor(cooling / ticksPerMinute));
      state.coolingTicks = state.heat === 0 ? 0 : cooling % ticksPerMinute;
    }
    state.ticks = ticks;
  }

  applyHeatSignal(signal: keyof typeof heat.signals): void {
    if (this.ended) return;
    const rule = heat.signals[signal];
    const amount = 'heat' in rule ? rule.heat : rule.heatPerPass;
    this.#data.heat = Math.min(maxHeat, this.#data.heat + amount);
    this.#data.coolingTicks = 0;
  }

  changeBalance(delta: number): boolean {
    const change = Math.round(delta * 100);
    const next = this.#data.balanceCents + change;
    if (this.ended || !Number.isSafeInteger(next) || next < 0 || next > Number.MAX_SAFE_INTEGER) return false;
    this.#data.balanceCents = next;
    return true;
  }

  applyWager(result: Pick<SaveData, 'balanceCents'|'wagers'>): void {
    this.#data.balanceCents = result.balanceCents;
    this.#data.wagers = result.wagers;
  }

  finishBattle(outcome: 'win' | 'loss'): void {
    if (this.ended) return;
    if (outcome === 'win') {
      this.#data.consecutiveLosses = 0;
      return;
    }
    const { balanceCents } = this.#data;
    const collection = Math.max(100 * debt.battleLoss.minimum, Math.round(balanceCents * debt.battleLoss.share));
    this.#data.balanceCents = Math.max(0, balanceCents - collection);
    this.#data.consecutiveLosses++;
  }
}
