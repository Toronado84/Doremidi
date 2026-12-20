// A7.1 Tendencies: what keeps showing up across takes of the same loop. Pure.
// A tendency needs 3 takes showing it. "Resolved" needs 3 consecutive takes without it.
// A resolved one is probed again after 3, then 10, then 30 days; if it comes back, it is open again.
import type { Analysis } from './types.ts';
import { median, slope, stat } from './stats.ts';

export type TendencyStatus = 'open' | 'improving' | 'resolved';
export interface Tendency {
  id: string;
  text: string;
  metric: string;
  scope: { refId: string; key?: string };
  /** Median of the recent values, in `unit`. */
  stat: number;
  unit: string;
  /** Takes that showed it. */
  n: number;
  firstSeen: number;
  lastSeen: number;
  trend: 'better' | 'worse' | 'flat';
  status: TendencyStatus;
  confidence: 'low' | 'medium' | 'high';
  resolvedAt?: number;
  /** Retention probes already passed (0 to 3). */
  probeStep: number;
  /** Came back after being resolved at least once. */
  regressed: boolean;
}

export const MIN_TAKES = 3;
export const RESOLVE_RUN = 3;
export const PROBE_DAYS = [3, 10, 30];
const DAY = 86400000;

export const baseMetric = (id: string) => id.split('@')[0];
export const tendencyId = (refId: string, metric: string) => `${refId}|${baseMetric(metric)}`;

/** Findings that are worth a tendency: things to fix, not baselines. */
const present = (a: Analysis, metric: string) => a.findings.some((f) => f.kind === 'issue' && baseMetric(f.id) === metric);

/** The size of this metric in one take, 0 when it was not a problem. Used for trends and for ledger effects. */
export function metricValue(a: Analysis, metric: string): number {
  if (metric.startsWith('offset.')) return a.metrics.offAbs ?? 0;
  if (metric === 'pitch.wrong') return a.metrics.wrongKeys.length;
  if (metric === 'guide.land') return a.metrics.guideShare === null ? 0 : 1 - a.metrics.guideShare;
  const f = a.findings.find((x) => x.kind === 'issue' && baseMetric(x.id) === metric);
  return f ? Math.abs(f.value) : 0;
}

const WORDS: Record<string, string> = {
  'offset.mean': 'Timing', 'offset.steady': 'Steadiness', 'pitch.wrong': 'Wrong notes', 'pitch.missed': 'Missed notes', 'guide.land': 'Landing the guide tones',
  'vel.range': 'Dynamics', 'vel.evenness': 'Even touch', 'chord.spread': 'Chords that roll', 'chord.handSync': 'Hands together', lowMud: 'Low voicings',
  voiceLeading: 'Voice leading', 'pedal.blur': 'Pedal blur', drift: 'Tempo drift', hesitation: 'Hesitations',
  'improv.ct': 'Chord tones on the strong beats', 'improv.guide': 'Starting on 3rds and 7ths', 'improv.start': 'Phrases that all start on beat 1', 'improv.space': 'Space in the line', 'improv.outside': 'Notes outside the scale', 'improv.vocab': 'Rhythm variety', 'improv.rut': 'Repeating the same shape', 'improv.form': 'Keeping the form',
};
export const metricWord = (metric: string) => WORDS[baseMetric(metric)] ?? baseMetric(metric);

export function tendencyText(metric: string, refId: string, direction?: string, when?: string): string {
  const where = refId.startsWith('chunk:') ? ` in ${refId.slice(6).replace(/-/g, ' ')}` : '';
  const dir = metric === 'offset.mean' && direction ? ` (${direction === 'early' ? 'ahead of' : 'behind'} the beat)` : '';
  return `${metricWord(metric)}${where}${dir}${when ? `, ${when}` : ''}`;
}

export function buildTendencies(analyses: Analysis[]): Tendency[] {
  const byRef = new Map<string, Analysis[]>();
  for (const a of analyses) if (a.refId) byRef.set(a.refId, [...(byRef.get(a.refId) ?? []), a]);
  const out: Tendency[] = [];
  for (const [refId, list] of byRef) {
    list.sort((a, b) => a.startedAt - b.startedAt);
    const metrics = new Set<string>();
    for (const a of list) for (const f of a.findings) if (f.kind === 'issue') metrics.add(baseMetric(f.id));
    for (const metric of metrics) {
      const hits = list.filter((a) => present(a, metric));
      if (hits.length < MIN_TAKES) continue;
      // Walk the takes in order: open until three clean takes in a row, then resolved until it returns.
      let resolved = false, run = 0, seen = 0, probeStep = 0, resolvedAt: number | undefined, regressed = false;
      for (const a of list) {
        const p = present(a, metric);
        if (p) seen++;
        if (resolved) {
          if (p) { resolved = false; regressed = true; run = 0; probeStep = 0; resolvedAt = undefined; }
          else if (probeStep < PROBE_DAYS.length && a.startedAt >= resolvedAt! + PROBE_DAYS[probeStep] * DAY) probeStep++;
        } else if (p) run = 0;
        else if (seen >= MIN_TAKES && ++run >= RESOLVE_RUN) { resolved = true; resolvedAt = a.startedAt; probeStep = 0; }
      }
      const last = hits[hits.length - 1];
      const recent = list.slice(-5).map((a) => metricValue(a, metric));
      const first = recent.slice(0, Math.ceil(recent.length / 2)), second = recent.slice(Math.floor(recent.length / 2));
      const mean = stat(recent).mean || 1e-9;
      const sl = slope(recent.map((_, i) => i), recent) / Math.abs(mean);
      const trend = sl < -0.08 && stat(second).mean < stat(first).mean ? 'better' : sl > 0.08 ? 'worse' : 'flat';
      const f = last.findings.find((x) => x.kind === 'issue' && baseMetric(x.id) === metric)!;
      const status: TendencyStatus = resolved ? 'resolved' : trend === 'better' ? 'improving' : 'open';
      out.push({
        id: tendencyId(refId, metric), text: tendencyText(metric, refId, f.direction), metric, scope: { refId, key: last.key },
        stat: Math.round(median(hits.slice(-5).map((a) => metricValue(a, metric))) * 100) / 100, unit: f.unit, n: hits.length,
        firstSeen: hits[0].startedAt, lastSeen: last.startedAt, trend, status,
        confidence: hits.length >= 8 ? 'high' : hits.length >= 5 ? 'medium' : 'low', resolvedAt, probeStep, regressed,
      });
    }
  }
  return out;
}

export const isOpen = (t: Tendency) => t.status !== 'resolved';
export const trendArrow = (t: Tendency) => (t.trend === 'better' ? '↓' : t.trend === 'worse' ? '↑' : '→');
export const trendWord = (t: Tendency) => (t.trend === 'better' ? 'getting better' : t.trend === 'worse' ? 'getting worse' : 'holding steady');

/** Resolved tendencies whose next retention probe is due, soonest first. */
export function dueProbes(ts: Tendency[], now: number): Tendency[] {
  return ts
    .filter((t) => t.status === 'resolved' && t.resolvedAt !== undefined && t.probeStep < PROBE_DAYS.length && now >= t.resolvedAt + PROBE_DAYS[t.probeStep] * DAY)
    .sort((a, b) => a.resolvedAt! + PROBE_DAYS[a.probeStep] * DAY - (b.resolvedAt! + PROBE_DAYS[b.probeStep] * DAY));
}
