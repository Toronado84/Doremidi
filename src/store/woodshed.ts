// Woodshed storage: mastery items, sessions, takes and error tallies.
import type { ErrorTag } from '../core/drills.ts';
import type { Change, MasteryItem, MasteryMap } from '../core/mastery.ts';
import type { Close, ItemResult, SessionPlan } from '../core/session.ts';
import { db } from './db.ts';

export interface SessionRecord {
  id: string;            // s20261217-0930
  date: string;          // YYYY-MM-DD, local
  startedAt: string;     // ISO
  unit: number;
  plannedMinutes: number;
  playedMs: number;
  plan: SessionPlan;
  results: ItemResult[];
  changes: (Change & { title: string })[];
  close: Close;
  finished: boolean;
}

export async function loadMastery(): Promise<MasteryMap> {
  const rows = (await (await db()).getAll('mastery')) as MasteryItem[];
  return new Map(rows.map((r) => [r.id, r]));
}

export async function saveMastery(items: MasteryItem[]): Promise<void> {
  const tx = (await db()).transaction('mastery', 'readwrite');
  await Promise.all([...items.map((i) => tx.store.put(i)), tx.done]);
}

export async function saveSession(s: SessionRecord): Promise<void> {
  await (await db()).put('sessions', s);
}

export async function listSessions(): Promise<SessionRecord[]> {
  const rows = (await (await db()).getAll('sessions')) as SessionRecord[];
  return rows.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export async function addErrors(counts: Partial<Record<ErrorTag, number>>, date: string): Promise<void> {
  const tx = (await db()).transaction('errors', 'readwrite');
  for (const [tag, n] of Object.entries(counts)) {
    const row = ((await tx.store.get(tag)) as { tag: string; count: number; last: string } | undefined) ?? { tag, count: 0, last: date };
    row.count += n as number;
    row.last = date;
    await tx.store.put(row);
  }
  await tx.done;
}
