// Hear the function (Stage 8): a chord is played after a short cadence in a key; Alex names its job
// (I, ii, V...). Pure: the screen plays the sound and the screen draws the buttons.
import { KEYS, keyPc, type ChordSpec, type Key, type Quality } from './theory.ts';

export interface Func { id: string; numeral: string; off: number; quality: Quality; word: string }
const F = (id: string, numeral: string, off: number, quality: Quality, word: string): Func => ({ id, numeral, off, quality, word });
export const FUNCS: Func[] = [
  F('I', 'I∆7', 0, 'maj7', 'home'), F('ii', 'ii–7', 2, 'm7', 'on the way'), F('iii', 'iii–7', 4, 'm7', 'soft step up'),
  F('IV', 'IV∆7', 5, 'maj7', 'the lift'), F('V', 'V7', 7, '7', 'wants to go home'), F('vi', 'vi–7', 9, 'm7', 'the relative minor'),
  F('bVII', '♭VII7', 10, '7', 'the back door'), F('II', 'II7', 2, '7', 'a dominant on ii'), F('VI', 'VI7', 9, '7', 'a dominant on vi'),
];
/** Levels: three functions, then six, then nine. A level is never taken away. */
export const LEVELS: string[][] = [['I', 'IV', 'V'], ['I', 'ii', 'iii', 'IV', 'V', 'vi'], FUNCS.map((f) => f.id)];
export const funcById = (id: string) => FUNCS.find((f) => f.id === id)!;

export interface Question { key: Key; answer: string; options: string[]; cadence: ChordSpec[]; target: ChordSpec }

const chord = (key: Key, off: number, quality: Quality): ChordSpec => ({ root: (keyPc(key) + off) % 12, quality });

/** The key is set by a ii-V-I, then the target chord is played alone. */
export function ask(level: number, rnd: () => number = Math.random, last?: Question): Question {
  const ids = LEVELS[Math.min(level, LEVELS.length - 1)];
  let answer = ids[Math.floor(rnd() * ids.length)];
  if (last && ids.length > 1 && answer === last.answer) answer = ids[(ids.indexOf(answer) + 1) % ids.length];
  const key = KEYS[Math.floor(rnd() * KEYS.length)];
  const f = funcById(answer);
  return { key, answer, options: ids, cadence: [chord(key, 2, 'm7'), chord(key, 7, '7'), chord(key, 0, 'maj7')], target: chord(key, f.off, f.quality) };
}

export interface Answered { ok: boolean; level: number }
/** Move up a level after eight answers at this level with seven right. Never down, never a score. */
export function levelAfter(level: number, history: Answered[]): number {
  const here = history.filter((h) => h.level === level).slice(-8);
  return level < LEVELS.length - 1 && here.length >= 8 && here.filter((h) => h.ok).length >= 7 ? level + 1 : level;
}

/** A line of honest feedback, with the sound of the function in words. */
export function feedback(q: Question, said: string): string {
  const f = funcById(q.answer);
  return said === q.answer ? `Yes: ${f.numeral}, ${f.word}.` : `It was ${f.numeral}, ${f.word}. You said ${funcById(said).numeral}.`;
}
