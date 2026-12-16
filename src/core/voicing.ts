// Voicing type and voice leading. Pure, no DOM.
import { pitchClass } from './notes.ts';
import type { Chord } from './chords.ts';

export type VoicingType =
  | 'guide tones' | 'shell 1-3-7' | 'shell 1-7-3' | 'rootless A' | 'rootless B' | 'rootless'
  | 'so what' | 'quartal' | 'upper structure' | 'sus' | 'triad' | 'block' | 'other';

export interface Voicing {
  type: VoicingType;
  /** Degree of each played note, bottom to top: ['3', '5', '♭7', '9']. */
  degrees: string[];
  position: 'root' | 'inversion' | 'rootless';
  open: boolean;
  spread: number; // semitones, bottom to top
  /** One line for the screen: "ROOTLESS A · 3 5 ♭7 9 · CLOSED 9". */
  label: string;
}

const isThird = (d: string) => d === '3' || d === '♭3';
const isSeventh = (d: string) => d === '7' || d === '♭7' || d === '°7';
const MAJOR_TRIAD = [0, 4, 7];

export function classifyVoicing(chord: Chord, notes: number[]): Voicing {
  const sorted = [...notes].sort((a, b) => a - b);
  const degrees = sorted.map((n) => chord.degrees.get(pitchClass(n)) ?? '?');
  const set = new Set(degrees);
  const distinct = new Set(sorted.map(pitchClass)).size;
  const spread = sorted.length ? sorted[sorted.length - 1] - sorted[0] : 0;
  const steps = sorted.slice(1).map((n, i) => n - sorted[i]);
  const hasRoot = set.has('1');
  const thirds = degrees.filter(isThird).length;
  const sevenths = degrees.filter(isSeventh).length;

  let type: VoicingType = 'other';
  if (sorted.length >= 3 && steps.slice(0, 3).every((s) => s === 5) && steps.length === 4 && steps[3] === 4) type = 'so what';
  else if (sorted.length >= 3 && steps.every((s) => s === 5 || s === 6)) type = 'quartal';
  else if (distinct === 2 && thirds && sevenths && !hasRoot) type = 'guide tones';
  else if (distinct === 3 && hasRoot && thirds && sevenths && sorted.length === 3) {
    type = isThird(degrees[1]) ? 'shell 1-3-7' : 'shell 1-7-3';
  } else if (!hasRoot && thirds && sevenths && distinct >= 4) {
    type = isThird(degrees[0]) ? 'rootless A' : isSeventh(degrees[0]) ? 'rootless B' : 'rootless';
  } else if (chord.family === 'dom' && upperTriad(sorted, chord)) type = 'upper structure';
  else if (chord.family === 'sus') type = 'sus';
  else if (distinct === 3 && !chord.seventh) type = 'triad';
  else if (hasRoot && thirds && sevenths) type = 'block';

  const position: Voicing['position'] = !hasRoot ? 'rootless' : degrees[0] === '1' ? 'root' : 'inversion';
  const open = spread > 12;
  const label = [
    type.toUpperCase(),
    degrees.join(' '),
    `${open ? 'OPEN' : 'CLOSED'} ${spread}`,
  ].join(' · ');
  return { type, degrees, position, open, spread, label };
}

/** Top three notes form a major triad that is not the chord's own: an upper structure. */
function upperTriad(sorted: number[], chord: Chord): boolean {
  if (sorted.length < 5) return false;
  const top = sorted.slice(-3).map(pitchClass);
  for (const r of top) {
    const rel = top.map((p) => (p - r + 12) % 12).sort((a, b) => a - b);
    if (rel.join() === MAJOR_TRIAD.join() && r !== chord.root) {
      const tensions = top.filter((p) => !['1', '3', '5', '♭7'].includes(chord.degrees.get(p) ?? ''));
      if (tensions.length >= 2) return true;
    }
  }
  return false;
}

export interface Move { from: number; to: number; dist: number; seventhToThird: boolean }

export interface VoiceLeading {
  total: number;          // total semitones moved
  common: number;         // notes held or repeated as common tones
  moves: Move[];
  seventhToThird: boolean; // the previous chord's 7th fell by step to this chord's 3rd
  biggestJump: number;
}

/**
 * Pair the voices of two chords. With equal voice counts, matching sorted
 * notes in order gives the least total movement; otherwise each voice of the
 * smaller chord takes its nearest unused partner.
 */
export function voiceLeading(prev: { chord: Chord; notes: number[] }, next: { chord: Chord; notes: number[] }): VoiceLeading {
  const a = [...prev.notes].sort((x, y) => x - y);
  const b = [...next.notes].sort((x, y) => x - y);
  const pairs: [number, number][] = [];
  if (a.length === b.length) a.forEach((n, i) => pairs.push([n, b[i]]));
  else {
    const [small, big, flip] = a.length < b.length ? [a, b, false] : [b, a, true];
    const used = new Set<number>();
    for (const n of small) {
      let best = -1;
      for (let i = 0; i < big.length; i++) if (!used.has(i) && (best < 0 || Math.abs(big[i] - n) < Math.abs(big[best] - n))) best = i;
      used.add(best);
      pairs.push(flip ? [big[best], n] : [n, big[best]]);
    }
  }
  const moves = pairs.map(([from, to]) => {
    const fromDeg = prev.chord.degrees.get(pitchClass(from)) ?? '';
    const toDeg = next.chord.degrees.get(pitchClass(to)) ?? '';
    const d = to - from;
    return { from, to, dist: Math.abs(d), seventhToThird: isSeventh(fromDeg) && isThird(toDeg) && d < 0 && d >= -2 };
  });
  return {
    total: moves.reduce((s, m) => s + m.dist, 0),
    common: moves.filter((m) => m.dist === 0).length,
    moves,
    seventhToThird: moves.some((m) => m.seventhToThird),
    biggestJump: Math.max(0, ...moves.map((m) => m.dist)),
  };
}
