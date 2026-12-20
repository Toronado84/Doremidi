// A7.4 Goals, notebook entries and homework. Plain data and pure helpers; storage is in store/student.ts.
import type { Tendency } from './teacher/tendencies.ts';
import { bestFor, INTERVENTION_WORD, type Intervention, type InterventionType } from './teacher/ledger.ts';

export interface Milestone { week: number; text: string; done: boolean }
export interface Goal { id: string; text: string; createdAt: number; weeks: number; active: boolean; milestones: Milestone[] }

/** The ladder every goal climbs, worked backwards from the last rung: Alex's own words are the top. */
const RUNGS = ['Hear it and name it', 'The shells, slowly', 'Voicings in two keys', 'With the band, steady', 'Ready to play'];

/** A7.4: the planner works backwards from the goal to a milestone a week. */
export function milestonesFor(text: string, weeks: number): Milestone[] {
  const w = Math.max(2, Math.min(12, Math.round(weeks)));
  return Array.from({ length: w }, (_, i) => {
    const last = i === w - 1;
    const rung = RUNGS[Math.min(RUNGS.length - 1, Math.floor((i / w) * RUNGS.length))];
    return { week: i + 1, text: last ? text : rung, done: false };
  });
}
export const newGoal = (text: string, weeks: number, now = Date.now()): Goal => ({ id: `goal-${now}`, text: text.trim().slice(0, 140), createdAt: now, weeks, active: true, milestones: milestonesFor(text.trim(), weeks) });
export const MAX_ACTIVE_GOALS = 2;
/** The milestone this week sits at, counted from when the goal was set. */
export const currentMilestone = (g: Goal, now = Date.now()): Milestone | null => {
  const week = Math.min(g.milestones.length, Math.floor((now - g.createdAt) / (7 * 86400000)) + 1);
  return g.milestones.find((m) => m.week >= week && !m.done) ?? g.milestones.find((m) => !m.done) ?? null;
};

export type NoteKind = 'engine' | 'claude' | 'homework' | 'week';
export interface NoteEntry {
  id: string;
  at: number;
  kind: NoteKind;
  title: string;
  body: string;
  /** Exercise ids from a Claude NOTE, shown as a list. */
  assign?: string[];
  /** Homework only. */
  launch?: { chunkId: string; key: string; tempo: number; speedPct: number };
  done?: boolean;
}

export interface Homework { text: string; launch: NonNullable<NoteEntry['launch']>; type: InterventionType | null }

/** A7.6: one sentence and one exercise. From the top open tendency, with what works for him; else a gentle default. */
export function homeworkFor(top: Tendency | null, ivs: Intervention[], fallback: { chunkId: string; key: string; tempo: number; chunkName: string }): Homework {
  if (top && top.scope.refId.startsWith('chunk:') && top.scope.key) {
    const type = bestFor(ivs, top.metric) ?? 'slow-down';
    const pct = type === 'slow-down' ? 70 : 80;
    return {
      text: `Tomorrow, two minutes on ${top.text.toLowerCase()}, using ${INTERVENTION_WORD[type]}.`,
      launch: { chunkId: top.scope.refId.slice(6), key: top.scope.key, tempo: fallback.tempo, speedPct: pct }, type,
    };
  }
  return { text: `Play ${fallback.chunkName} once more tomorrow, with the band, and listen only to the first beat of each bar.`, launch: { chunkId: fallback.chunkId, key: fallback.key, tempo: fallback.tempo, speedPct: 90 }, type: null };
}

export const daysAway = (lastDay: string | undefined, today: string): number =>
  lastDay ? Math.floor((Date.parse(today) - Date.parse(lastDay)) / 86400000) : 0;
/** A7.5: 3 or more days away offers two minutes, and says nothing about the gap. */
export const needsReentry = (away: number) => away >= 3;
