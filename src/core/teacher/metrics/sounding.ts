import type { Note } from '../notes.ts';
/** Notes whose sound (with pedal) covers time `t`. */
export const notesSounding = (notes: Note[], t: number): Note[] => notes.filter((n) => n.tOn <= t && n.tOffSounding > t);
