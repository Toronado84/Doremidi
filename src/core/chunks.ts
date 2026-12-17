// Progression chunks: short pieces of harmony that recur across tunes. Each is
// written as degrees of the key, so it works in all twelve. This is the seed of
// the library (Stage 5 grows it to about 20). Tune titles are references only.
import type { Accidentals } from './notes.ts';
import { keyPc, symbolOf, type ChordSpec, type Key, type Quality } from './theory.ts';

/** [semitones above the tonic, quality, numeral] */
export type ChunkChord = [number, Quality, string];

export interface Chunk {
  id: string;
  name: string;
  /** Bars, each with one or two chords (two = two beats each). */
  bars: ChunkChord[][];
  minor: boolean;
  what: string;
  heardIn: string[];
}

export const CHUNKS: Chunk[] = [
  {
    id: 'maj-251', name: 'Major ii-V-I', minor: false,
    bars: [[[2, 'm7', 'ii–7']], [[7, '7', 'V7']], [[0, 'maj7', 'I∆7']], [[0, 'maj7', 'I∆7']]],
    what: 'The sentence of jazz harmony: tension (V) set up by ii, released to I.',
    heardIn: ['Tune Up', 'Satin Doll', 'Ladybird'],
  },
  {
    id: 'min-251', name: 'Minor ii-V-i', minor: true,
    bars: [[[2, 'm7b5', 'iiø7']], [[7, '7', 'V7']], [[0, 'm7', 'i–7']], [[0, 'm7', 'i–7']]],
    what: 'The same pull in minor: a half-diminished ii, a dominant V, home to a minor i.',
    heardIn: ['Autumn Leaves', 'Blue Bossa', 'Beautiful Love'],
  },
  {
    id: 'turnaround', name: 'Turnaround I-vi-ii-V', minor: false,
    bars: [[[0, 'maj7', 'I∆7'], [9, 'm7', 'vi–7']], [[2, 'm7', 'ii–7'], [7, '7', 'V7']]],
    what: 'Two bars that circle back to the top: the engine of rhythm changes.',
    heardIn: ['I Got Rhythm', 'Blue Moon', 'Heart and Soul'],
  },
  {
    id: 'iii-vi-ii-v', name: 'iii-VI-ii-V', minor: false,
    bars: [[[4, 'm7', 'iii–7'], [9, '7', 'VI7']], [[2, 'm7', 'ii–7'], [7, '7', 'V7']]],
    what: 'A turnaround that starts away from home and falls down the cycle of fifths.',
    heardIn: ['I Got Rhythm', 'Satin Doll', 'Have You Met Miss Jones'],
  },
  {
    id: 'backdoor', name: 'Backdoor ii-V', minor: false,
    bars: [[[5, 'm7', 'iv–7']], [[10, '7', '♭VII7']], [[0, 'maj7', 'I∆7']], [[0, 'maj7', 'I∆7']]],
    what: 'Home by the back door: ♭VII7 slides to I a whole step up.',
    heardIn: ['Lady Bird', 'There Will Never Be Another You', 'Misty'],
  },
  {
    id: 'tritone-251', name: 'Tritone-sub ii-V', minor: false,
    bars: [[[2, 'm7', 'ii–7']], [[1, '7', '♭II7']], [[0, 'maj7', 'I∆7']], [[0, 'maj7', 'I∆7']]],
    what: 'V7 swapped for the dominant a tritone away: the bass falls by half steps.',
    heardIn: ['Girl from Ipanema', 'Satin Doll', 'Take the A Train'],
  },
  {
    id: 'blues-9-12', name: 'Blues bars 9-12', minor: false,
    bars: [[[2, 'm7', 'ii–7']], [[7, '7', 'V7']], [[0, '7', 'I7'], [9, '7', 'VI7']], [[2, 'm7', 'ii–7'], [7, '7', 'V7']]],
    what: 'The end of a jazz blues: ii-V home, then a turnaround back to bar 1.',
    heardIn: ['Billie’s Bounce', 'Now’s the Time', 'Tenor Madness'],
  },
  {
    id: 'modal-vamp', name: 'Modal vamp (Dorian)', minor: true,
    bars: [[[0, 'm7', 'i–7']], [[0, 'm7', 'i–7']], [[0, 'm7', 'i–7']], [[0, 'm7', 'i–7']]],
    what: 'One chord for a long time: the colour comes from the line, not the changes.',
    heardIn: ['So What', 'Impressions', 'Maiden Voyage'],
  },
];

export const chunkById = (id: string) => CHUNKS.find((c) => c.id === id) ?? null;

/** The chunk's bars as chords in a key. */
export function realise(chunk: Chunk, key: Key): ChordSpec[][] {
  const t = keyPc(key);
  return chunk.bars.map((bar) => bar.map(([off, quality]) => ({ root: (t + off) % 12, quality })));
}

/** Chord for a bar and beat (1-4) of a looping chunk; bar 1 is the count-in. */
export function chordAtBeat(bars: ChordSpec[][], bar: number, beat: number): ChordSpec | null {
  if (bar < 2) return null;
  const b = bars[(bar - 2) % bars.length];
  return b.length === 1 || beat <= 2 ? b[0] : b[1];
}

export const chunkSymbols = (chunk: Chunk, key: Key, acc: Accidentals) =>
  realise(chunk, key).map((bar) => bar.map((c) => symbolOf(c, acc)).join(' '));
export const numerals = (chunk: Chunk) => chunk.bars.map((bar) => bar.map((c) => c[2]).join(' '));
