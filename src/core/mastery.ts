// Mastery per skill × key, in Leitner boxes 1-5.
// Up a box: accuracy ≥ 90% and median time to voice under the box's target,
// on two different days. Down a box: two weak sessions in a row.
import { COURSE, type Unit } from './course.ts';
import { KEYS, type Key } from './theory.ts';

export interface Attempt { date: string; accuracy: number; medianMs: number | null; reps: number }

export interface MasteryItem {
  id: string;          // `${skill}|${key}`
  skill: string;
  key: Key;
  box: number;         // 1-5
  goodDays: string[];  // days with a good session since the last box change
  weak: number;        // weak sessions in a row
  seen: number;        // sessions practised
  last: string | null; // last day practised (YYYY-MM-DD)
  history: Attempt[];  // newest last, at most 30
}

export const itemId = (skill: string, key: Key) => `${skill}|${key}`;

export function newItem(skill: string, key: Key): MasteryItem {
  return { id: itemId(skill, key), skill, key, box: 1, goodDays: [], weak: 0, seen: 0, last: null, history: [] };
}

/** Time-to-voice target for a box: 2.5 s in box 1 down to 1.0 s in box 5. */
export const targetMs = (box: number) => Math.round(2500 - (Math.min(5, Math.max(1, box)) - 1) * 375);

export const isGood = (a: Attempt, box: number) => a.accuracy >= 0.9 && (a.medianMs === null || a.medianMs <= targetMs(box));
export const isWeak = (a: Attempt, box: number) => a.accuracy < 0.7 || (a.medianMs !== null && a.medianMs > targetMs(box) * 1.6);

export interface Change { from: number; to: number }

/** Apply one session's result for an item. Returns the new item and any box change. */
export function record(item: MasteryItem, a: Attempt): { item: MasteryItem; change: Change | null } {
  const it: MasteryItem = { ...item, goodDays: [...item.goodDays], history: [...item.history, a].slice(-30) };
  it.seen += 1;
  it.last = a.date;
  let change: Change | null = null;
  if (isGood(a, it.box)) {
    it.weak = 0;
    if (!it.goodDays.includes(a.date)) it.goodDays.push(a.date);
    if (it.goodDays.length >= 2 && it.box < 5) {
      change = { from: it.box, to: it.box + 1 };
      it.box += 1;
      it.goodDays = [];
    }
  } else if (isWeak(a, it.box)) {
    it.weak += 1;
    if (it.weak >= 2) {
      if (it.box > 1) change = { from: it.box, to: it.box - 1 };
      it.box = Math.max(1, it.box - 1);
      it.weak = 0;
      it.goodDays = [];
    }
  } else {
    it.weak = 0;
  }
  return { item: it, change };
}

export type MasteryMap = Map<string, MasteryItem>;
export const get = (m: MasteryMap, skill: string, key: Key) => m.get(itemId(skill, key)) ?? newItem(skill, key);

/** Unit gate: every skill at box 4 or more in all 12 keys. */
export function gate(unit: Unit, m: MasteryMap): { passed: boolean; done: number; total: number } {
  let done = 0;
  const total = unit.skills.length * KEYS.length;
  for (const s of unit.skills) for (const k of KEYS) if (get(m, s.id, k).box >= 4) done++;
  return { passed: done === total, done, total };
}

/** The first unit whose gate is not passed. */
export function currentUnit(m: MasteryMap): Unit {
  return COURSE.find((u) => !gate(u, m).passed) ?? COURSE[COURSE.length - 1];
}

/** Days practised in a row up to today (a missed yesterday keeps today's streak at 1). */
export function streak(days: string[], today: string): number {
  const set = new Set(days);
  let n = 0;
  const d = new Date(`${today}T12:00:00`);
  if (!set.has(today)) d.setDate(d.getDate() - 1);
  for (;;) {
    const s = dayOf(d);
    if (!set.has(s)) break;
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function dayOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
