// Seventh chords, keys and voicings for the Woodshed. Pure and tested.
// Everything here is general jazz theory, written for this app.
import { pcName, pitchClass, type Accidentals } from './notes.ts';

export type Quality = 'maj7' | 'm7' | '7' | 'm7b5';
export const QUALITIES: Quality[] = ['maj7', 'm7', '7', 'm7b5'];

/** Keys exactly as the coach contract spells them. */
export const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export type Key = (typeof KEYS)[number];
/** Practice order: round the cycle of fourths, the way tunes move. */
export const KEY_ORDER: Key[] = ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'B', 'E', 'A', 'D', 'G'];
export const keyPc = (k: Key): number => KEYS.indexOf(k);
/** Flats for flat keys and C/F; sharps read badly in these exercises, so Gb not F#. */
export const keyAcc = (k: Key): Accidentals => (['D', 'E', 'A', 'B', 'G'].includes(k) ? 'sharp' : 'flat');

const SHAPE: Record<Quality, { iv: [number, number, number, number]; names: [string, string, string, string]; sym: string; word: string }> = {
  maj7: { iv: [0, 4, 7, 11], names: ['1', '3', '5', '7'], sym: '∆7', word: 'major 7' },
  m7: { iv: [0, 3, 7, 10], names: ['1', '♭3', '5', '♭7'], sym: 'm7', word: 'minor 7' },
  '7': { iv: [0, 4, 7, 10], names: ['1', '3', '5', '♭7'], sym: '7', word: 'dominant 7' },
  m7b5: { iv: [0, 3, 6, 10], names: ['1', '♭3', '♭5', '♭7'], sym: 'ø7', word: 'half-diminished' },
};

/** `bass` is the pitch class after a slash (Dm/C has bass 0). Absent when there is no slash, or it is the root. */
export interface ChordSpec { root: number; quality: Quality; bass?: number }

/**
 * The bass notes the band plays under a chord on beats 1 and 3 (pitch classes). With a slash bass
 * both are that note; without one it is the root, then the fifth (or the root again in a half bar).
 */
export function bassPcs(c: ChordSpec, half = false): { beat1: number; beat3: number } {
  const beat1 = c.bass ?? c.root;
  return { beat1, beat3: half || c.bass !== undefined ? beat1 : (c.root + 7) % 12 };
}
export type Degree = 'root' | 'third' | 'fifth' | 'seventh';
const DEG_INDEX: Record<Degree, number> = { root: 0, third: 1, fifth: 2, seventh: 3 };

export const symbolOf = (c: ChordSpec, acc: Accidentals): string => `${pcName(c.root, acc)}${SHAPE[c.quality].sym}`;
export const qualityWord = (q: Quality): string => SHAPE[q].word;
export const pcOf = (c: ChordSpec, d: Degree): number => (c.root + SHAPE[c.quality].iv[DEG_INDEX[d]]) % 12;
export const degreeName = (c: ChordSpec, d: Degree): string => SHAPE[c.quality].names[DEG_INDEX[d]];
export const tones = (c: ChordSpec): number[] => SHAPE[c.quality].iv.map((i) => (c.root + i) % 12);
/** Which degree a pitch class is in the chord, or null. */
export function degreeOfPc(c: ChordSpec, pc: number): Degree | null {
  const i = SHAPE[c.quality].iv.findIndex((iv) => (c.root + iv) % 12 === pc);
  return i < 0 ? null : (['root', 'third', 'fifth', 'seventh'] as Degree[])[i];
}
export function degreeLabel(c: ChordSpec, pc: number): string | null {
  const d = degreeOfPc(c, pc);
  return d ? degreeName(c, d) : null;
}

/** The major ii-V-I in a key. */
export function iiVI(k: Key): ChordSpec[] {
  const t = keyPc(k);
  return [
    { root: (t + 2) % 12, quality: 'm7' },
    { root: (t + 7) % 12, quality: '7' },
    { root: t, quality: 'maj7' },
  ];
}

/** Lowest MIDI note >= lo with this pitch class. */
export const atOrAbove = (pc: number, lo: number): number => lo + ((pc - pitchClass(lo) + 12) % 12);

/** Root-position seventh chord, root between C3 and B3. */
export function rootPosition(c: ChordSpec): number[] {
  const r = atOrAbove(c.root, 48);
  return SHAPE[c.quality].iv.map((i) => r + i);
}

export type ShellShape = '137' | '173';
/** A left-hand shell: root between E2 and D#3, then 3-7 or 7-3 above it. */
export function shell(c: ChordSpec, shape: ShellShape): number[] {
  const r = atOrAbove(c.root, 40);
  const third = atOrAbove(pcOf(c, 'third'), r + 1);
  const seventh = atOrAbove(pcOf(c, 'seventh'), r + 1);
  if (shape === '137') return [r, third, third < seventh ? seventh : seventh + 12];
  return [r, seventh, seventh < third ? third : third + 12];
}

/** 3rd and 7th, placed near middle C (E3 to E4). */
export function guidePair(c: ChordSpec, seventhOnTop: boolean): number[] {
  const low = atOrAbove(pcOf(c, seventhOnTop ? 'third' : 'seventh'), 52);
  const high = atOrAbove(pcOf(c, seventhOnTop ? 'seventh' : 'third'), low + 1);
  return [low, high];
}

/** A soft four-note comping voicing for the band, inside the chord band (52-72). */
export function bandVoicing(c: ChordSpec, prev: number[] | null): number[] {
  // 3-5-7-9 or 7-9-3-5 ("A" and "B" forms), whichever sits closer to the last one.
  const nine = (c.root + (c.quality === 'm7b5' ? 1 : 2)) % 12;
  const forms = [
    [pcOf(c, 'third'), pcOf(c, 'fifth'), pcOf(c, 'seventh'), nine],
    [pcOf(c, 'seventh'), nine, pcOf(c, 'third'), pcOf(c, 'fifth')],
  ].map((pcs) => {
    const out: number[] = [];
    let lo = 52;
    for (const pc of pcs) { const n = atOrAbove(pc, lo); out.push(n); lo = n + 1; }
    return out;
  }).filter((v) => v[3] <= 74);
  if (!forms.length) return rootPosition(c);
  if (!prev) return forms[0];
  const dist = (v: number[]) => v.reduce((s, n, i) => s + Math.abs(n - (prev[i] ?? n)), 0);
  return forms.sort((a, b) => dist(a) - dist(b))[0];
}

export const isKey = (s: unknown): s is Key => typeof s === 'string' && (KEYS as readonly string[]).includes(s);
