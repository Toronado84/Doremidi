import { PPQN, type GridState } from './timing.ts';

// MIDI clock tracker: 24 ppqn from the Digitakt II. Pure, no DOM.
// [T] Whether the L6max forwards clock to USB is untested. If no tick arrives
// for NO_CLOCK_MS the tracker reports 'none' and the app falls back to an
// on-screen visual metronome at the tempo set in Settings.

export const NO_CLOCK_MS = 1000;
const WINDOW = 48; // two beats of ticks

export type Transport = 'stopped' | 'playing' | 'unknown';

export interface ClockState {
  present: boolean;
  bpm: number | null;
  transport: Transport;
  ticks: number;
  lastTickAt: number | null;
}

export class ClockTracker {
  private times: number[] = [];
  private ticks = 0;
  private transport: Transport = 'unknown';
  private lastTickAt: number | null = null;
  /** True once a Start has been seen, so tick 0 is bar 1 beat 1. */
  private phaseKnown = false;

  tick(t: number): void {
    this.lastTickAt = t;
    this.times.push(t);
    if (this.times.length > WINDOW + 1) this.times.shift();
    this.ticks++;
  }

  start(): void { this.transport = 'playing'; this.ticks = 0; this.phaseKnown = true; }
  continue(): void { this.transport = 'playing'; }
  stop(): void { this.transport = 'stopped'; }

  /**
   * The bar grid for timing, or null. Needs a Start: joining a running clock
   * gives tempo but not where beat 1 is. [T] Song Position Pointer could fix that.
   */
  grid(now: number): GridState | null {
    const s = this.state(now);
    if (!s.present || !s.bpm || !this.phaseKnown || this.transport !== 'playing' || this.lastTickAt === null) return null;
    return { source: 'clock', refTick: this.ticks - 1, refTime: this.lastTickAt, tickMs: 60000 / (s.bpm * PPQN), bpm: s.bpm };
  }

  /** Median-interval BPM: robust to the few ms of USB jitter. */
  bpm(): number | null {
    if (this.times.length < 7) return null;
    const iv: number[] = [];
    for (let i = 1; i < this.times.length; i++) iv.push(this.times[i] - this.times[i - 1]);
    iv.sort((a, b) => a - b);
    const mid = iv.length >> 1;
    const median = iv.length % 2 ? iv[mid] : (iv[mid - 1] + iv[mid]) / 2;
    if (median <= 0) return null;
    return 60000 / (median * PPQN);
  }

  state(now: number): ClockState {
    const present = this.lastTickAt !== null && now - this.lastTickAt < NO_CLOCK_MS;
    if (!present && this.times.length) this.times = [];
    return {
      present,
      bpm: present ? this.bpm() : null,
      transport: this.transport,
      ticks: this.ticks,
      lastTickAt: this.lastTickAt,
    };
  }
}
