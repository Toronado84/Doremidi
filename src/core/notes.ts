// Note naming. Pure, no DOM.
// Scientific pitch: MIDI 60 = C4. Elektron naming: MIDI 60 = C5.

export type Naming = 'scientific' | 'elektron';
export type Accidentals = 'flat' | 'sharp';

const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Major keys (tonic pitch class) whose signature uses flats. F, B♭, E♭, A♭, D♭, G♭. */
const FLAT_MAJOR_TONICS = new Set([5, 10, 3, 8, 1, 6]);

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function octaveOf(midi: number, naming: Naming = 'scientific'): number {
  return Math.floor(midi / 12) - (naming === 'scientific' ? 1 : 0);
}

export function pcName(pc: number, accidentals: Accidentals = 'flat'): string {
  return (accidentals === 'flat' ? FLAT_NAMES : SHARP_NAMES)[pitchClass(pc)];
}

export interface NoteNameOptions {
  naming?: Naming;
  accidentals?: Accidentals;
}

/** "E♭3" for 51 with defaults. */
export function noteName(midi: number, opts: NoteNameOptions = {}): string {
  const naming = opts.naming ?? 'scientific';
  const acc = opts.accidentals ?? 'flat';
  return `${pcName(midi, acc)}${octaveOf(midi, naming)}`;
}

/** "E♭3 · 51": the machine-voice label used across the UI. */
export function noteLabel(midi: number, opts: NoteNameOptions = {}): string {
  return `${noteName(midi, opts)} · ${midi}`;
}

/** "E♭3 (51)": the plain-text form used in packets and Chord Cards. */
export function noteText(midi: number, opts: NoteNameOptions = {}): string {
  return `${noteName(midi, opts)}(${midi})`;
}

/**
 * Which accidentals a key wants. `tonicPc` is the tonic pitch class, `minor`
 * picks the relative major's signature. C major / A minor default to flats,
 * which reads better for jazz harmony (B♭7 rather than A♯7).
 */
export function accidentalsForKey(tonicPc: number, minor = false): Accidentals {
  const majorPc = pitchClass(minor ? tonicPc + 3 : tonicPc);
  if (majorPc === 0) return 'flat';
  if (FLAT_MAJOR_TONICS.has(majorPc)) return 'flat';
  // F♯ major (6 sharps) is spelled with sharps; G♭ (pc 6) is in the flat set and
  // wins, because Levine-style jazz texts favour G♭ over F♯.
  return 'sharp';
}

const NAME_TO_PC: Record<string, number> = {
  C: 0, 'C#': 1, 'C♯': 1, Db: 1, 'D♭': 1, D: 2, 'D#': 3, 'D♯': 3, Eb: 3, 'E♭': 3,
  E: 4, F: 5, 'F#': 6, 'F♯': 6, Gb: 6, 'G♭': 6, G: 7, 'G#': 8, 'G♯': 8, Ab: 8, 'A♭': 8,
  A: 9, 'A#': 10, 'A♯': 10, Bb: 10, 'B♭': 10, B: 11,
};

/** Parse a key name like "Db", "F#", "B♭" to a pitch class, or null. */
export function keyToPc(name: string): number | null {
  const v = NAME_TO_PC[name.trim()];
  return v === undefined ? null : v;
}
