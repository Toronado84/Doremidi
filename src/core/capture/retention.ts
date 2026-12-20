// Raw-event retention (spec M8): keep raw events for 90 days or the last 200 takes,
// whichever is longer, with a 40 MB cap on raw events in total (oldest go first).
// Summaries and the note ledger are never touched. Pure.

export const RETAIN_DAYS = 90;
export const RETAIN_TAKES = 200;
export const RAW_CAP_BYTES = 40 * 1024 * 1024;

export interface RawMeta { id: string; startedAt: number; rawBytes: number }

/** Ids whose raw events should be dropped now. `metas` need not be sorted. */
export function planRetention(metas: RawMeta[], now: number, cap = RAW_CAP_BYTES, days = RETAIN_DAYS, keep = RETAIN_TAKES): string[] {
  const withRaw = metas.filter((m) => m.rawBytes > 0).sort((a, b) => b.startedAt - a.startedAt); // newest first
  const cutoff = now - days * 86_400_000;
  const drop = new Set<string>();
  withRaw.forEach((m, i) => { if (i >= keep && m.startedAt < cutoff) drop.add(m.id); });
  let total = withRaw.filter((m) => !drop.has(m.id)).reduce((s, m) => s + m.rawBytes, 0);
  for (let i = withRaw.length - 1; i >= 0 && total > cap; i--) {
    const m = withRaw[i];
    if (drop.has(m.id)) continue;
    drop.add(m.id);
    total -= m.rawBytes;
  }
  return [...drop];
}
