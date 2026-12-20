// A4.7 Improvisation over a chord grid. Pure functions of the right-hand notes and the grid.
// Nothing here judges taste: it counts what the line did against the chords.
import { chordAt, changesOf, type GridRef } from '../reference.ts';
import { tones, type ChordSpec, type Quality } from '../../theory.ts';
import type { Note } from '../notes.ts';

/** Chord-scale pitch classes above the root, by quality (Ionian, Dorian, Mixolydian, Locrian). */
export const SCALE: Record<Quality, number[]> = {
  maj7: [0, 2, 4, 5, 7, 9, 11], m7: [0, 2, 3, 5, 7, 9, 10], '7': [0, 2, 4, 5, 7, 9, 10], m7b5: [0, 1, 3, 5, 6, 8, 10],
};
const THIRD_SEVENTH: Record<Quality, number[]> = { maj7: [4, 11], m7: [3, 10], '7': [4, 10], m7b5: [3, 10] };
/** Extension names by semitones above the root. */
const EXT: Record<number, string> = { 1: '♭9', 2: '9', 3: '♯9', 5: '11', 6: '♯11', 8: '♭13', 9: '13' };

export interface Line { t: number; pitch: number; pos: number; bar: number; beat: number; chord: ChordSpec | null }

export interface ImprovMetrics {
  n: number;
  /** Share of notes on beats 1 and 3 that are chord tones. */
  ctStrong: { yes: number; of: number };
  /** Changes where a 3rd or 7th is the first note within a beat of the change. */
  guide: { yes: number; of: number };
  approach: { count: number; targets: Record<string, number> };
  extensions: Record<string, Record<string, number>>;
  outside: { count: number; resolved: number };
  rhythm: { vocab: Record<string, number>; entropy: number };
  startBeat: { hist: Record<string, number>; phrases: number; allOnOne: boolean };
  space: { restShare: number; phraseBeats: number[]; medianPhrase: number | null };
  motif: { repeated: { seq: string; count: number }[] };
  contour: { stepShare: number | null; range: number; turns: number };
  /** Does the line come back in at the top of each chorus? Choruses are as long as the grid. */
  form: { choruses: number; landed: number };
  /** Interval three-grams, kept so a rut across takes can be seen. */
  grams: string[];
}

export function lineOf(notes: Note[], ref: GridRef): Line[] {
  const out: Line[] = [];
  for (const n of [...notes].filter((x) => x.hand !== 'L').sort((a, b) => a.tOn - b.tOn)) {
    const pos = (n.tOn - ref.startMs) / ref.beatMs - ref.countInBars * 4;
    if (pos < 0 || pos >= ref.loopBars * 4) continue;
    const bar = Math.floor(pos / 4) + 1;
    const beat = pos - (bar - 1) * 4;
    out.push({ t: n.tOn, pitch: n.pitch, pos, bar, beat, chord: chordAt(ref, bar, Math.floor(beat)) });
  }
  return out;
}

const rel = (pitch: number, c: ChordSpec) => (((pitch - c.root) % 12) + 12) % 12;
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/** Round an inter-onset gap in beats to a name: eighths and triplets, else the nearest half-beat. */
function ioiName(beats: number): string {
  const cands: [number, string][] = [[0.25, '16th'], [1 / 3, 'trip'], [0.5, '8th'], [2 / 3, 'trip×2'], [0.75, 'dot8'], [1, 'quarter'], [1.5, 'dotq'], [2, 'half']];
  let best = cands[0]; let bd = Infinity;
  for (const c of cands) { const d = Math.abs(c[0] - beats); if (d < bd) { bd = d; best = c; } }
  return beats > 2.5 ? 'long' : best[1];
}

