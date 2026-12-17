// The weekly Set: Chapter → Tune → Chunk → Phrase → Key pair. Proposed from
// mastery and course order; Alex can swap any piece; the coach can send one.
import { COURSE, chapterByN, type Unit } from './course.ts';
import { chunkById, CHUNKS } from './chunks.ts';
import { get, type MasteryMap } from './mastery.ts';
import { openSkills, frontierKey } from './session.ts';
import { KEY_ORDER, type Key } from './theory.ts';

export interface WeekSet {
  weekOf: string;              // Monday, YYYY-MM-DD
  unit: number;
  chapter: number;             // Levine chapter number
  tune: { title: string; songId: string | null } | null;
  chunk: string;               // chunk id
  phrase: string | null;       // what to find by ear
  keys: [Key, Key];
  note: string;
  source: 'app' | 'coach' | 'alex';
}

/** Monday of the week containing `d`, local time. */
export function weekOf(d: Date): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - dow);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

/** The next two keys round the cycle after a key. */
export function nextPair(after: Key | null): [Key, Key] {
  const i = after ? (KEY_ORDER.indexOf(after) + 1) % 12 : 0;
  return [KEY_ORDER[i], KEY_ORDER[(i + 1) % 12]];
}

const chordSkills = (u: Unit) => u.skills.filter((s) => s.drills[0].kind !== 'loop');

export function proposeSet(m: MasteryMap, unitN: number, week: string, prev: WeekSet | null): WeekSet {
  const unit = COURSE.find((u) => u.n === unitN) ?? COURSE[0];
  const open = openSkills(chordSkills(unit), m);
  const skill = open[open.length - 1];
  const chapter = skill.chapter;

  // Keys: carry on round the cycle from last week; the first week starts where the work is.
  let keys: [Key, Key];
  if (prev && prev.weekOf !== week) keys = nextPair(prev.keys[1]);
  else if (prev) keys = prev.keys;
  else {
    const k = frontierKey(skill, m);
    keys = [k, nextPair(k)[0]];
  }

  // Chunk: the unit's chunk least practised in this key pair.
  const score = (id: string) => keys.reduce((s, k) => s + get(m, `chunk:${id}`, k).box + get(m, `chunk:${id}`, k).seen * 0.01, 0);
  const chunkId = [...unit.chunks].sort((a, b) => score(a) - score(b) || unit.chunks.indexOf(a) - unit.chunks.indexOf(b))[0];
  const chunk = chunkById(chunkId)!;
  return {
    weekOf: week,
    unit: unit.n,
    chapter,
    tune: { title: chunk.heardIn[0], songId: null },
    chunk: chunk.id,
    phrase: `Find a two-bar line over a ${chunk.name.toLowerCase()} on a recording you love, and learn it by ear.`,
    keys,
    note: '',
    source: 'app',
  };
}

export const chapterTitle = (n: number) => {
  const c = chapterByN(n);
  return c ? `Levine Ch ${c.n} · ${c.title}` : `Levine Ch ${n}`;
};

export const isChunkId = (id: unknown): id is string => typeof id === 'string' && CHUNKS.some((c) => c.id === id);
