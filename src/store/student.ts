// The student model in storage (Stage 6): tendencies, the intervention ledger, goals and the notebook.
// Tendencies are derived from the kept analyses every time a take closes, so they can never drift from them.
import { db } from './db.ts';
import type { Analysis } from '../core/teacher/types.ts';
import { buildTendencies, type Tendency } from '../core/teacher/tendencies.ts';
import { fixability, settle, type Intervention, type InterventionType } from '../core/teacher/ledger.ts';
import { buildProfile, type Profile } from '../core/teacher/profile.ts';
import { MAX_ACTIVE_GOALS, newGoal, type Goal, type NoteEntry } from '../core/student.ts';
import { perceptionCheck } from '../core/teacher/debrief.ts';
import { allSelfReportPairs } from './analysis.ts';
import type { NoteBlock } from '../core/blocks.ts';

export const allAnalyses = async (): Promise<Analysis[]> => (await (await db()).getAll('findings')) as Analysis[];
export const listTendencies = async (): Promise<Tendency[]> => (await (await db()).getAll('tendencies')) as Tendency[];
export const listInterventions = async (): Promise<Intervention[]> => (await (await db()).getAll('interventions')) as Intervention[];
export const listNotebook = async (): Promise<NoteEntry[]> => ((await (await db()).getAll('notebook')) as NoteEntry[]).sort((a, b) => b.at - a.at);
export const listGoals = async (): Promise<Goal[]> => (await (await db()).getAll('goals')) as Goal[];
export const activeGoal = async (): Promise<Goal | null> => (await listGoals()).filter((g) => g.active).sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;

const STATUS_LINE: Record<string, (t: Tendency) => string> = {
  open: (t) => (t.regressed ? `${t.text} has come back. Worth another look.` : `Noticed over ${t.n} takes: ${t.text}.`),
  improving: (t) => `${t.text} is getting better.`,
  resolved: (t) => `${t.text} looks resolved. I will check again in 3 days.`,
};

/** Recompute tendencies and ledger effects from the analyses; write a notebook line when a status changes. */
export async function refreshStudent(): Promise<void> {
  const d = await db();
  const analyses = await allAnalyses();
  const prev = new Map((await listTendencies()).map((t) => [t.id, t]));
  const next = buildTendencies(analyses);
  const tx = d.transaction(['tendencies', 'interventions', 'notebook'], 'readwrite');
  const keep = new Set(next.map((t) => t.id));
  for (const id of prev.keys()) if (!keep.has(id)) await tx.objectStore('tendencies').delete(id);
  for (const t of next) {
    await tx.objectStore('tendencies').put(t);
    const was = prev.get(t.id);
    const label = `${t.status}${t.regressed ? '+r' : ''}`;
    if (!was || was.status !== t.status || was.regressed !== t.regressed) {
      await tx.objectStore('notebook').put({ id: `eng|${t.id}|${label}|${t.firstSeen}|${t.resolvedAt ?? 0}`, at: t.lastSeen, kind: 'engine', title: t.status === 'resolved' ? 'Resolved' : t.status === 'improving' ? 'Improving' : t.regressed ? 'Back again' : 'Noticed', body: STATUS_LINE[t.status](t) } satisfies NoteEntry);
    }
  }
  for (const iv of settle(await listInterventions(), analyses)) await tx.objectStore('interventions').put(iv);
  await tx.done;
}

/** A Try started (A7.2). The tendency id is derived, so this works before the tendency exists. */
export async function logIntervention(tendencyId: string, type: InterventionType, refId: string, metric: string): Promise<void> {
  const startedAt = Date.now();
  await (await db()).put('interventions', { id: `iv-${startedAt}`, tendencyId, type, startedAt, refId, metric } satisfies Intervention);
}

export async function loadProfile(): Promise<Profile> {
  const pairs = await allSelfReportPairs();
  const p = perceptionCheck(pairs, 0);
  return buildProfile(await allAnalyses(), await listInterventions(), { pairs: p.pairs, matched: p.matched });
}

export async function saveGoal(text: string, weeks: number): Promise<Goal | null> {
  if (!text.trim()) return null;
  const d = await db();
  const active = (await listGoals()).filter((g) => g.active).sort((a, b) => a.createdAt - b.createdAt);
  // At most two active: the oldest is set down quietly, never deleted.
  while (active.length >= MAX_ACTIVE_GOALS) { const g = active.shift()!; await d.put('goals', { ...g, active: false }); }
  const g = newGoal(text, weeks);
  await d.put('goals', g);
  return g;
}
export async function setMilestone(goalId: string, week: number, done: boolean): Promise<void> {
  const d = await db();
  const g = (await d.get('goals', goalId)) as Goal | undefined;
  if (g) await d.put('goals', { ...g, milestones: g.milestones.map((m) => (m.week === week ? { ...m, done } : m)) });
}
export async function endGoal(goalId: string): Promise<void> {
  const d = await db();
  const g = (await d.get('goals', goalId)) as Goal | undefined;
  if (g) await d.put('goals', { ...g, active: false });
}

/** A NOTE from Claude, kept once Alex confirms. A goal in the note becomes his goal only if he has none. */
export async function addClaudeNote(n: NoteBlock): Promise<void> {
  const at = Date.now();
  await (await db()).put('notebook', { id: `note-${at}`, at, kind: 'claude', title: n.title, body: n.body, assign: n.assign } satisfies NoteEntry);
  if (n.goal && !(await activeGoal())) await saveGoal(n.goal, 6);
}
export async function addNotebook(e: NoteEntry): Promise<void> { await (await db()).put('notebook', e); }
export async function markDone(id: string, done = true): Promise<void> {
  const d = await db();
  const e = (await d.get('notebook', id)) as NoteEntry | undefined;
  if (e) await d.put('notebook', { ...e, done });
}
export async function openHomework(): Promise<NoteEntry | null> {
  return (await listNotebook()).find((e) => e.kind === 'homework' && !e.done) ?? null;
}

/** The lookup A5.6 reads: 0.5 where the ledger has nothing, else how well earlier tries moved that metric. */
export async function fixabilityFor(): Promise<(metric: string) => number> {
  const ivs = await listInterventions();
  return (metric) => fixability(ivs, metric);
}
