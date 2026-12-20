// A4.2 Timing. Offsets are judged against beats; off-beat eighths feed the swing ratio only.
import type { Onset } from '../align.ts';
import { bpmOf, type GridRef } from '../reference.ts';
import { T } from '../thresholds.ts';
import { median, slope, stat, type Stat } from '../stats.ts';

export interface TimingMetrics {
  /** Every on-beat onset. Positive is late. */
  offset: Stat;
  byBeat: Partial<Record<1 | 2 | 3 | 4, Stat>>;
  byHand: { L?: Stat; R?: Stat };
  byBar: Record<number, Stat>;
  /** Tempo the player actually kept, minus the band's, in BPM; null with too few onsets. */
  drift: { bpm: number; n: number } | null;
  hesitations: { afterBar: number; gapBeats: number }[];
  swing: { ratio: number; n: number } | null;
}

export function timingMetrics(onsets: Onset[], ref: GridRef): TimingMetrics {
  const on = onsets.filter((o) => o.onBeat);
  const byBeat: TimingMetrics['byBeat'] = {};
  for (const b of [1, 2, 3, 4] as const) {
    const xs = on.filter((o) => o.beatInBar === b - 1).map((o) => o.offsetMs);
    if (xs.length) byBeat[b] = stat(xs);
  }
  const byHand: TimingMetrics['byHand'] = {};
  const L = on.filter((o) => o.mix === 'L').map((o) => o.offsetMs);
  const R = on.filter((o) => o.mix === 'R').map((o) => o.offsetMs);
  if (L.length) byHand.L = stat(L);
  if (R.length) byHand.R = stat(R);
  const byBar: TimingMetrics['byBar'] = {};
  const bars = [...new Set(on.map((o) => o.bar))];
  for (const b of bars) byBar[b] = stat(on.filter((o) => o.bar === b).map((o) => o.offsetMs));

  let drift: TimingMetrics['drift'] = null;
  if (on.length >= 8) {
    const k = slope(on.map((o) => o.t), on.map((o) => o.offsetMs));
    drift = { bpm: bpmOf(ref) / (1 + k) - bpmOf(ref), n: on.length };
  }
  const hesitations: TimingMetrics['hesitations'] = [];
  for (const o of onsets) if (o.gapMs !== null && o.gapMs > T.HESITATION_BEATS * ref.beatMs) hesitations.push({ afterBar: Math.max(1, o.bar - 1), gapBeats: o.gapMs / ref.beatMs });

  // Swing: on-beat, then an off-beat in the middle of the beat, then the next beat.
  const ratios: number[] = [];
  for (let i = 0; i + 2 < onsets.length; i++) {
    const a = onsets[i], m = onsets[i + 1], c = onsets[i + 2];
    if (!a.onBeat || m.onBeat || !c.onBeat) continue;
    const frac = m.beat - Math.floor(m.beat);
    if (frac < 0.3 || frac > 0.85 || Math.round(c.beat) !== Math.round(a.beat) + 1) continue;
    const long = m.t - a.t, short = c.t - m.t;
    if (short > 0) ratios.push(long / short);
  }
  const swing = ratios.length >= 4 ? { ratio: median(ratios), n: ratios.length } : null;
  return { offset: stat(on.map((o) => o.offsetMs)), byBeat, byHand, byBar, drift, hesitations, swing };
}
