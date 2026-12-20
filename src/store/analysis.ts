// Analyses live in the `findings` store, one row per take (kept for good: the raw events may expire,
// the analysis never does). History for a loop is every earlier analysis with the same reference.
import { db } from './db.ts';
import { app } from '../app.ts';
import { analyseTake } from '../core/teacher/analyse.ts';
import type { Analysis } from '../core/teacher/types.ts';
import type { Take } from '../core/capture/recorder.ts';
import { buildGraph, usedIn } from '../core/graph.ts';
import { getTake } from './takes.ts';
import { fixabilityFor, refreshStudent } from './student.ts';

type Row = Analysis & { id: string };

export async function getAnalysis(takeId: string): Promise<Analysis | null> {
  const r = (await (await db()).get('findings', takeId)) as Row | undefined;
  return r ?? null;
}

export async function historyFor(refId: string | undefined, before: number, exceptId?: string): Promise<Analysis[]> {
  if (!refId) return [];
  const rows = (await (await db()).getAll('findings')) as Row[];
  return rows.filter((r) => r.refId === refId && r.startedAt < before && r.takeId !== exceptId).sort((a, b) => a.startedAt - b.startedAt);
}

export const leverageFor = (refId?: string): number => {
  if (!refId?.startsWith('chunk:')) return 0.5;
  const n = usedIn(buildGraph(), refId).length;
  return Math.min(1, 0.3 + n * 0.2);
};

/** Analyse a take against its history and keep the result. Safe to call again: it replaces the row. */
export async function analyseAndStore(take: Take): Promise<Analysis> {
  const history = await historyFor(take.refId, take.startedAt, take.id);
  const a = analyseTake(take, { floorMs: app.settings.timing?.floorMs, handSplit: app.settings.handSplit, history, leverage: leverageFor(take.refId), fixability: await fixabilityFor() });
  await (await db()).put('findings', { ...a, id: take.id });
  try { await refreshStudent(); } catch { /* the model is derived; the next take rebuilds it */ }
  return a;
}

/** Everything the debrief needs, analysing now if this take has not been (a recovered take, say). */
export async function loadDebriefInputs(takeId: string): Promise<{ take: Take; analysis: Analysis; history: Analysis[] } | null> {
  const take = await getTake(takeId);
  if (!take) return null;
  let analysis = await getAnalysis(takeId);
  if (!analysis && take.events.length) analysis = await analyseAndStore(take);
  if (!analysis) return null;
  return { take, analysis, history: await historyFor(take.refId, take.startedAt, take.id) };
}

export async function deleteAnalysis(takeId: string): Promise<void> {
  await (await db()).delete('findings', takeId);
}

/** Alex's own words, saved with the take (A6.4). */
export async function saveSelfReport(takeId: string, entry: { q: string; a: string }): Promise<void> {
  const d = await db();
  const row = await d.get('takes', takeId);
  if (!row) return;
  await d.put('takes', { ...row, selfReport: [...(row.selfReport ?? []).filter((x: { q: string }) => x.q !== entry.q), entry] });
}

/** Aim chosen after the fact is not allowed: the aim is set before a take. */
export async function allSelfReportPairs(): Promise<{ felt: string; offMs: number | null }[]> {
  const d = await db();
  const takes = (await d.getAll('takes')) as (Take & { selfReport?: { q: string; a: string }[] })[];
  const out: { felt: string; offMs: number | null }[] = [];
  for (const t of takes) for (const r of t.selfReport ?? []) {
    const m = r.q.match(/^felt:(\d+)$/);
    if (!m) continue;
    const a = (await d.get('findings', t.id)) as Row | undefined;
    out.push({ felt: r.a, offMs: a?.bars.find((b) => b.bar === +m[1])?.offMs ?? null });
  }
  return out;
}
