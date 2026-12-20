// What a take is compared against (spec A4.1). Stage 5 knows one reference: a chord grid, from a
// loop over a chunk. Free play has none, and the engine then reports patterns only.
import { chunkById, realise } from '../chunks.ts';
import type { ChordSpec, Key } from '../theory.ts';
import { isKey } from '../theory.ts';
import type { Take } from '../capture/recorder.ts';

export interface GridRef {
  kind: 'grid';
  /** Milliseconds per beat. */
  beatMs: number;
  /** ms from take start to the first beat of the count-in bar. */
  startMs: number;
  countInBars: number;
  /** Bars played after the count-in. */
  loopBars: number;
  chunkId: string;
  key: Key;
  /** The chunk's bars; the loop repeats them. Each bar holds one chord, or two of two beats each. */
  bars: ChordSpec[][];
}

export const bpmOf = (r: GridRef) => 60000 / r.beatMs;

/** `refId` is `chunk:<id>`; the key is `take.key`; the grid comes from `take.grid`. Null for free play. */
/** A take stopped early only answers for the bars that were really played. */
const playedBars = (take: { grid?: Take['grid']; durationMs?: number }): number => {
  const g = take.grid!;
  if (!take.durationMs) return g.loopBars;
  const bars = Math.floor((take.durationMs - g.startMs) / g.beatMs / 4) - g.countInBars;
  return Math.max(1, Math.min(g.loopBars, bars));
};

export function gridRefFor(take: Pick<Take, 'refId' | 'key' | 'grid' | 'tempo'> & { gridChords?: Take['gridChords']; durationMs?: number }): GridRef | null {
  if (take.refId?.startsWith('piece:') && take.grid && take.gridChords?.length) {
    return { kind: 'grid', beatMs: take.grid.beatMs, startMs: take.grid.startMs, countInBars: take.grid.countInBars, loopBars: playedBars(take), chunkId: 'piece', key: isKey(take.key) ? take.key : 'C', bars: take.gridChords };
  }
  if (!take.grid || !take.refId?.startsWith('chunk:') || !take.key || !isKey(take.key)) return null;
  const chunk = chunkById(take.refId.slice(6));
  if (!chunk) return null;
  return {
    kind: 'grid', beatMs: take.grid.beatMs, startMs: take.grid.startMs, countInBars: take.grid.countInBars, loopBars: playedBars(take),
    chunkId: chunk.id, key: take.key, bars: realise(chunk, take.key),
  };
}

/** Chord at a bar (1-based after the count-in) and beat (0 to 3). */
export function chordAt(ref: GridRef, bar: number, beat: number): ChordSpec | null {
  if (bar < 1 || bar > ref.loopBars) return null;
  const b = ref.bars[(bar - 1) % ref.bars.length];
  return b.length === 1 || beat < 2 ? b[0] : b[1];
}

export const sameChord = (a: ChordSpec | null, b: ChordSpec | null) => !!a && !!b && a.root === b.root && a.quality === b.quality;

/** Every chord change in the loop: when (ms from take start), the bar and beat, and the chords either side. */
export function changesOf(ref: GridRef): { t: number; bar: number; beat: number; from: ChordSpec; to: ChordSpec }[] {
  const out: { t: number; bar: number; beat: number; from: ChordSpec; to: ChordSpec }[] = [];
  let prev: ChordSpec | null = null;
  for (let bar = 1; bar <= ref.loopBars; bar++) {
    for (const beat of [0, 2]) {
      const c = chordAt(ref, bar, beat)!;
      if (prev && !sameChord(prev, c)) out.push({ t: ref.startMs + ((ref.countInBars + bar - 1) * 4 + beat) * ref.beatMs, bar, beat, from: prev, to: c });
      prev = c;
    }
  }
  return out;
}
