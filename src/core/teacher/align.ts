// Alignment (A4.1, click mode): each onset cluster is placed on the band's grid. Straight arithmetic.
import { clusters, type Note } from './notes.ts';
import { chordAt, sameChord, type GridRef } from './reference.ts';
import { T } from './thresholds.ts';
import type { ChordSpec } from '../theory.ts';

export type Mix = 'L' | 'R' | 'B';

export interface Onset {
  /** ms from take start (first note of the cluster). */
  t: number;
  notes: Note[];
  /** Beat counted from the first beat of bar 1 after the count-in (so 0 is the downbeat of bar 1). */
  beat: number;
  /** 1-based bar after the count-in. */
  bar: number;
  /** 0 to 3 for an onset on a beat; the fractional position otherwise. */
  beatInBar: number;
  /** Within ON_BEAT_WINDOW of a beat. */
  onBeat: boolean;
  /** Signed ms against the beat: positive is late. NaN when not on a beat. */
  offsetMs: number;
  mix: Mix;
  chord: ChordSpec | null;
  /** Beats 1 and 3. */
  strong: boolean;
  /** The chord here differs from the chord at the previous onset. */
  changeHere: boolean;
  /** Mean pitch movement from this hand's previous onset, semitones (absolute); null with no previous. */
  leap: { L: number | null; R: number | null };
  /** Ms since the previous onset; null for the first. */
  gapMs: number | null;
}

const meanPitch = (ns: Note[]) => ns.reduce((a, n) => a + n.pitch, 0) / ns.length;

export function placeOnsets(notes: Note[], ref: GridRef, clusterMs: number = T.CLUSTER_MS): { onsets: Onset[]; dropped: number } {
  const cl = clusters(notes, clusterMs);
  const out: Onset[] = [];
  let dropped = 0;
  const lastPitch: Record<'L' | 'R', number | null> = { L: null, R: null };
  let prevChord: ChordSpec | null = null;
  let prevT: number | null = null;
  const lead = ref.countInBars * 4;
  for (const c of cl) {
    const abs = (c.t - ref.startMs) / ref.beatMs;
    const rel = abs - lead;
    const nb = Math.round(rel);
    const onBeat = Math.abs(rel - nb) <= T.ON_BEAT_WINDOW;
    const gridPos = onBeat ? nb : rel;
    const bar = Math.floor(gridPos / 4) + 1;
    if (rel < -T.ON_BEAT_WINDOW - 1e-9 || bar < 1 || bar > ref.loopBars) { dropped++; continue; }
    const beatInBar = onBeat ? ((nb % 4) + 4) % 4 : ((gridPos % 4) + 4) % 4;
    const hands = new Set(c.notes.map((n) => n.hand ?? 'R'));
    const mix: Mix = hands.size > 1 ? 'B' : hands.has('L') ? 'L' : 'R';
    const chord = chordAt(ref, bar, Math.floor(beatInBar));
    const lh = c.notes.filter((n) => n.hand === 'L');
    const rh = c.notes.filter((n) => n.hand !== 'L');
    const leap = {
      L: lh.length && lastPitch.L !== null ? Math.abs(meanPitch(lh) - lastPitch.L) : null,
      R: rh.length && lastPitch.R !== null ? Math.abs(meanPitch(rh) - lastPitch.R) : null,
    };
    if (lh.length) lastPitch.L = meanPitch(lh);
    if (rh.length) lastPitch.R = meanPitch(rh);
    out.push({
      t: c.t, notes: c.notes, beat: rel, bar, beatInBar, onBeat,
      offsetMs: onBeat ? (rel - nb) * ref.beatMs : NaN,
      mix, chord, strong: onBeat && (beatInBar === 0 || beatInBar === 2),
      changeHere: !!prevChord && !!chord && !sameChord(prevChord, chord),
      leap, gapMs: prevT === null ? null : c.t - prevT,
    });
    prevChord = chord;
    prevT = c.t;
  }
  return { onsets: out, dropped };
}
