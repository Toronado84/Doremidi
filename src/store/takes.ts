// Takes, raw events and the note ledger in IndexedDB (spec Part M).
import { db } from './db.ts';
import { recoverTake, type Take, type TakeSink } from '../core/capture/recorder.ts';
import { planRetention } from '../core/capture/retention.ts';
import { mergeLedger, type LedgerRow } from '../core/capture/summary.ts';
import type { Note } from '../core/teacher/notes.ts';

type Row = Omit<Take, 'events'>;

async function write(take: Take, notes: Note[] | null): Promise<void> {
  const d = await db();
  const tx = d.transaction(['takes', 'takeEvents', 'noteLedger'], 'readwrite');
  const { events, ...rest } = take;
  const row: Row = { ...rest, rawBytes: events.byteLength };
  await Promise.all([tx.objectStore('takes').put(row), tx.objectStore('takeEvents').put({ id: take.id, events })]);
  if (notes) {
    const ledger = tx.objectStore('noteLedger');
    const rows = new Map<number, LedgerRow>();
    for (const r of (await ledger.getAll()) as LedgerRow[]) rows.set(r.pitch, r);
    for (const r of mergeLedger(rows, notes, take.startedAt + take.durationMs)) await ledger.put(r);
  }
  await tx.done;
}

export const takeSink: TakeSink = {
  saveOpen: (t) => write(t, null),
  discard: (id) => deleteTake(id),
  async saveClosed(t, notes) {
    await write(t, notes);
    await enforceRetention();
  },
};

/** Close takes a crash left open, keeping everything flushed before it. */
export async function recoverOpenTakes(): Promise<number> {
  const d = await db();
  const rows = ((await d.getAll('takes')) as Row[]).filter((r) => r.status === 'open');
  for (const r of rows) {
    const ev = (await d.get('takeEvents', r.id)) as { events: Uint32Array } | undefined;
    const { take, notes } = recoverTake({ ...r, events: ev?.events ?? new Uint32Array(0) });
    await write(take, notes);
  }
  return rows.length;
}

export async function listTakes(): Promise<Row[]> {
  const rows = (await (await db()).getAll('takes')) as Row[];
  return rows.sort((a, b) => b.startedAt - a.startedAt);
}

export async function getTake(id: string): Promise<Take | null> {
  const d = await db();
  const row = (await d.get('takes', id)) as Row | undefined;
  if (!row) return null;
  const ev = (await d.get('takeEvents', id)) as { events: Uint32Array } | undefined;
  return { ...row, events: ev?.events ?? new Uint32Array(0) };
}

export async function deleteTake(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['takes', 'takeEvents', 'findings'], 'readwrite');
  await Promise.all([tx.objectStore('takes').delete(id), tx.objectStore('takeEvents').delete(id), tx.objectStore('findings').delete(id), tx.done]);
}

/** Drop raw events past retention; summaries and the ledger stay (M8). */
export async function enforceRetention(now = Date.now()): Promise<number> {
  const d = await db();
  const rows = (await d.getAll('takes')) as Row[];
  const ids = planRetention(rows.map((r) => ({ id: r.id, startedAt: r.startedAt, rawBytes: r.rawBytes ?? 0 })), now);
  if (!ids.length) return 0;
  const tx = d.transaction(['takes', 'takeEvents'], 'readwrite');
  for (const id of ids) {
    const row = (await tx.objectStore('takes').get(id)) as Row | undefined;
    if (row) await tx.objectStore('takes').put({ ...row, rawBytes: 0, rawEvicted: true });
    await tx.objectStore('takeEvents').delete(id);
  }
  await tx.done;
  return ids.length;
}

export async function usage(): Promise<{ takes: number; rawBytes: number; quota?: number; used?: number; persisted?: boolean }> {
  const rows = (await (await db()).getAll('takes')) as Row[];
  const out: Awaited<ReturnType<typeof usage>> = { takes: rows.length, rawBytes: rows.reduce((s, r) => s + (r.rawBytes ?? 0), 0) };
  try {
    const e = await navigator.storage?.estimate?.();
    out.quota = e?.quota; out.used = e?.usage;
    out.persisted = await navigator.storage?.persisted?.();
  } catch { /* not available */ }
  return out;
}

export async function loadLedger(): Promise<LedgerRow[]> {
  return (await (await db()).getAll('noteLedger')) as LedgerRow[];
}
