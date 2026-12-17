// ASCII chord symbols from Claude's blocks ("Cmaj7", "Bm7b5", "G7#11", "Dm9")
// → degrees and pitch classes, shown in jazz glyphs (C∆7, Bø7, G7♯11), and
// voiced by the app inside the chord band. A block never carries notes.
import { pcName, type Accidentals } from './notes.ts';

/** Degree names a lesson may ask for. */
export const ALLOWED_DEGREES = ['1', 'b3', '3', '5', 'b7', '7', '9', 'b9', '#9', '11', '#11', '13', 'b13'] as const;
export type AllowedDegree = (typeof ALLOWED_DEGREES)[number];

/** Semitones above the root for every degree name used here. */
export const SEMIS: Record<string, number> = {
  '1': 0, b9: 1, '9': 2, '#9': 3, b3: 3, '3': 4, '11': 5, '#11': 6, b5: 6, '5': 7, '#5': 8, b13: 8, '13': 9, bb7: 9, b7: 10, '7': 11,
};

export interface ParsedChord {
  root: number;
  bass: number | null;
  /** Degree names present in the chord, root first. */
  degrees: string[];
  ascii: string;
  /** Jazz spelling: C∆7, Bø7, G7♭9, E♭m9. */
  display: string;
  /** Display without the root, for superscript setting. */
  body: string;
}

