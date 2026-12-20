// A4.4 Dynamics and touch (velocity only), plus a legato measure on single-note lines.
import type { Note } from '../notes.ts';
import { clusters } from '../notes.ts';
import type { Onset } from '../align.ts';
import { percentile, stat, type Stat } from '../stats.ts';

export interface DynamicsMetrics {
  vel: { L?: Stat; R?: Stat; all: Stat };
  range: { p10: number; p90: number; n: number };
  /** RH mean minus LH mean; null unless both hands have notes. */
  balance: number | null;
  /** Mean velocity of off-beat onsets minus on-beat onsets (RH single notes); null with too few. */
  evenness: { diff: number; nOn: number; nOff: number } | null;
  /** Mean gap (positive) or overlap (negative) between consecutive RH finger lengths, ms. */
  legato: { gapMs: number; n: number } | null;
}

export function dynamicsMetrics(notes: Note[], onsets: Onset[] | null): DynamicsMetrics {
  const v = (h: 'L' | 'R') => notes.filter((n) => n.hand === h).map((n) => n.onVel);
  const L = v('L'), R = v('R');
  const all = notes.map((n) => n.onVel);
  const balance = L.length >= 5 && R.length >= 5 ? stat(R).mean - stat(L).mean : null;
  let evenness: DynamicsMetrics['evenness'] = null;
  if (onsets) {
    const rh = onsets.filter((o) => o.mix === 'R' && o.notes.length === 1);
    const on = rh.filter((o) => o.onBeat).map((o) => o.notes[0].onVel);
    const off = rh.filter((o) => !o.onBeat).map((o) => o.notes[0].onVel);
    if (on.length >= 5 && off.length >= 5) evenness = { diff: stat(off).mean - stat(on).mean, nOn: on.length, nOff: off.length };
  }
  const line = clusters(notes.filter((n) => n.hand !== 'L')).filter((c) => c.notes.length === 1).map((c) => c.notes[0]);
  const gaps: number[] = [];
  for (let i = 1; i < line.length; i++) {
    const gap = line[i].tOn - line[i - 1].tOffFinger;
    if (line[i].tOn - line[i - 1].tOn < 900) gaps.push(gap);
  }
  return {
    vel: { L: L.length ? stat(L) : undefined, R: R.length ? stat(R) : undefined, all: stat(all) },
    range: { p10: percentile(all, 0.1), p90: percentile(all, 0.9), n: all.length },
    balance, evenness,
    legato: gaps.length >= 5 ? { gapMs: stat(gaps).mean, n: gaps.length } : null,
  };
}
