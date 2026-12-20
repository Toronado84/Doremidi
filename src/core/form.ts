// Stage 8: keeping the form of a tune, the fading chart, the tune ladder and the boss tune. Pure, no DOM.
import { qualityOf } from './tags.ts';
import { playBars } from './layers.ts';
import type { Piece } from './piece.ts';
import { parseSymbol } from './symbols.ts';
import type { ChordSpec, Quality } from './theory.ts';

/** A symbol as one of the four chords the band can play. Rarer qualities get their nearest cousin. */
export function specOf(sym: string): ChordSpec | null {
  const c = parseSymbol(sym);
  if (!c) return null;
  let q: Quality | null = qualityOf(c);
  if (!q) q = c.degrees.includes('b5') && c.degrees.includes('b3') ? 'm7b5' : c.degrees.includes('b3') ? 'm7' : c.degrees.includes('3') ? 'maj7' : '7';
  return { root: c.root, quality: q, ...(c.bass !== null && c.bass !== c.root ? { bass: c.bass } : {}) };
}

/** One chorus of the tune as the band plays it: a chord, or two chords, per bar, in play order. */
export function formGrid(p: Piece): ChordSpec[][] {
  const out: ChordSpec[][] = [];
  let last: ChordSpec[] = [];
  for (const n of playBars(p)) {
    const bar = p.bars[n - 1];
    const specs = (bar?.chords ?? []).map(specOf).filter((s): s is ChordSpec => !!s).slice(0, 2);
    // A bar with no chord keeps the chord before it, as a lead sheet does.
    out.push(specs.length ? (last = specs) : last.length ? last : [{ root: 0, quality: 'maj7' }]);
  }
  return out;
}

// ---------- the fading chart ----------
export const FADES = [
  { level: 0, name: 'Full', what: 'Every chord on the page.' },
  { level: 1, name: 'Half', what: 'Chords on the odd bars only. Fill in the rest from the tune.' },
  { level: 2, name: 'Signposts', what: 'Only the first bar of each four. The rest is in your ears.' },
  { level: 3, name: 'Gone', what: 'Only the bar counter. Play it from memory.' },
] as const;
export type FadeLevel = 0 | 1 | 2 | 3;

/** What the chart shows for a bar at a fade level: the chords, or an empty list when hidden. */
export function shownChords(p: Piece, barN: number, level: FadeLevel): string[] {
  const b = p.bars[barN - 1];
  if (!b) return [];
  const i = barN - 1;
  const sectionStart = Object.values(p.sections).some((r) => r[0] === barN);
  if (level === 0) return b.chords;
  if (level === 1) return i % 2 === 0 ? b.chords : [];
  if (level === 2) return i % 4 === 0 || sectionStart ? b.chords : [];
  return [];
}

// ---------- the tune ladder: rungs 1 to 8 ----------
export interface Rung { n: number; id: string; name: string; what: string }
export const RUNGS: Rung[] = [
  { n: 1, id: 'hear', name: 'Hear it', what: 'Listen to the whole tune twice with the chart in front of you. Sing the melody.' },
  { n: 2, id: 'bones', name: 'Bones', what: 'Roots and guide tones, in time, hands together.' },
  { n: 3, id: 'shells', name: 'Shells', what: 'Left-hand shells under every chord.' },
  { n: 4, id: 'voicings', name: 'Voicings', what: 'Full left-hand voicings, with good voice leading.' },
  { n: 5, id: 'melody', name: 'Melody', what: 'The tune on top of the changes.' },
  { n: 6, id: 'together', name: 'Together', what: 'Both hands, the whole form, at tempo.' },
  { n: 7, id: 'fade', name: 'Fade the chart', what: 'Play it through with the chart gone, from memory.' },
  { n: 8, id: 'improv', name: 'Improvise', what: 'Keep the form for four choruses while you improvise.' },
];

/** A chord chart has no written melody, so its melody rung is not applicable and counts as done. */
export function ladderOf(p: Pick<Piece, 'layersDone'> & { kind?: Piece['kind'] }): { rungs: (Rung & { done: boolean; na: boolean })[]; current: Rung | null; cleared: boolean } {
  const done = new Set(p.layersDone ?? []);
  const rungs = RUNGS.map((r) => { const na = r.id === 'melody' && p.kind === 'chart'; return { ...r, na, done: na || done.has(r.id) }; });
  const current = rungs.find((r) => !r.done) ?? null;
  return { rungs, current, cleared: !current };
}

/** Toggle a rung. Returns the new list of ids; the order is kept stable. */
export function toggleRung(done: string[] | undefined, id: string): string[] {
  const s = new Set(done ?? []);
  if (s.has(id)) s.delete(id); else s.add(id);
  return [...s];
}

/** The boss tune is one piece at a time. Setting it clears the flag on every other. */
export function withBoss(pieces: Piece[], id: string | null): Piece[] {
  return pieces.map((p) => ({ ...p, boss: id !== null && p.id === id }));
}
