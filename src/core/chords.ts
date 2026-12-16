// Chord detection and jazz chord symbols. Pure, no DOM.
//
// Every candidate root is scored on what makes a jazz chord read as itself:
// a 3rd, a 7th, the root in the bass. When the backing bass (ch 12) is sounding
// its pitch class becomes a strong root candidate even if Alex does not play it,
// so a rootless F-A-C-E over a D bass reads Dm9, not F∆7.
import { pcName, pitchClass, type Accidentals } from './notes.ts';

export type Third = 'M' | 'm' | null;
export type Seventh = 'M' | 'm' | 'd' | null;
export type Family = 'maj' | 'dom' | 'min' | 'half-dim' | 'dim' | 'aug' | 'sus' | 'power';

export interface Chord {
  root: number;             // pitch class
  symbol: string;           // "Dm9", "C∆7/E"
  body: string;             // symbol without root or slash: "m9"
  family: Family;
  third: Third;
  seventh: Seventh;
  /** Degree label of every pitch class present, e.g. {5: '♭3', 9: '5'}. */
  degrees: Map<number, string>;
  tensions: string[];       // '9', '♭9', '♯11', ...
  avoid: number[];          // pitch classes that clash with the chord (e.g. 11 over a major 3rd)
  rootPlayed: boolean;      // did the player sound the root?
  rootFromBass: boolean;    // root supplied by the backing bass
  bassPc: number;           // lowest sounding pitch class (backing bass if present)
  slash: number | null;     // bass pitch class when it is not the root
  inversion: 0 | 1 | 2 | 3 | null; // of the player's lowest note: 0 root, 1 third, 2 fifth, 3 seventh
  alt?: string;             // another honest name for the same notes
  score: number;
}

export interface DetectInput {
  /** MIDI notes the player is sounding. */
  notes: number[];
  /** Lowest backing-bass note sounding (ch 12), if any. */
  bassNote?: number | null;
  accidentals?: Accidentals;
}

/** Degree label for an interval above the root, given what else is in the chord. */
function degreeLabel(i: number, has: (n: number) => boolean, third: Third, sus: boolean): string {
  switch (i) {
    case 0: return '1';
    case 1: return '♭9';
    case 2: return '9';
    case 3: return third === 'M' ? '♯9' : '♭3';
    case 4: return '3';
    case 5: return sus ? '4' : '11';
    case 6: return has(7) ? '♯11' : '♭5';
    case 7: return '5';
    case 8: return has(7) || third !== 'M' ? '♭13' : '♯5';
    case 9: return third === 'm' && has(6) && !has(7) && !has(10) && !has(11) ? '°7' : has(10) || has(11) ? '13' : '6';
    case 10: return '♭7';
    default: return '7';
  }
}

const CHORD_TONES = new Set(['1', '3', '♭3', '4', '5', '♭5', '♯5', '6', '°7', '♭7', '7']);
const ALTER_ORDER = ['♭5', '♯5', '♭9', '♯9', '♯11', '♭13'];

interface Parsed {
  third: Third;
  seventh: Seventh;
  sus: boolean;
  family: Family;
  degrees: Map<number, string>;
}

function parse(root: number, pcs: Set<number>): Parsed {
  const has = (i: number) => pcs.has((root + i) % 12);
  const third: Third = has(4) ? 'M' : has(3) ? 'm' : null;
  const sus = third === null && (has(5) || has(2));
  let seventh: Seventh = has(11) ? 'M' : has(10) ? 'm' : null;
  if (!seventh && third === 'm' && has(6) && !has(7) && has(9)) seventh = 'd';
  let family: Family;
  if (third === 'M') family = seventh === 'm' ? 'dom' : !has(7) && has(8) ? 'aug' : 'maj';
  else if (third === 'm') family = has(6) && !has(7) ? (seventh === 'm' ? 'half-dim' : 'dim') : 'min';
  else family = sus ? 'sus' : 'power';
  const degrees = new Map<number, string>();
  for (const pc of pcs) degrees.set(pc, degreeLabel((pc - root + 12) % 12, has, third, sus));
  return { third, seventh, sus, family, degrees };
}

