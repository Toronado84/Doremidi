// M6 Note ledger views: where he plays, how hard, and where he errs. Register findings are hedged. Pure.
import type { LedgerRow } from '../capture/summary.ts';

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (p: number) => `${NOTE_NAMES[p % 12]}${Math.floor(p / 12) - 1}`;
export const MIN_ONSETS = 60;

export interface Cell { pitch: number; share: number; vel: number | null; errRate: number; onsets: number }
export function cells(rows: LedgerRow[]): Cell[] {
  const max = Math.max(1, ...rows.map((r) => r.onsets));
  return rows.map((r) => ({ pitch: r.pitch, share: r.onsets / max, vel: r.onsets ? r.velMean : null, errRate: r.onsets ? r.errors / r.onsets : 0, onsets: r.onsets })).filter((c) => c.onsets > 0);
}

/** Findings in words. Nothing is said under 60 notes; each line carries what it rests on. */
export function registerFindings(rows: LedgerRow[], split = 60): string[] {
  const total = rows.reduce((a, r) => a + r.onsets, 0);
  if (total < MIN_ONSETS) return [`Not enough notes yet (${total}); the keyboard needs ${MIN_ONSETS} before the teacher says anything about your range.`];
  const out: string[] = [];
  const span = (filter: (r: LedgerRow) => boolean) => {
    const rs = rows.filter(filter).filter((r) => r.onsets > 0).sort((a, b) => a.pitch - b.pitch);
    const n = rs.reduce((a, r) => a + r.onsets, 0);
    if (n < 20) return null;
    // The middle 80% of the notes played.
    let acc = 0, lo = rs[0].pitch, hi = rs[rs.length - 1].pitch;
    for (const r of rs) { acc += r.onsets; if (acc >= n * 0.1) { lo = r.pitch; break; } }
    acc = 0;
    for (const r of [...rs].reverse()) { acc += r.onsets; if (acc >= n * 0.1) { hi = r.pitch; break; } }
    return { lo, hi, n };
  };
  const rh = span((r) => r.pitch >= split), lh = span((r) => r.pitch < split);
  if (rh) out.push(`Your right hand lives between ${noteName(rh.lo)} and ${noteName(rh.hi)} (${rh.n} notes).`);
  if (lh) out.push(`Your left hand lives between ${noteName(lh.lo)} and ${noteName(lh.hi)} (${lh.n} notes).`);
  const errs = rows.filter((r) => r.errors >= 3 && r.errors / Math.max(1, r.onsets) >= 0.15).sort((a, b) => b.errors - a.errors).slice(0, 3);
  if (errs.length) out.push(`Most slips land on ${errs.map((r) => noteName(r.pitch)).join(', ')}.`);
  const sd = rows.filter((r) => r.onsets >= 8);
  if (sd.length >= 6) {
    const soft = [...sd].sort((a, b) => a.velMean - b.velMean)[0];
    const loud = [...sd].sort((a, b) => b.velMean - a.velMean)[0];
    if (loud.velMean - soft.velMean >= 20) out.push(`You play ${noteName(soft.pitch)} softest (about ${Math.round(soft.velMean)}) and ${noteName(loud.pitch)} hardest (about ${Math.round(loud.velMean)}).`);
  }
  return out;
}
