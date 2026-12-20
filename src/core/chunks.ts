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
  {
    id: 'blues-1-4', name: 'Blues bars 1-4', minor: false,
    bars: [[[0, '7', 'I7']], [[5, '7', 'IV7']], [[0, '7', 'I7']], [[0, '7', 'I7']]],
    what: 'The start of the blues: home, the step up to IV, and back.',
    heardIn: ['Billie’s Bounce', 'Now’s the Time', 'Straight, No Chaser'],
  },
  {
    id: 'blues-5-8', name: 'Blues bars 5-8', minor: false,
    bars: [[[5, '7', 'IV7']], [[5, '7', 'IV7']], [[0, '7', 'I7']], [[9, '7', 'VI7']]],
    what: 'The middle of the blues: two bars on IV, home, then VI7 pulling toward ii.',
    heardIn: ['Billie’s Bounce', 'Tenor Madness', 'Blue Monk'],
  },
  {
    id: 'rhythm-bridge', name: 'Dominant chain (rhythm bridge)', minor: false,
    bars: [[[4, '7', 'III7']], [[9, '7', 'VI7']], [[2, '7', 'II7']], [[7, '7', 'V7']]],
    what: 'Four dominants in a row, each a fifth below the last. Hear the pull, not the names.',
    heardIn: ['I Got Rhythm', 'Oleo', 'Anthropology'],
  },
  {
    id: 'minor-bvi', name: 'Minor with ♭VI', minor: true,
    bars: [[[0, 'm7', 'i–7']], [[8, 'maj7', '♭VI∆7']], [[2, 'm7b5', 'iiø7'], [7, '7', 'V7']], [[0, 'm7', 'i–7']]],
    what: 'A minor home that drops to ♭VI, then the ii-V back: the darker cadence.',
    heardIn: ['Beautiful Love', 'Black Orpheus', 'Alone Together'],
  },
  {
    id: 'falling-fifths', name: 'Falling fifths (8 bars)', minor: false,
    bars: [[[2, 'm7', 'ii–7']], [[7, '7', 'V7']], [[0, 'maj7', 'I∆7']], [[5, 'maj7', 'IV∆7']], [[11, 'm7b5', 'viiø7']], [[4, '7', 'III7']], [[9, 'm7', 'vi–7']], [[9, 'm7', 'vi–7']]],
    what: 'The chords fall by fifths all the way round, major then relative minor.',
    heardIn: ['Autumn Leaves', 'Fly Me to the Moon', 'All the Things You Are'],
  },
  {
    id: 'major-thirds', name: 'Major-thirds cycle', minor: false,
    bars: [[[0, 'maj7', 'I∆7'], [3, '7', '♭III7']], [[8, 'maj7', '♭VI∆7'], [11, '7', '♭II7']], [[4, 'maj7', 'III∆7']], [[10, 'm7', 'vii–7'], [3, '7', '♭III7']]],
    what: 'Three keys a major third apart, each reached by its own V7. Slow it right down.',
    heardIn: ['Giant Steps', 'Countdown'],
  },
  {
    id: 'ii-v-to-vi', name: 'ii-V to the relative minor', minor: false,
    bars: [[[11, 'm7b5', 'viiø7']], [[4, '7', 'III7']], [[9, 'm7', 'vi–7']], [[9, 'm7', 'vi–7']]],
    what: 'A minor ii-V that lands on vi: home for a moment, in another key.',
    heardIn: ['Autumn Leaves', 'On Green Dolphin Street', 'There Will Never Be Another You'],
  },
  {
    id: 'stepping-down', name: 'I-iii-vi-ii-V', minor: false,
    bars: [[[0, 'maj7', 'I∆7']], [[4, 'm7', 'iii–7']], [[9, 'm7', 'vi–7']], [[2, 'm7', 'ii–7'], [7, '7', 'V7']]],
    what: 'A ballad shape: step down through the diatonic chords, then the ii-V home.',
    heardIn: ['Misty', 'The Way You Look Tonight', 'Moon River'],
  },
  {
    id: 'minor-i-iv', name: 'Minor i-iv vamp', minor: true,
    bars: [[[0, 'm7', 'i–7']], [[5, 'm7', 'iv–7']], [[0, 'm7', 'i–7']], [[5, 'm7', 'iv–7']]],
    what: 'Two minor chords a fourth apart: the colour of a slow groove.',
    heardIn: ['Footprints', 'Impressions', 'Cantaloupe Island'],
  },
  {
    id: 'lydian-lift', name: 'Lydian lift I∆7-II7', minor: false,
    bars: [[[0, 'maj7', 'I∆7']], [[2, '7', 'II7']], [[0, 'maj7', 'I∆7']], [[2, '7', 'II7']]],
    what: 'Home, then II7 on top: the raised fourth (♯11) is the sound of this lift.',
    heardIn: ['The Girl from Ipanema', 'Lazy Bird', 'Isn’t She Lovely'],
  },
  {
    id: 'min-tritone', name: 'Minor ii-♭II7-i', minor: true,
    bars: [[[2, 'm7b5', 'iiø7']], [[1, '7', '♭II7']], [[0, 'm7', 'i–7']], [[0, 'm7', 'i–7']]],
    what: 'The minor cadence with the dominant swapped for ♭II7: the bass slides down by half steps.',
    heardIn: ['Blue Bossa', 'Besame Mucho', 'Wave'],
  },
  {
    id: 'dom-vamp', name: 'Dominant vamp', minor: false,
    bars: [[[0, '7', 'I7']], [[0, '7', 'I7']], [[0, '7', 'I7']], [[0, '7', 'I7']]],
    what: 'One dominant chord and a groove. The 3rd and ♭7 do all the work; the rest is colour.',
    heardIn: ['Watermelon Man', 'Chameleon', 'Sidewinder'],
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