function score(root: number, pcs: Set<number>, p: Parsed, rootPlayed: boolean, extBass: number | null, lowest: number): number {
  const has = (i: number) => pcs.has((root + i) % 12);
  let s = 0;
  if (p.third) s += 4;
  else if (p.sus) s += 1.5;
  if (p.seventh === 'M' || p.seventh === 'm') s += 3;
  else if (p.seventh === 'd') s += 2.5;
  if (has(7)) s += 1;
  if (rootPlayed) s += 2;
  else if (root !== extBass) s -= 5;
  if (root === extBass) s += 8;
  if (root === lowest) s += 3;
  for (const label of p.degrees.values()) {
    if (label === '9' || label === '13' || label === '6') s += 0.3;
    else if (label === '11') s += p.third === 'M' ? -1.5 : 0.3;
    else if (label === '♭9' || label === '♯9' || label === '♯11' || label === '♭13') s -= 0.6;
  }
  if (!p.third && !p.seventh) s -= 2;
  return s;
}

function bodyFor(p: Parsed, has: (i: number) => boolean): string {
  const labels = new Set(p.degrees.values());
  const alters = ALTER_ORDER.filter((a) => labels.has(a) && !(a === '♭5' && p.family === 'half-dim') && !(a === '♭5' && p.family === 'dim'));
  const nat9 = labels.has('9');
  const nat11 = labels.has('11');
  const nat13 = labels.has('13');
  const six = labels.has('6');
  switch (p.family) {
    case 'maj': {
      if (p.seventh === 'M') {
        const n = nat13 ? '13' : nat9 ? '9' : '7';
        return `∆${n}${alters.join('')}${nat11 ? '(11)' : ''}`;
      }
      if (six) return `${nat9 ? '6/9' : '6'}${alters.join('')}`;
      return `${nat9 ? 'add9' : ''}${alters.length ? `(${alters.join('')})` : ''}${nat11 ? '(add11)' : ''}`;
    }
    case 'dom': {
      const n = nat13 ? '13' : nat9 ? '9' : '7';
      return `${n}${alters.join('')}${nat11 ? '(11)' : ''}`;
    }
    case 'aug': return p.seventh === 'M' ? '∆7♯5' : '+';
    case 'min': {
      if (p.seventh === 'M') return `m∆${nat9 ? '9' : '7'}${alters.join('')}`;
      if (p.seventh === 'm') {
        const n = nat13 ? '13' : nat11 ? '11' : nat9 ? '9' : '7';
        return `m${n}${alters.join('')}`;
      }
      if (six) return `m${nat9 ? '6/9' : '6'}${alters.join('')}`;
      return `m${nat9 ? '(add9)' : ''}${alters.length ? `(${alters.join('')})` : ''}${nat11 ? '(add11)' : ''}`;
    }
    case 'half-dim': return `ø${nat11 ? '11' : nat9 ? '9' : '7'}`;
    case 'dim': return p.seventh === 'd' ? '°7' : '°';
    case 'sus': {
      if (!has(5)) return p.seventh === 'm' ? '7sus2' : 'sus2';
      if (p.seventh === 'm') return `${nat13 ? '13' : nat9 ? '9' : '7'}sus4${alters.join('')}`;
      if (p.seventh === 'M') return `∆7sus4${alters.join('')}`;
      return `sus4${nat9 ? '(add9)' : ''}${alters.length ? `(${alters.join('')})` : ''}`;
    }
    case 'power': return '5';
  }
}

/**
 * Name the chord, or null when there are fewer than three pitch classes
 * (counting the backing bass). Use `describeDyad` for those.
 */
