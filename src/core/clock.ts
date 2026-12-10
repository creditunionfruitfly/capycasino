/** Integer ticks are the authoritative play-time clock. Background time is discarded. */
export class PlayClock {
  static readonly hz = 30;
  #ticks: number;
  #remainder = 0;
  constructor(ticks = 0) {
    if (!Number.isSafeInteger(ticks) || ticks < 0) throw new RangeError('Invalid play ticks');
    this.#ticks = ticks;
  }
  get interpolation(): number { return this.#remainder; }
  get ticks(): number { return this.#ticks; }
  get seconds(): number { return this.#ticks / PlayClock.hz; }
  resetFrame(): void { this.#remainder = 0; }
  advance(elapsedSeconds: number, step: (seconds: number) => void): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) throw new RangeError('Invalid elapsed time');
    // Limit catch-up to five steps so a stalled tab cannot monopolize a frame.
    this.#remainder += Math.min(elapsedSeconds, 5 / PlayClock.hz) * PlayClock.hz;
    let count = 0;
    while (this.#remainder >= 1 - 1e-9) {
      this.#remainder = Math.max(0, this.#remainder - 1);
      this.#ticks++;
      step(1 / PlayClock.hz);
      count++;
    }
    return count;
  }
}
