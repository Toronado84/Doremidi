// A4.3 Pitch, against a chord grid: strong beats should carry chord tones; beat 1 should land on a 3rd or 7th.
import type { Onset } from '../align.ts';
import { degreeOfPc, tones, type ChordSpec, type Degree } from '../../theory.ts';
import type { GridRef } from '../reference.ts';

export interface PitchNote { bar: number; beat: number; pitch: number; pc: number; ok: boolean; near: boolean; degree: Degree | null }
export interface PitchMetrics {
  /** Right-hand notes on beats 1 and 3, judged. */
  judged: PitchNote[];
  wrong: PitchNote[];
  nearMiss: number;
  /** Bars (1-based) with no right-hand note on beat 1. */
  missedBars: number[];
  guide: { landed: number; bars: number; perBar: Record<number, boolean | null> };
  chordToneShare: number | null;
}

const isNear = (c: ChordSpec, pc: number) => tones(c).some((t) => (t + 1) % 12 === pc || (t + 11) % 12 === pc);

export function pitchMetrics(onsets: Onset[], ref: GridRef): PitchMetrics {
  const judged: PitchNote[] = [];
  for (const o of onsets) {
    if (!o.strong || !o.chord) continue;
    for (const n of o.notes) {
      if (n.hand === 'L') continue;
      const pc = n.pitch % 12;
      const degree = degreeOfPc(o.chord, pc);
      judged.push({ bar: o.bar, beat: o.beatInBar, pitch: n.pitch, pc, ok: degree !== null, near: degree === null && isNear(o.chord, pc), degree });
    }
  }
  const wrong = judged.filter((j) => !j.ok);
  const perBar: Record<number, boolean | null> = {};
  const missedBars: number[] = [];
  let landed = 0;
  for (let bar = 1; bar <= ref.loopBars; bar++) {
    const first = judged.filter((j) => j.bar === bar && j.beat === 0);
    if (!first.length) { perBar[bar] = null; missedBars.push(bar); continue; }
    const ok = first.some((j) => j.degree === 'third' || j.degree === 'seventh');
    perBar[bar] = ok;
    if (ok) landed++;
  }
  return {
    judged, wrong, nearMiss: wrong.filter((w) => w.near).length, missedBars,
    guide: { landed, bars: ref.loopBars, perBar },
    chordToneShare: judged.length ? judged.filter((j) => j.ok).length / judged.length : null,
  };
}
