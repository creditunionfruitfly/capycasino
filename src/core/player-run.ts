import debt from '../../data/debt.json' with { type: 'json' };
import economy from '../../data/economy.json' with { type: 'json' };
import heat from '../../data/heat.json' with { type: 'json' };
import jobs from '../../data/jobs.json' with { type: 'json' };
import type { StationLedger } from '../games/station-ledger.ts';
import { compsAllowed, cool, observe, reconcileTerms, type Pit } from '../heat/watch.ts';
import type { Collection } from '../debt/collection.ts';
import { advanceBook, type Ledger } from '../debt/ledger.ts';
import { PlayClock } from './clock.ts';

export interface SaveData {
  schemaVersion: 6;
  ledger?: Ledger;
  collection?: Collection;
  runNumber: number;
  bestScoreCents: number | null;
  cashOut?: ReturnType<typeof cashOutTotals>;
  seed: string;
  ticks: number;
  name: string;
  balanceCents: number;
  wagers: StationLedger;
  heat: number;
  pit?: Pit;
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

export function freshRun(seed: string, previous?: Pick<SaveData, 'runNumber' | 'bestScoreCents'>): SaveData {
  return { schemaVersion: 6, runNumber: (previous?.runNumber ?? 0) + 1, bestScoreCents: previous?.bestScoreCents ?? null,
    seed, ticks: 0, name: '', balanceCents: 100 * economy.startingBalance, wagers: {},
    heat: 0, coolingTicks: 0, consecutiveLosses: 0, consecutiveLaborGigs: 0, lastLaborCompletionTick: 0 };
}

/** The station ledger has already credited every completed receipt, including zero returns. */
export function pendingWagers(wagers: StationLedger) {
  return Object.entries(wagers).flatMap(([station, { round }]) => {
    if (station.startsWith('npc-') || !round || round.grossCents !== undefined) return [];
    const { dueTick } = round.privateState;
    return [{ station, profileId: round.profileId, actions: [...round.actions],
      dueTick: typeof dueTick === 'number' ? dueTick : undefined }];
  });
}

export function cashOutTotals(balanceCents: number, debtCents = 0) {
  return { reason: 'cash-out' as const, balanceCents, debtCents, scoreCents: balanceCents - debtCents };
}

export class PlayerRun {
  #data: SaveData;
  #laborAttempt?: symbol;
  constructor(data: SaveData) { this.#data = { ...data }; }
  get data(): Readonly<SaveData> { return this.#data; }
  get lossesRemaining(): number { return lossLimit - this.#data.consecutiveLosses; }
  get ended(): boolean { return this.lossesRemaining === 0 || !!this.#data.cashOut; }

  /** Stage Heat and the accepted receipt together. A cancelled or failed
   * write leaves the live histories, clock, balance and shoe untouched. */
  stageObservation(change: (next: SaveData) => boolean) {
    const live = this.#data;
    if (this.ended || live.collection) return;
    // Observation only updates receipt counters. Share immutable history here
    // so every bet needn't copy pages of interest, items and cooldowns.
    const next = { ...live, pit: structuredClone(live.pit), ledger: live.ledger && { ...live.ledger } };
    const beforeNerve = live.ledger?.nerve ?? 0;
    if (!change(next)) return;
    const candidate = new PlayerRun(next);
    const quiet = next.heat === live.heat && next.coolingTicks === live.coolingTicks;
    let applied = false;
    return {
      candidate,
      apply: () => {
        if (applied || this.ended) return false;
        applied = true;
        live.pit = next.pit;
        if (live.ledger && next.ledger) {
          const { hands, biggest, invited, unread, drinksAt, compCents, nerve } = next.ledger;
          const restored = Math.min(100, live.ledger.nerve + nerve - beforeNerve);
          Object.assign(live.ledger, { hands, biggest, invited, unread, drinksAt, compCents, nerve: restored });
          if (restored === 100) live.ledger.soak = 0;
        }
        this.applyWager(next);
        // The clock may have moved while storage was writing a quiet receipt.
        // Never roll back time or a quiet minute of cooling.
        if (!quiet) {
          live.heat = next.heat;
          live.coolingTicks = next.coolingTicks;
        }
        reconcileTerms(live);
        return true;
      },
    };
  }

  /** Ledger decisions pause the clock and use the same durable write lock
   * as wagers and payroll. A rejected revision never changes the live book. */
  stageLedger(change: (next: SaveData) => boolean) {
    const live = this.#data;
    if (!live.ledger || !live.name || this.ended || this.#laborAttempt || live.pit?.custody || live.pit?.warning) return;
    const next: SaveData = { ...live, ledger: structuredClone(live.ledger) };
    if (!change(next)) return;
    let applied = false;
    return {
      candidate: new PlayerRun(next),
      apply: () => {
        if (applied || this.ended || next.ticks !== live.ticks) return false;
        applied = true;
        live.balanceCents = next.balanceCents;
        live.consecutiveLosses = next.consecutiveLosses;
        live.ledger = next.ledger;
        if (next.collection) live.collection = next.collection;
        else delete live.collection;
        return true;
      },
    };
  }

  get compsAvailable() {
    return !this.ended && compsAllowed(this.#data);
  }

  /** Stage the entire change without touching the live run until storage commits. */
  cashOut(): PlayerRun | undefined {
    const data = this.#data;
    if (data.collection || data.pit?.custody || data.pit?.warning || data.heat >= maxHeat) return;
    if (!data.name || this.ended || this.#laborAttempt || pendingWagers(data.wagers).length) return;
    const cashOut = cashOutTotals(data.balanceCents, data.ledger?.owed);
    const bestScoreCents = Math.max(data.bestScoreCents ?? cashOut.scoreCents, cashOut.scoreCents);
    return new PlayerRun({ ...data, cashOut, bestScoreCents });
  }

  get laborStreak(): number {
    return this.#ticksSinceLabor() >= jobs.workLimit.cooldownMinutes * ticksPerMinute
      ? 0 : this.#data.consecutiveLaborGigs;
  }

  get laborCooldownTicks(): number {
    if (this.#data.consecutiveLaborGigs < jobs.workLimit.maxConsecutiveGigs) return 0;
    return Math.max(0, jobs.workLimit.cooldownMinutes * ticksPerMinute - this.#ticksSinceLabor());
  }

  #ticksSinceLabor(): number { return this.#data.ticks - this.#data.lastLaborCompletionTick; }

  /** One attempt per run. Only a completed shift consumes an allowance. */
  startLaborShift(jobId: string) {
    if (this.#data.collection || this.#data.pit?.custody || this.#data.pit?.warning) return;
    if (!this.#data.name || this.ended || this.#laborAttempt || this.laborCooldownTicks > 0
      || !jobs.jobs.some(job => job.id === jobId)) return;
    const attempt = Symbol();
    this.#laborAttempt = attempt;
    const start = this.#data.ticks;
    const prior = this.laborStreak;
    const ready = () => this.#laborAttempt === attempt && !this.ended
      && this.#data.ticks - start >= jobs.shiftSeconds * PlayClock.hz;
    const stage = () => {
      if (!ready()) return;
      const progress = { consecutiveLaborGigs: prior + 1, lastLaborCompletionTick: this.#data.ticks };
      const candidate = new PlayerRun({ ...this.#data, ...progress });
      return {
        candidate,
        // Preserve the live run and its ledger for receipts queued behind this wage.
        apply: () => {
          if (!ready()) return false;
          this.#laborAttempt = undefined;
          Object.assign(this.#data, progress, { balanceCents: candidate.data.balanceCents });
          return true;
        },
      };
    };
    return {
      ready, stage,
      abandon: () => {
        if (this.#laborAttempt === attempt) this.#laborAttempt = undefined;
      },
      complete: () => stage()?.apply() ?? false,
    };
  }

  setName(raw: string): boolean {
    const name = normalizeName(raw);
    if (!name || this.ended) return false;
    this.#data.name = name;
    return true;
  }

  /** Advance only from the fixed play clock. A signal restarts the quiet interval. */
  advanceTo(ticks: number, inOnsen: boolean, soaking = inOnsen): void {
    if (this.ended || this.#data.collection) return;
    const state = this.#data;
    if (!Number.isSafeInteger(ticks) || ticks < state.ticks) throw new RangeError('Invalid play ticks');
    if (state.heat > 0 && !state.pit?.custody) {
      const rate = heat.cooling.perMinute * (inOnsen ? heat.cooling.onsenMultiplier : 1);
      const cooling = state.coolingTicks + (ticks - state.ticks) * rate;
      if (cooling >= ticksPerMinute) cool(state, Math.floor(cooling / ticksPerMinute));
      state.coolingTicks = state.heat === 0 ? 0 : cooling % ticksPerMinute;
    }
    advanceBook(state, ticks, soaking);
    state.ticks = ticks;
  }

  applyHeatSignal(signal: keyof typeof heat.signals): void {
    if (this.ended) return;
    observe(this.#data, signal, signal === 'slotScouting' || signal === 'swoop');
  }

  changeBalance(delta: number): boolean {
    const change = Math.round(delta * 100);
    const next = this.#data.balanceCents + change;
    if (this.ended || !Number.isSafeInteger(next) || next < 0 || next > Number.MAX_SAFE_INTEGER) return false;
    this.#data.balanceCents = next;
    return true;
  }

  applyWager(result: Pick<SaveData, 'balanceCents'|'wagers'>): void {
    if (this.ended) return;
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
