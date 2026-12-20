// A4.5 Hands and chords: spread, hand sync, register, low intervals, voice-leading.
import { clusters, type Note } from '../notes.ts';
import { seventhFalls } from '../../drills.ts';
import type { Onset } from '../align.ts';
import type { GridRef } from '../reference.ts';
import { T } from '../thresholds.ts';
import { median, percentile, stat, type Stat } from '../stats.ts';

export interface ChordsMetrics {
  /** Spread of every chord of 3+ notes in one hand. */
  spread: { medianMs: number; together: number; n: number } | null;
  /** Onset of the right hand minus the left, where both strike together. */
  handSync: Stat | null;
  register: { L: [number, number] | null; R: [number, number] | null; overlap: number | null };
  /** Chords with an interval smaller than the low-register limit. */
  lowMud: { count: number; of: number; examples: { t: number; low: number; interval: number }[] };
  /** Total semitone movement between successive voicings (3+ notes, same size), and how often the 7th fell to the next 3rd. */
  voiceLeading: { moves: number; meanMovement: number; seventhToThird: { yes: number; of: number } } | null;
}

export function chordsMetrics(notes: Note[], onsets: Onset[] | null, ref: GridRef | null = null): ChordsMetrics {
  const cl = clusters(notes);
  const spreads: number[] = [];
  const sync: number[] = [];
  let mud = 0, mudOf = 0;
  const examples: ChordsMetrics['lowMud']['examples'] = [];
  for (const c of cl) {
    const rh = c.notes.filter((n) => n.hand !== 'L');
    const lh = c.notes.filter((n) => n.hand === 'L');
    for (const hand of [rh, lh]) if (hand.length >= 3) spreads.push(Math.max(...hand.map((n) => n.tOn)) - Math.min(...hand.map((n) => n.tOn)));
    if (rh.length && lh.length) sync.push(Math.min(...rh.map((n) => n.tOn)) - Math.min(...lh.map((n) => n.tOn)));
    if (c.notes.length >= 2) {
      mudOf++;
      const ps = c.notes.map((n) => n.pitch).sort((a, b) => a - b);
      for (let i = 1; i < ps.length; i++) {
        const lim = T.LOW_INTERVALS.find(([top]) => ps[i - 1] <= top);
        if (lim && ps[i] - ps[i - 1] < lim[1]) { mud++; if (examples.length < 3) examples.push({ t: c.t, low: ps[i - 1], interval: ps[i] - ps[i - 1] }); break; }
      }
    }
  }
  const range = (h: 'L' | 'R'): [number, number] | null => {
    const ps = notes.filter((n) => (n.hand ?? 'R') === h).map((n) => n.pitch);
    return ps.length >= 8 ? [percentile(ps, 0.05), percentile(ps, 0.95)] : null;
  };
  const rL = range('L'), rR = range('R');
  const lhMax = notes.filter((n) => n.hand === 'L').map((n) => n.pitch);
  const rhPs = notes.filter((n) => n.hand === 'R').map((n) => n.pitch);
  const overlap = lhMax.length && rhPs.length ? rhPs.filter((p) => p < Math.max(...lhMax)).length / rhPs.length : null;

  // Voice leading between successive chord voicings (needs the grid to know the chords).
  let voiceLeading: ChordsMetrics['voiceLeading'] = null;
  if (onsets) {
    const chordOnsets = onsets.filter((o) => o.chord && o.notes.length >= 3 && o.onBeat);
    let moves = 0, total = 0, sy = 0, sof = 0;
    for (let i = 1; i < chordOnsets.length; i++) {
      const a = chordOnsets[i - 1], b = chordOnsets[i];
      if (a.notes.length !== b.notes.length || !a.chord || !b.chord) continue;
      const pa = a.notes.map((n) => n.pitch).sort((x, y) => x - y), pb = b.notes.map((n) => n.pitch).sort((x, y) => x - y);
      total += pa.reduce((s, p, j) => s + Math.abs(p - pb[j]), 0);
      moves++;
      sof++;
      if (seventhFalls(a.chord, pa, b.chord, pb)) sy++;
    }
    if (moves >= 2) voiceLeading = { moves, meanMovement: total / moves, seventhToThird: { yes: sy, of: sof } };
  }
  // With a grid, pair the hands at each strong beat even when they are further apart than a cluster.
  if (ref) {
    sync.length = 0;
    const lead = ref.countInBars * 4;
    for (let bar = 1; bar <= ref.loopBars; bar++) for (const beat of [0, 2]) {
      const g = ref.startMs + (lead + (bar - 1) * 4 + beat) * ref.beatMs;
      const near = notes.filter((n) => Math.abs(n.tOn - g) <= ref.beatMs * 0.25);
      const l = near.filter((n) => n.hand === 'L'), r = near.filter((n) => n.hand !== 'L');
      if (l.length && r.length) sync.push(Math.min(...r.map((n) => n.tOn)) - Math.min(...l.map((n) => n.tOn)));
    }
  }
  return {
    spread: spreads.length >= 3 ? { medianMs: median(spreads), together: spreads.filter((s) => s < T.TOGETHER_MS).length / spreads.length, n: spreads.length } : null,
    handSync: sync.length >= 5 ? stat(sync) : null,
    register: { L: rL, R: rR, overlap },
    lowMud: { count: mud, of: mudOf, examples },
    voiceLeading,
  };
}