export function detectChord(input: DetectInput): Chord | null {
  const notes = [...input.notes].sort((a, b) => a - b);
  const acc = input.accidentals ?? 'flat';
  const extBass = input.bassNote ?? null;
  const extBassPc = extBass === null ? null : pitchClass(extBass);
  const playerPcs = new Set(notes.map(pitchClass));
  const pcs = new Set(playerPcs);
  if (extBassPc !== null) pcs.add(extBassPc);
  if (pcs.size < 3) return null;

  const lowestNote = extBass !== null && (!notes.length || extBass <= notes[0]) ? extBass : notes[0];
  const lowest = pitchClass(lowestNote);
  let best: Chord | null = null;
  let second: Chord | null = null;
  for (const root of pcs) {
    const p = parse(root, pcs);
    const rootPlayed = playerPcs.has(root);
    const s = score(root, pcs, p, rootPlayed, extBassPc, lowest);
    const has = (i: number) => pcs.has((root + i) % 12);
    const body = bodyFor(p, has);
    const slash = lowest !== root ? lowest : null;
    const playerLowestDeg = notes.length ? p.degrees.get(pitchClass(notes[0])) : undefined;
    const inversion: Chord['inversion'] = !rootPlayed && extBassPc === root ? null
      : playerLowestDeg === '1' ? 0
      : playerLowestDeg === '3' || playerLowestDeg === '♭3' ? 1
      : playerLowestDeg === '5' || playerLowestDeg === '♭5' || playerLowestDeg === '♯5' ? 2
      : playerLowestDeg === '7' || playerLowestDeg === '♭7' || playerLowestDeg === '°7' ? 3
      : null;
    const tensions = [...p.degrees.values()].filter((d) => !CHORD_TONES.has(d) || (d === '6' && p.seventh !== null));
    const avoid = [...p.degrees.entries()]
      .filter(([, d]) => (d === '11' && p.third === 'M') || (d === '♭9' && p.family !== 'dom' && p.family !== 'sus') || (d === '♭13' && p.seventh === 'M'))
      .map(([pc]) => pc);
    const c: Chord = {
      root,
      body,
      symbol: `${pcName(root, acc)}${body}${slash !== null ? `/${pcName(slash, acc)}` : ''}`,
      family: p.family,
      third: p.third,
      seventh: p.seventh,
      degrees: p.degrees,
      tensions,
      avoid,
      rootPlayed,
      rootFromBass: !rootPlayed && root === extBassPc,
      bassPc: lowest,
      slash,
      inversion,
      score: s,
    };
    if (!best || s > best.score) { second = best; best = c; }
    else if (!second || s > second.score) second = c;
  }
  if (best) {
    // A 9sus4 is also heard as an m11 with no 3rd; give the second name.
    if (best.body === '9sus4' || best.body === '13sus4') best.alt = `${pcName(best.root, acc)}m11 (no 3rd)`;
    else if (second && best.score - second.score < 0.8) best.alt = second.symbol;
  }
  return best;
}

const INTERVAL_NAMES = ['unison', 'm2', 'M2', 'm3', 'M3', 'P4', 'tritone', 'P5', 'm6', 'M6', 'm7', 'M7'];

/** "C + E · M3" for two pitch classes, or the single note name. */
export function describeDyad(notes: number[], acc: Accidentals = 'flat'): string {
  const pcs = [...new Set([...notes].sort((a, b) => a - b).map(pitchClass))];
  if (!pcs.length) return '';
  if (pcs.length === 1) return pcName(pcs[0], acc);
  const sorted = [...notes].sort((a, b) => a - b);
  const iv = (sorted[sorted.length - 1] - sorted[0]) % 12;
  return `${pcName(pcs[0], acc)} + ${pcName(pcs[1], acc)} · ${INTERVAL_NAMES[iv]}`;
}

/** Degree of a pitch class against a chord, or null if no chord. */
export function degreeIn(chord: Chord | null, pc: number): string | null {
  if (!chord) return null;
  const known = chord.degrees.get(pitchClass(pc));
  if (known) return known;
  const pcs = new Set([...chord.degrees.keys(), pitchClass(pc)]);
  const has = (i: number) => pcs.has((chord.root + i) % 12);
  return degreeLabel((pitchClass(pc) - chord.root + 12) % 12, has, chord.third, chord.family === 'sus');
}

export type NoteRole = 'chord' | 'tension' | 'avoid';

/** How a note sits against a chord: chord tone, allowed tension, or avoid note. */
export function noteRole(chord: Chord, pc: number): NoteRole {
  const d = degreeIn(chord, pc) ?? '';
  if (d === '6' && chord.seventh === null) return 'chord';
  if (CHORD_TONES.has(d) && !(d === '4' && chord.third !== null)) {
    // A 3rd against a sus chord, or a natural 7 against a dominant, clashes.
    if (chord.family === 'sus' && (d === '3' || d === '♭3')) return 'avoid';
    if (chord.seventh === 'm' && d === '7') return 'avoid';
    if (chord.seventh === 'M' && d === '♭7') return 'avoid';
    if (chord.third === 'M' && d === '♭3') return 'tension'; // ♯9 colour is labelled ♯9 already
    return 'chord';
  }
  if (d === '11' && chord.third === 'M') return 'avoid';
  if (d === '♭9' && chord.family !== 'dom' && chord.family !== 'sus') return 'avoid';
  if (d === '♭13' && chord.seventh === 'M') return 'avoid';
  return 'tension';
}
