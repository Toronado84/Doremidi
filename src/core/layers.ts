// A8.4 Decompose and rebuild: every piece can be taken apart into layers and put back together.
// Built on the phone from the chords (and the notes, when there are some). Pure: a piece in, timed notes out.
import { lengthOf, parseHand, type Piece } from './piece.ts';
import { defaultDegrees, fitDegree, parseSymbol, pcOfDegree, voiceDegrees, type ParsedChord } from './symbols.ts';

export type Layer = 'bones' | 'shells' | 'voicings' | 'melody' | 'together';
export const LAYERS: { id: Layer; name: string; what: string }[] = [
  { id: 'bones', name: 'Bones', what: 'Roots and guide tones only' },
  { id: 'shells', name: 'Shells', what: 'Root, 3rd and 7th in the left hand' },
  { id: 'voicings', name: 'Voicings', what: 'The full left hand' },
  { id: 'melody', name: 'Melody', what: 'The right hand alone' },
  { id: 'together', name: 'Together', what: 'Hands together' },
];

export interface TimedNote { note: number; at: number; dur: number; vel: number }

/** Bars in the order they are played: the roadmap's sections, repeated as written. */
export function playBars(p: Pick<Piece, 'sections' | 'roadmap' | 'bars'>): number[] {
  const out: number[] = [];
  for (const s of p.roadmap) { const r = p.sections[s]; if (r) for (let b = r[0]; b <= r[1]; b++) out.push(b); }
  return out.length ? out : p.bars.map((b) => b.n);
}

const low = (pc: number, lo: number) => lo + ((pc - lo) % 12 + 12) % 12;

function chordPitches(c: ParsedChord, layer: Layer, prev: number[] | null): number[] {
  const root = [low(c.bass ?? c.root, 38)];
  if (layer === 'bones' || layer === 'shells') {
    const third = fitDegree(c, '3'), seventh = fitDegree(c, '7') ?? fitDegree(c, '5');
    const ds = [third, seventh].filter((d): d is string => !!d);
    if (layer === 'bones') return [...root, ...ds.map((d) => low(pcOfDegree(c, d), 55))];
    return [...root, ...voiceDegrees(c, ds, prev, [50, 64]).notes];
  }
  return [...root, ...voiceDegrees(c, defaultDegrees(c), prev, [52, 72]).notes];
}

/** Notes of one layer over a range of bars (1-based, inclusive), at `bpm`, starting at 0 ms. */
export function layerNotes(p: Piece, layer: Layer, bpm: number, range?: [number, number]): TimedNote[] {
  const beatMs = 60000 / bpm;
  const order = playBars(p).filter((b) => !range || (b >= range[0] && b <= range[1]));
  const starts = barStartsMs(p, order, bpm);
  const out: TimedNote[] = [];
  let prev: number[] | null = null;
  let carry: ParsedChord | null = null;
  order.forEach((n, i) => {
    const bar = p.bars[n - 1];
    const len = lengthOf(p, bar);
    const t0 = starts[i];
    const chords = bar.chords.map((c) => parseSymbol(c)).filter((c): c is ParsedChord => !!c);
    if (!chords.length && carry) chords.push(carry);
    if (chords.length) carry = chords[chords.length - 1];
    if (layer !== 'melody') {
      const handLh = layer === 'together' && bar.lh ? safeHand(bar.lh) : null;
      if (handLh) pushHand(out, handLh, t0, beatMs, 60);
      else chords.forEach((c, j) => {
        const voiced = chordPitches(c, layer, prev);
        prev = voiced.slice(1);
        const at = t0 + (j * len * beatMs) / chords.length;
        const dur = (len * beatMs) / chords.length - 30;
        for (const note of voiced) out.push({ note, at, dur, vel: note === voiced[0] ? 62 : 54 });
      });
    }
    if (layer === 'melody' || layer === 'together') { const rh = safeHand(bar.rh); if (rh) pushHand(out, rh, t0, beatMs, 78); }
  });
  return out.sort((a, b) => a.at - b.at);
}

/** Only the left hand as written, over a range of bars. */
export function lhNotes(p: Piece, bpm: number, range?: [number, number]): TimedNote[] {
  const beatMs = 60000 / bpm;
  const order = playBars(p).filter((b) => !range || (b >= range[0] && b <= range[1]));
  const starts = barStartsMs(p, order, bpm);
  const out: TimedNote[] = [];
  order.forEach((n, i) => { const lh = safeHand(p.bars[n - 1].lh); if (lh) pushHand(out, lh, starts[i], beatMs, 62); });
  return out.sort((a, b) => a.at - b.at);
}

const safeHand = (s: string) => { try { const h = parseHand(s); return h.length ? h : null; } catch { return null; } };

function pushHand(out: TimedNote[], notes: ReturnType<typeof parseHand>, t0: number, beatMs: number, vel: number) {
  let t = t0;
  const prevOf = new Map<number, TimedNote>();
  for (const n of notes) {
    if (!n.rest) for (const note of n.pitches) {
      const before = n.tie ? prevOf.get(note) : undefined;
      if (before) before.dur += n.beats * beatMs;
      else { const tn = { note, at: t, dur: Math.max(60, n.beats * beatMs - 25), vel }; out.push(tn); prevOf.set(note, tn); }
    }
    t += n.beats * beatMs;
  }
}

/** When each bar of `order` starts, in ms from the first, honouring a bar's own time signature. */
export function barStartsMs(p: Piece, order: number[], bpm: number): number[] {
  const beatMs = 60000 / bpm;
  let t = 0;
  return order.map((n) => { const s = t; t += lengthOf(p, p.bars[n - 1]) * beatMs; return s; });
}

export const totalMs = (p: Piece, bpm: number, range?: [number, number]) => {
  const order = playBars(p).filter((b) => !range || (b >= range[0] && b <= range[1]));
  return order.reduce((a, n) => a + lengthOf(p, p.bars[n - 1]), 0) * (60000 / bpm);
};