export function improvMetrics(notes: Note[], ref: GridRef): ImprovMetrics {
  const L = lineOf(notes, ref);
  const total = ref.loopBars * 4;
  // chord tones on the strong beats
  const strong = L.filter((x) => x.chord && (Math.abs(x.beat - Math.round(x.beat)) < 0.25) && (Math.round(x.beat) === 0 || Math.round(x.beat) === 2));
  const ctStrong = { yes: strong.filter((x) => tones(x.chord!).includes(x.pitch % 12)).length, of: strong.length };
  // landing on a 3rd or 7th at each change
  let gy = 0, go = 0;
  for (const c of changesOf(ref)) {
    const first = L.find((x) => x.pos >= (c.bar - 1) * 4 + c.beat - 0.25 && x.pos < (c.bar - 1) * 4 + c.beat + 1);
    if (!first) continue;
    go++;
    if (THIRD_SEVENTH[c.to.quality].includes(rel(first.pitch, c.to))) gy++;
  }
  // approach notes, extensions and outside notes
  const targets: Record<string, number> = {};
  let approach = 0, outside = 0, resolved = 0;
  const extensions: Record<string, Record<string, number>> = {};
  L.forEach((x, i) => {
    if (!x.chord) return;
    const r = rel(x.pitch, x.chord);
    const next = L[i + 1];
    const isCt = tones(x.chord).includes(x.pitch % 12);
    if (next?.chord && next.pos - x.pos <= 1.01 && !isCt && tones(next.chord).includes(next.pitch % 12) && Math.abs(next.pitch - x.pitch) <= 2 && next.pitch !== x.pitch) {
      approach++;
      const lab = ['root', '', '', '3rd', '3rd', '', '', '5th', '', '', '7th', '7th'][rel(next.pitch, next.chord)] || 'tone';
      targets[lab] = (targets[lab] ?? 0) + 1;
    }
    if (EXT[r] && !isCt) { const q = x.chord.quality; (extensions[q] ??= {})[EXT[r]] = ((extensions[q] ??= {})[EXT[r]] ?? 0) + 1; }
    if (!SCALE[x.chord.quality].includes(r)) {
      outside++;
      if (next && next.pos - x.pos <= 1.01 && Math.abs(next.pitch - x.pitch) <= 2 && next.chord && SCALE[next.chord.quality].includes(rel(next.pitch, next.chord))) resolved++;
    }
  });
  // rhythm vocabulary, from successive onsets within a phrase
  const vocab: Record<string, number> = {};
  const phrases: Line[][] = [];
  let cur: Line[] = [];
  for (const x of L) {
    const prev = cur[cur.length - 1];
    if (prev && x.pos - prev.pos > 1.5) { phrases.push(cur); cur = []; }
    if (prev && cur.length) { const k = ioiName(x.pos - prev.pos); vocab[k] = (vocab[k] ?? 0) + 1; }
    cur.push(x);
  }
  if (cur.length) phrases.push(cur);
  const vn = Object.values(vocab).reduce((a, b) => a + b, 0);
  const entropy = vn ? -Object.values(vocab).reduce((s, c) => s + (c / vn) * Math.log2(c / vn), 0) : 0;
  // where phrases begin
  const hist: Record<string, number> = {};
  for (const p of phrases) { const b = p[0].beat; const k = Math.abs(b - Math.round(b)) < 0.2 ? `beat ${(Math.round(b) % 4) + 1}` : `off ${Math.floor(b) + 1}&`; hist[k] = (hist[k] ?? 0) + 1; }
  // space
  const covered = new Set<number>();
  for (const n of notes.filter((x) => x.hand !== 'L')) {
    const a = (n.tOn - ref.startMs) / ref.beatMs - ref.countInBars * 4;
    const b = (Math.min(n.tOffFinger, n.tOn + ref.beatMs * 2) - ref.startMs) / ref.beatMs - ref.countInBars * 4;
    for (let k = Math.max(0, Math.floor(a * 2)); k <= Math.min(total * 2 - 1, Math.floor(b * 2)); k++) covered.add(k);
  }
  const restShare = total ? 1 - covered.size / (total * 2) : 0;
  const phraseBeats = phrases.map((p) => Math.round((p[p.length - 1].pos - p[0].pos + 0.5) * 10) / 10);
  // motifs: repeated three-note interval shapes
  const grams: string[] = [];
  for (const p of phrases) for (let i = 0; i + 3 < p.length; i++) grams.push([p[i + 1].pitch - p[i].pitch, p[i + 2].pitch - p[i + 1].pitch, p[i + 3].pitch - p[i + 2].pitch].join(','));
  const counts = new Map<string, number>();
  for (const g of grams) counts.set(g, (counts.get(g) ?? 0) + 1);
  const repeated = [...counts].filter(([g, c]) => c >= 2 && new Set(g.split(',')).size > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([seq, count]) => ({ seq, count }));
  // contour
  const ivs = L.slice(1).map((x, i) => x.pitch - L[i].pitch);
  const steps = ivs.filter((v) => Math.abs(v) <= 2 && v !== 0).length;
  const moving = ivs.filter((v) => v !== 0);
  let turns = 0;
  for (let i = 1; i < moving.length; i++) if (Math.sign(moving[i]) !== Math.sign(moving[i - 1])) turns++;
  const formBars = ref.bars.length;
  const choruses = Math.floor(ref.loopBars / formBars);
  let landed = 0;
  for (let k = 0; k < choruses; k++) {
    const top = k * formBars * 4;
    const first = L.find((x) => x.pos >= top - 0.5 && x.pos < top + 1.5);
    const c = chordAt(ref, k * formBars + 1, 0);
    if (first && c && tones(c).includes(first.pitch % 12)) landed++;
  }
  return {
    form: { choruses, landed },
    n: L.length, ctStrong, guide: { yes: gy, of: go }, approach: { count: approach, targets }, extensions, outside: { count: outside, resolved },
    rhythm: { vocab, entropy: Math.round(entropy * 100) / 100 },
    startBeat: { hist, phrases: phrases.length, allOnOne: phrases.length >= 4 && Object.keys(hist).length === 1 && !!hist['beat 1'] },
    space: { restShare: Math.round(restShare * 100) / 100, phraseBeats, medianPhrase: median(phraseBeats) },
    motif: { repeated },
    contour: { stepShare: moving.length ? Math.round((steps / moving.length) * 100) / 100 : null, range: L.length ? Math.max(...L.map((x) => x.pitch)) - Math.min(...L.map((x) => x.pitch)) : 0, turns },
    grams,
  };
}

/** A rut: the same interval shape in this many takes (A4.7). */
export const RUT_TAKES = 4;
export function rutOf(current: string[], past: string[][]): { seq: string; takes: number } | null {
  let best: { seq: string; takes: number } | null = null;
  for (const g of new Set(current)) {
    const takes = 1 + past.filter((p) => p.includes(g)).length;
    if (takes >= RUT_TAKES && new Set(g.split(',')).size > 1 && (!best || takes > best.takes)) best = { seq: g, takes };
  }
  return best;
}

/** Interval three-gram as words: "+2 +2 -4". */
export const gramText = (g: string) => g.split(',').map((v) => (Number(v) > 0 ? `+${v}` : v)).join(' ');
