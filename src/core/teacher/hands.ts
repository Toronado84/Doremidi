// Hand assignment (A8.5 in its simplest form): one split point. A heuristic from a single MIDI
// channel, never done at capture. [T] Tested on the real piano with a split near middle C.
import type { Note } from './notes.ts';
export const assignHands = (notes: Note[], split: number): Note[] => notes.map((n) => ({ ...n, hand: n.pitch >= split ? 'R' : 'L' }));
