// The bars chosen for practice, and how a touch changes them. Pure: no DOM. Choosing never changes the piece.
import type { Hand } from './playalong.ts';

export interface Sel { from: number; to: number }

/** What is remembered for a piece until Alex clears it. */
export interface Picked extends Sel { hand: Hand; speed: number; loop: boolean }
export const SPEEDS = [50, 70, 85, 100] as const;

const clamp = (n: number, max: number) => Math.max(1, Math.min(max, Math.round(n)));

export const single = (n: number, max: number): Sel => { const b = clamp(n, max); return { from: b, to: b }; };

/** Touch down on `anchor`, drag to `current`: the range between them, whichever way round. */
export function dragSelect(anchor: number, current: number, max: number): Sel {
  const a = clamp(anchor, max), c = clamp(current, max);
  return { from: Math.min(a, c), to: Math.max(a, c) };
}

/** Drag one end of a selection to bar `n`. Crossing the other end swaps them, so it never inverts. */
export function moveHandle(sel: Sel, which: 'start' | 'end', n: number, max: number): Sel {
  const b = clamp(n, max);
  const fixed = which === 'start' ? sel.to : sel.from;
  return { from: Math.min(fixed, b), to: Math.max(fixed, b) };
}

/** Tapping in a view with no handles: a second tap after a single bar makes a range. */
export function tapBar(sel: Sel | null, n: number, max: number): Sel {
  if (sel && sel.from === sel.to && sel.from !== clamp(n, max)) return dragSelect(sel.from, n, max);
  return single(n, max);
}

export const isWhole = (sel: Sel | null, max: number) => !sel || (sel.from === 1 && sel.to === max);
export const label = (sel: Sel) => (sel.from === sel.to ? `Bar ${sel.from}` : `Bars ${sel.from} to ${sel.to}`);

/** The play-along address for a selection. */
export const alongRoute = (pieceId: string, sel: Sel, hand: Hand) => `#/play/along/${pieceId}/${sel.from}-${sel.to}/${hand}`;

/** Read back what was stored, forgiving about anything odd. */
export function readPicked(raw: unknown, max: number): Picked | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Number.isInteger(r.from) || !Number.isInteger(r.to)) return null;
  const s = dragSelect(r.from as number, r.to as number, max);
  const hand: Hand = r.hand === 'rh' || r.hand === 'lh' ? r.hand : 'both';
  const speed = (SPEEDS as readonly number[]).includes(r.speed as number) ? (r.speed as number) : 85;
  return { ...s, hand, speed, loop: r.loop === true };
}
