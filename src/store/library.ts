// Stage 3 storage: weekly Sets, lessons, and what the coach sent (REPLY, PLAN).
import type { Lesson, Plan, Reply } from '../core/blocks.ts';
import type { WeekSet } from '../core/set.ts';
import { db } from './db.ts';

export async function getSet(weekOf: string): Promise<WeekSet | null> {
  return ((await (await db()).get('sets', weekOf)) as WeekSet | undefined) ?? null;
}

/** The newest Set before this week, to carry the key cycle on. */
export async function lastSetBefore(weekOf: string): Promise<WeekSet | null> {
  const all = ((await (await db()).getAll('sets')) as WeekSet[]).filter((s) => s.weekOf < weekOf);
  return all.sort((a, b) => a.weekOf.localeCompare(b.weekOf)).at(-1) ?? null;
}

export async function saveSet(s: WeekSet): Promise<void> {
  await (await db()).put('sets', s);
}

export interface LessonRecord {
  id: string;
  lesson: Lesson;
  importedAt: string;
  /** Next step to play (0-based). Equal to steps.length when finished. */
  step: number;
  finishedAt: string | null;
}

export async function listLessons(): Promise<LessonRecord[]> {
  const rows = (await (await db()).getAll('lessons')) as LessonRecord[];
  return rows.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
}

export async function getLesson(id: string): Promise<LessonRecord | null> {
  return ((await (await db()).get('lessons', id)) as LessonRecord | undefined) ?? null;
}

/** Re-importing a lesson with the same id replaces it and starts it again. */
export async function saveLesson(lesson: Lesson): Promise<LessonRecord> {
  const rec: LessonRecord = { id: lesson.id, lesson, importedAt: new Date().toISOString(), step: 0, finishedAt: null };
  await (await db()).put('lessons', rec);
  return rec;
}

export async function setLessonStep(id: string, step: number): Promise<void> {
  const rec = await getLesson(id);
  if (!rec) return;
  rec.step = Math.max(0, Math.min(step, rec.lesson.steps.length));
  rec.finishedAt = rec.step >= rec.lesson.steps.length ? (rec.finishedAt ?? new Date().toISOString()) : null;
  await (await db()).put('lessons', rec);
}

/** The lesson to carry on with: newest started-but-unfinished, else newest unstarted. */
export async function lessonInProgress(): Promise<LessonRecord | null> {
  const all = await listLessons();
  return all.find((l) => l.step > 0 && !l.finishedAt) ?? all.find((l) => l.step === 0) ?? null;
}

export type CoachEntry =
  | { id: string; at: string; type: 'REPLY'; data: Reply }
  | { id: string; at: string; type: 'PLAN'; data: Plan };

export async function addCoach(type: 'REPLY', data: Reply): Promise<void>;
export async function addCoach(type: 'PLAN', data: Plan): Promise<void>;
export async function addCoach(type: 'REPLY' | 'PLAN', data: Reply | Plan): Promise<void> {
  const at = new Date().toISOString();
  await (await db()).put('coachLog', { id: `${type}-${at}`, at, type, data });
}

async function latest<T extends CoachEntry['type']>(type: T) {
  const rows = ((await (await db()).getAll('coachLog')) as CoachEntry[]).filter((r) => r.type === type);
  return (rows.sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null) as Extract<CoachEntry, { type: T }> | null;
}
export const latestReply = () => latest('REPLY');
export const latestPlan = () => latest('PLAN');
