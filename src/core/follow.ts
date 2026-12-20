// Following the score (Stage 8+): which bar of a piece an event most likely belongs to. A simple, forgiving
// alignment of what was played to the piece's bars, with no grid and no clock. Pure, no DOM.
// When it is not sure it says nothing (null) rather than guess.
import type { ChordEvent, EarEvent } from './ear.ts';
import { playBars } from './layers.ts';
import { parseHand, type Piece } from './piece.ts';
import { parseSymbol } from './symbols.ts';

interface Slot { bar: number; chords: { root: number; third: 'M' | 'm' | null }[]; rhPcs: Set<number> }

/** How far ahead of the last aligned bar (in bars of the play order) an event may look, and how far back. */
const AHEAD = 3, BACK = 1;

type Score = Pick<Piece, 'bars' | 'sections' | 'roadmap'>;

function slotsOf(p: Score): Slot[] {
  return playBars(p).map((n) => {
    const b = p.bars[n - 1];
    const chords = b.chords.map((s) => parseSymbol(s)).filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => ({ root: c.root, third: c.degrees.includes('b3') ? 'm' as const : c.degrees.includes('3') ? 'M' as const : null }));
    const rhPcs = new Set<number>();
    try { for (const nt of parseHand(b.rh)) for (const x of nt.pitches) rhPcs.add(x % 12); } catch { /* the verify screen shows why */ }
    return { bar: n, chords, rhPcs };
  });
}

const chordFits = (s: Slot, e: ChordEvent): boolean => !!e.chord && s.chords.some((c) => c.root === e.chord!.root && (c.third === null || e.chord!.third === null || c.third === e.chord!.third));

/**
 * One bar number (or null) per event, in the same order. Events are taken in the order they were played; the
 * alignment moves forward through the piece (a little back is allowed), so a repeated bar is told apart from
 * its twin by where the player has got to. The first event aligns only if it fits exactly one bar.
 */
export function followBars(p: Score, events: EarEvent[]): (number | null)[] {
  const slots = slotsOf(p);
  const out: (number | null)[] = [];
  let cur = -1;
  for (const e of events) {
    const fits = (s: Slot) => (e.kind === 'chord' ? chordFits(s, e) : s.rhPcs.has(e.note % 12));
    const lo = cur < 0 ? 0 : Math.max(0, cur - BACK), hi = cur < 0 ? slots.length - 1 : Math.min(slots.length - 1, cur + AHEAD);
    const cands: number[] = [];
    for (let k = lo; k <= hi; k++) if (fits(slots[k])) cands.push(k);
    let pick: number | null = null;
    if (cur < 0) {
      // Nothing aligned yet: only a bar that is the single one it fits (twins of the same bar number count once).
      if (new Set(cands.map((k) => slots[k].bar)).size === 1) pick = cands[0];
    } else if (cands.length) {
      const forward = cands.filter((k) => k >= cur);
      pick = forward.length ? forward[0] : cands[cands.length - 1];
      // A hop of two or more bars is believed only when nothing nearer fits.
      if (pick - cur >= 2 && cands.length > 1) pick = null;
    }
    if (pick === null) { out.push(null); continue; }
    cur = pick;
    out.push(slots[pick].bar);
  }
  return out;
}
