// A7.2 Intervention ledger. When a Try starts, it is logged against a tendency. After two or more later
// takes of the same loop, its effect is the change in the target metric over the pooled spread.
// "Works for you" is effect >= 0.5 in at least 3 trials. Pure.
import type { Analysis } from './types.ts';
import { clip, stat } from './stats.ts';
import { metricValue } from './tendencies.ts';

export type InterventionType = 'slow-down' | 'hands-separate' | 'isolate-bars' | 'rhythm-only' | 'smaller-chunk' | 'sing-it' | 'accent-drill' | 'reverse-order' | 'play-with-band' | 'probe';
export const INTERVENTION_WORD: Record<InterventionType, string> = {
  'slow-down': 'slowing down', 'hands-separate': 'hands separate', 'isolate-bars': 'isolating the bars', 'rhythm-only': 'rhythm first', 'smaller-chunk': 'a smaller chunk',
  'sing-it': 'saying it aloud', 'accent-drill': 'accent drills', 'reverse-order': 'reverse order', 'play-with-band': 'playing with the band', probe: 'a short probe',
};
/** The exercise types the debrief proposes, as ledger types. Null for ones that are not interventions. */
export const EXERCISE_TO_TYPE: Record<string, InterventionType | null> = {
  'change-method': 'slow-down', probe: 'probe', 'hands-separate': 'hands-separate', decompose: 'smaller-chunk', 'look-ahead': 'sing-it',
  accent: 'accent-drill', pedal: 'isolate-bars', 'block-chords': 'smaller-chunk', 'rhythm-first': 'rhythm-only', faster: null, break: null,
};

export interface Intervention {
  id: string;
  tendencyId: string;
  type: InterventionType;
  startedAt: number;
  refId: string;
  metric: string;
  /** Filled in once two later takes exist. Positive means the metric fell. */
  effect?: number;
  after?: number;
}

export const EFFECT_WORKS = 0.5;
export const TRIALS_WORKS = 3;
export const MIN_AFTER = 2;

/** (before - after) / pooled spread, over takes of the same loop. Null until there are two later takes and one earlier. */
export function effectOf(iv: Intervention, analyses: Analysis[]): { effect: number; after: number } | null {
  const same = analyses.filter((a) => a.refId === iv.refId).sort((a, b) => a.startedAt - b.startedAt);
  const before = same.filter((a) => a.startedAt < iv.startedAt).slice(-5).map((a) => metricValue(a, iv.metric));
  const after = same.filter((a) => a.startedAt >= iv.startedAt).slice(0, 4).map((a) => metricValue(a, iv.metric));
  if (after.length < MIN_AFTER || before.length < 1) return null;
  const sb = stat(before), sa = stat(after);
  const pooled = Math.sqrt(((Math.max(0, sb.n - 1) * sb.sd ** 2) + (Math.max(0, sa.n - 1) * sa.sd ** 2)) / Math.max(1, sb.n + sa.n - 2));
  // A floor so a run of identical values cannot make a tiny change look huge.
  const spread = Math.max(pooled, 0.1 * Math.abs(sb.mean), 1e-6);
  return { effect: Math.round(((sb.mean - sa.mean) / spread) * 100) / 100, after: after.length };
}

/** Recompute every effect. Returns new rows only where something changed. */
export function settle(ivs: Intervention[], analyses: Analysis[]): Intervention[] {
  const changed: Intervention[] = [];
  for (const iv of ivs) {
    const r = effectOf(iv, analyses);
    if (!r) continue;
    if (iv.effect !== r.effect || iv.after !== r.after) changed.push({ ...iv, effect: r.effect, after: r.after });
  }
  return changed;
}

export interface TypeStats { type: InterventionType; trials: number; good: number; mean: number; works: boolean }
export function byType(ivs: Intervention[]): TypeStats[] {
  const m = new Map<InterventionType, number[]>();
  for (const iv of ivs) if (iv.effect !== undefined) m.set(iv.type, [...(m.get(iv.type) ?? []), iv.effect]);
  return [...m].map(([type, es]) => {
    const good = es.filter((e) => e >= EFFECT_WORKS).length;
    return { type, trials: es.length, good, mean: Math.round(stat(es).mean * 100) / 100, works: good >= TRIALS_WORKS };
  }).sort((a, b) => Number(b.works) - Number(a.works) || b.mean - a.mean);
}

/** The intervention that works for him, optionally for one metric; null when nothing has earned it yet. */
export function bestFor(ivs: Intervention[], metric?: string): InterventionType | null {
  const pool = metric ? ivs.filter((i) => i.metric === metric) : ivs;
  const w = byType(pool).find((t) => t.works);
  return w?.type ?? null;
}

/** A5.6 fixability: 0.5 when unknown; higher when earlier tries on this metric moved it. */
export function fixability(ivs: Intervention[], metric: string): number {
  const es = ivs.filter((i) => i.metric === metric && i.effect !== undefined).map((i) => i.effect!);
  if (!es.length) return 0.5;
  return clip(0.5 + 0.25 * stat(es).mean, 0.1, 1);
}
