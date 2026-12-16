// Timing against a grid: the Digitakt's clock or the on-screen metronome.
// Pure, no DOM. USB adds a few ms of jitter, so differences under 15 ms are
// reported as on time.

export const TIMING_THRESHOLD_MS = 15;
export const PPQN = 24;

export type Division = '16th' | '8th-triplet';
const STEP: Record<Division, number> = { '16th': 6, '8th-triplet': 8 };

/** Where the grid is: a tick index at a time, and the tick length. */
export interface GridState {
  source: 'clock' | 'metronome';
  /** A reference tick: index (counted from bar 1 beat 1) and when it happened. */
  refTick: number;
  refTime: number;
  tickMs: number;
  bpm: number;
}

export interface Placement {
  offsetMs: number;   // negative = early
  bar: number;        // 1-based
  beat: number;       // 1-4
  sub: number;        // 0-based subdivision index within the beat
  strong: boolean;    // lands on a beat
  phase: number;      // 0-1 position within the beat
}

export function metronomeGrid(startTime: number, bpm: number): GridState {
  return { source: 'metronome', refTick: 0, refTime: startTime, tickMs: 60000 / (bpm * PPQN), bpm };
}

export function place(t: number, g: GridState, division: Division = '16th'): Placement {
  const idx = g.refTick + (t - g.refTime) / g.tickMs;
  const step = STEP[division];
  const nearest = Math.round(idx / step) * step;
  const offsetMs = (idx - nearest) * g.tickMs;
  const beatIdx = Math.floor(nearest / PPQN);
  const phase = (((idx % PPQN) + PPQN) % PPQN) / PPQN;
  return {
    offsetMs,
    bar: Math.floor(beatIdx / 4) + 1,
    beat: (((beatIdx % 4) + 4) % 4) + 1,
    sub: Math.round((((nearest % PPQN) + PPQN) % PPQN) / step),
    strong: nearest % PPQN === 0,
    phase,
  };
}

export interface TimingSummary {
  count: number;
  meanMs: number;
  spreadMs: number;   // standard deviation
  trend: 'rushing' | 'dragging' | 'steady';
  swing: number | null; // long:short ratio of swung 8ths; 1 = straight, 2 = triplet swing
  onTime: number;     // share within the threshold, 0-1
}

export function summarise(placements: Placement[]): TimingSummary {
  const n = placements.length;
  if (!n) return { count: 0, meanMs: 0, spreadMs: 0, trend: 'steady', swing: null, onTime: 0 };
  const offs = placements.map((p) => p.offsetMs);
  const mean = offs.reduce((a, b) => a + b, 0) / n;
  const spread = Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  const trend = mean <= -TIMING_THRESHOLD_MS ? 'rushing' : mean >= TIMING_THRESHOLD_MS ? 'dragging' : 'steady';
  // Off-beat 8ths sit between 45% and 80% of the beat: their phase gives the ratio.
  const swungPhases = placements.map((p) => p.phase).filter((ph) => ph >= 0.45 && ph <= 0.8);
  let swing: number | null = null;
  if (swungPhases.length >= 4) {
    const s = [...swungPhases].sort((a, b) => a - b);
    const med = s[s.length >> 1];
    swing = med / (1 - med);
  }
  return {
    count: n,
    meanMs: mean,
    spreadMs: spread,
    trend,
    swing,
    onTime: offs.filter((o) => Math.abs(o) < TIMING_THRESHOLD_MS).length / n,
  };
}

/** "+18 MS", "−6 MS", "ON TIME" (inside the jitter threshold). */
export function fmtOffset(ms: number): string {
  if (Math.abs(ms) < TIMING_THRESHOLD_MS) return 'ON TIME';
  return `${ms > 0 ? '+' : '−'}${Math.round(Math.abs(ms))} MS`;
}