const ROOT = /^([A-Ga-g])([b#♭♯]?)/;
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Base qualities, longest first so "m7b5" wins over "m7". [token, degrees, display] */
const BASES: [string, string[], string][] = [
  ['m7b5', ['1', 'b3', 'b5', 'b7'], 'ø7'], ['ø7', ['1', 'b3', 'b5', 'b7'], 'ø7'], ['ø', ['1', 'b3', 'b5', 'b7'], 'ø7'],
  ['m(maj7)', ['1', 'b3', '5', '7'], 'm∆7'], ['mMaj7', ['1', 'b3', '5', '7'], 'm∆7'], ['mmaj7', ['1', 'b3', '5', '7'], 'm∆7'], ['mM7', ['1', 'b3', '5', '7'], 'm∆7'],
  ['maj13', ['1', '3', '5', '7', '9', '13'], '∆13'], ['maj9', ['1', '3', '5', '7', '9'], '∆9'], ['maj7', ['1', '3', '5', '7'], '∆7'],
  ['M7', ['1', '3', '5', '7'], '∆7'], ['∆7', ['1', '3', '5', '7'], '∆7'], ['∆', ['1', '3', '5', '7'], '∆7'],
  ['maj', ['1', '3', '5'], ''],
  ['dim7', ['1', 'b3', 'b5', 'bb7'], '°7'], ['o7', ['1', 'b3', 'b5', 'bb7'], '°7'], ['dim', ['1', 'b3', 'b5'], '°'], ['o', ['1', 'b3', 'b5'], '°'],
  ['m13', ['1', 'b3', '5', 'b7', '9', '11', '13'], 'm13'], ['m11', ['1', 'b3', '5', 'b7', '9', '11'], 'm11'], ['m9', ['1', 'b3', '5', 'b7', '9'], 'm9'],
  ['m7', ['1', 'b3', '5', 'b7'], 'm7'], ['m69', ['1', 'b3', '5', '13', '9'], 'm6/9'], ['m6', ['1', 'b3', '5', '13'], 'm6'], ['m', ['1', 'b3', '5'], 'm'],
  ['13sus4', ['1', '11', '5', 'b7', '9', '13'], '13sus'], ['9sus4', ['1', '11', '5', 'b7', '9'], '9sus'], ['7sus4', ['1', '11', '5', 'b7'], '7sus'],
  ['7sus', ['1', '11', '5', 'b7'], '7sus'], ['sus4', ['1', '11', '5'], 'sus'], ['sus', ['1', '11', '5'], 'sus'],
  ['aug7', ['1', '3', '#5', 'b7'], '+7'], ['+7', ['1', '3', '#5', 'b7'], '+7'], ['aug', ['1', '3', '#5'], '+'], ['+', ['1', '3', '#5'], '+'],
  ['7alt', ['1', '3', 'b7', 'b9', '#9', '#11', 'b13'], '7alt'], ['alt', ['1', '3', 'b7', 'b9', '#9', '#11', 'b13'], '7alt'],
  ['13', ['1', '3', '5', 'b7', '9', '13'], '13'], ['9', ['1', '3', '5', 'b7', '9'], '9'], ['7', ['1', '3', '5', 'b7'], '7'],
  ['69', ['1', '3', '5', '13', '9'], '6/9'], ['6', ['1', '3', '5', '13'], '6'], ['', ['1', '3', '5'], ''],
];

const ALTS: [string, string, string | null][] = [
  // [token, degree added, degree it replaces]
  ['b9', 'b9', '9'], ['#9', '#9', null], ['#11', '#11', '11'], ['b13', 'b13', '13'], ['b5', 'b5', '5'], ['#5', '#5', '5'], ['add9', '9', null], ['add11', '11', null], ['add13', '13', null],
];

const glyphs = (s: string) => s.replace(/b(?=\d)/g, '♭').replace(/#/g, '♯');

function parseRoot(s: string): { pc: number; len: number } | null {
  const m = s.match(ROOT);
  if (!m) return null;
  let pc = LETTER[m[1].toUpperCase()];
  if (m[2] === 'b' || m[2] === '♭') pc = (pc + 11) % 12;
  if (m[2] === '#' || m[2] === '♯') pc = (pc + 1) % 12;
  return { pc, len: m[0].length };
}

/** Parse an ASCII chord symbol. Returns null when it does not parse. */
export function parseSymbol(sym: string, acc: Accidentals = 'flat'): ParsedChord | null {
  const s = sym.trim();
  if (!s || s.length > 16) return null;
  const [main, bassPart, extra] = s.split('/');
  if (extra !== undefined) return null;
  const r = parseRoot(main);
  if (!r) return null;
  let rest = main.slice(r.len);
  const base = BASES.find(([tok]) => rest.startsWith(tok));
  if (!base) return null;
  rest = rest.slice(base[0].length);
  const degrees = [...base[1]];
  let disp = base[2];
  // Alterations, optionally in parentheses or separated by commas.
  rest = rest.replace(/[(),\s]/g, '');
  while (rest) {
    const alt = ALTS.find(([tok]) => rest.startsWith(tok));
    if (!alt) return null;
    const [tok, add, replaces] = alt;
    if (replaces) { const i = degrees.indexOf(replaces); if (i >= 0) degrees.splice(i, 1); }
    if (!degrees.includes(add)) degrees.push(add);
    disp += glyphs(tok);
    rest = rest.slice(tok.length);
  }
  let bass: number | null = null;
  if (bassPart !== undefined) {
    const b = parseRoot(bassPart);
    if (!b || b.len !== bassPart.length) return null;
    bass = b.pc;
  }
  const root = pcName(r.pc, acc);
  const body = disp + (bass !== null && bass !== r.pc ? `/${pcName(bass, acc)}` : '');
  return { root: r.pc, bass, degrees, ascii: s, display: root + body, body };
}

export const hasDegree = (c: ParsedChord, d: string) => c.degrees.includes(d);
export const pcOfDegree = (c: ParsedChord, d: string) => (c.root + SEMIS[d]) % 12;
export const chordPcs = (c: ParsedChord) => c.degrees.map((d) => pcOfDegree(c, d));
export const isAllowedDegree = (d: unknown): d is AllowedDegree => typeof d === 'string' && (ALLOWED_DEGREES as readonly string[]).includes(d);

/** The degree name a pitch class plays in the chord, or null. */
export function degreeOf(c: ParsedChord, pc: number): string | null {
  return c.degrees.find((d) => pcOfDegree(c, d) === pc) ?? null;
}

export interface Voiced { notes: number[]; outOfBand: boolean }

/**
 * Voice the given degrees inside the chord band (MIDI 52-72 by default),
 * as close as possible to the previous voicing. Tries every inversion.
 */
export function voiceDegrees(c: ParsedChord, degrees: string[], prev: number[] | null, band: [number, number] = [52, 72]): Voiced {
  const pcs = degrees.map((d) => pcOfDegree(c, d));
  if (!pcs.length) return { notes: [], outOfBand: false };
  const candidates: number[][] = [];
  for (let rot = 0; rot < pcs.length; rot++) {
    const order = [...pcs.slice(rot), ...pcs.slice(0, rot)];
    for (let start = band[0] - 12; start <= band[1]; start++) {
      if (((start % 12) + 12) % 12 !== order[0]) continue;
      const v: number[] = [start];
      for (const pc of order.slice(1)) {
        const last = v[v.length - 1];
        v.push(last + 1 + ((pc - (last + 1)) % 12 + 12) % 12);
      }
      candidates.push(v);
    }
  }
  const inBand = candidates.filter((v) => v[0] >= band[0] && v[v.length - 1] <= band[1]);
  const pool = inBand.length ? inBand : candidates;
  const centre = (band[0] + band[1]) / 2;
  const cost = (v: number[]) => {
    if (prev && prev.length) {
      const p = [...prev].sort((a, b) => a - b);
      return v.reduce((s, n, i) => s + Math.abs(n - (p[Math.min(i, p.length - 1)])), 0);
    }
    return Math.abs((v[0] + v[v.length - 1]) / 2 - centre) + (v[v.length - 1] - v[0]) * 0.2;
  };
  const best = [...pool].sort((a, b) => cost(a) - cost(b))[0];
  return { notes: best, outOfBand: !inBand.length };
}

/** A sensible default voicing for the band: 3-5-7-9 style, or the triad. */
export function defaultDegrees(c: ParsedChord): string[] {
  const pick = c.degrees.filter((d) => d !== '1' && d !== '5' && d !== 'b5' && d !== '#5');
  const keepFifth = c.degrees.filter((d) => ['b5', '#5'].includes(d));
  const out = [...pick, ...keepFifth].slice(0, 4);
  return out.length >= 2 ? out : c.degrees.slice(0, 4);
}

/**
 * A voicing degree read against one chord of a progression: "3" means the
 * chord's own third (♭3 on a minor chord), "7" its seventh, and so on.
 * Null when the chord has nothing in that slot.
 */
const SLOTS: Record<string, string[]> = {
  '1': ['1'], '3': ['3', 'b3'], 'b3': ['b3', '3'], '5': ['5', 'b5', '#5'], '7': ['7', 'b7'], 'b7': ['b7', '7'],
  '9': ['9', 'b9', '#9'], 'b9': ['b9'], '#9': ['#9'], '11': ['11', '#11'], '#11': ['#11'], '13': ['13', 'b13'], 'b13': ['b13'],
};
export function fitDegree(c: ParsedChord, d: string): string | null {
  return (SLOTS[d] ?? [d]).find((x) => c.degrees.includes(x)) ?? null;
}
/** The voicing fitted to a chord, or null if any slot is missing. */
export function fitVoicing(c: ParsedChord, voicing: string[]): string[] | null {
  const out = voicing.map((d) => fitDegree(c, d));
  return out.every(Boolean) ? (out as string[]) : null;
}
