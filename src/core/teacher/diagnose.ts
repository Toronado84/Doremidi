// A5.5 Five kinds of problem, plus plateau; A5.6 priority. Pure.
import type { Onset } from './align.ts';
import { T } from './thresholds.ts';
import { clip, stat } from './stats.ts';
import type { Analysis, Finding, ProblemType } from './types.ts';

export interface DiagContext {
  onsets: Onset[] | null;
  /** Bars (1-based) that follow a hesitation. */
  hesitationBars: number[];
  speedPct?: number;
  history: Analysis[];
  /** Overall share of strong-beat right-hand notes that were wrong; null when not judged. */
  wrongShare: number | null;
}

const base = (id: string) => id.split('@')[0];

/**
 * Tiredness: the error rises steadily across the take (each quarter worse than the last), not a step.
 * `effect` is the last quarter against the first, in standard deviations.
 */
function fatigueEffect(onsets: Onset[] | null): { effect: number; n: number } | null {
  if (!onsets) return null;
  const on = onsets.filter((o) => o.onBeat);
  if (on.length < 4 * T.MIN_GROUP) return null;
  const q = Math.floor(on.length / 4);
  const parts = [0, 1, 2, 3].map((i) => stat(on.slice(i * q, i === 3 ? on.length : (i + 1) * q).map((o) => Math.abs(o.offsetMs))));
  for (let i = 1; i < 4; i++) if (parts[i].mean < parts[i - 1].mean + 2) return { effect: 0, n: q };
  const sp = Math.max(4, Math.sqrt((parts[0].sd ** 2 + parts[3].sd ** 2) / 2));
  return { effect: (parts[3].mean - parts[0].mean) / sp, n: q };
}

export function classify(f: Finding, ctx: DiagContext): ProblemType {
  const m = base(f.id);
  if (m === 'pitch.wrong' || m === 'guide.land' || m === 'pitch.missed') {
    if (f.repeat && f.repeat >= 2) return 'knowledge';
    // Wrong at a slow tempo is knowledge; wrong only at speed is coordination.
    if (ctx.speedPct !== undefined && ctx.speedPct <= 80) return 'knowledge';
    f.probe = true;
    return ctx.speedPct !== undefined && ctx.speedPct >= 90 ? 'coordination' : 'knowledge';
  }
  if (m === 'lowMud' || m === 'voiceLeading') return 'knowledge';
  if (m === 'hesitation') return 'reading';
  if (m === 'chord.handSync') return 'coordination';
  if (m === 'offset.mean') {
    const fe = fatigueEffect(ctx.onsets);
    if (f.when?.feature === 'leapL' || f.when?.feature === 'leapR' || f.when?.feature === 'handL' || f.when?.feature === 'handR') return 'coordination';
    if (f.when?.feature === 'change') return 'reading';
    if (f.scope.bars && ctx.hesitationBars.some((b) => f.scope.bars![0] <= b + 1 && b + 1 <= f.scope.bars![1]) && (ctx.wrongShare ?? 0) < 0.2) return 'reading';
    if (fe && fe.effect >= T.CONTRAST_EFFECT) return 'attention';
    // Lateness that grows with tempo: earlier takes at a lower speed were steadier.
    const lower = ctx.history.filter((h) => h.refId === undefined ? false : h.speedPct !== undefined && ctx.speedPct !== undefined && h.speedPct < ctx.speedPct - 5 && h.metrics.offAbs !== null);
    if (lower.length >= 2 && f.metric === 'offset.mean' && lower.every((h) => (h.metrics.offAbs ?? 99) < Math.abs(f.value) - 8)) return 'coordination';
    return 'feel';
  }
  return 'feel';
}

/** 5 or more takes on this with no improvement (A5.5). The value series includes this take. */
export function isPlateau(f: Finding, history: Analysis[]): boolean {
  const key = base(f.id);
  const series: number[] = [];
  for (const h of history) {
    const hf = h.findings.find((x) => base(x.id) === key && x.kind === 'issue');
    if (!hf) return false;
    series.push(Math.abs(hf.value));
  }
  series.push(Math.abs(f.value));
  if (series.length < T.PLATEAU_TAKES) return false;
  const last = series.slice(-T.PLATEAU_TAKES);
  const first = last[0];
  return Math.min(...last.slice(1)) >= first * 0.9;
}

export interface PriorityInputs { leverage: number; fixability: number; persistence: number }

/** priority = severity x leverage x persistence x (0.5 + fixability), each 0 to 1. */
export function priorityOf(f: Finding, p: PriorityInputs): number {
  const severity = clip(f.effect / T.EFFECT_FOR_FULL_SEVERITY);
  return severity * clip(p.leverage) * clip(p.persistence) * (0.5 + clip(p.fixability));
}

/** Share of recent takes on the same reference that showed this finding; this take counts as one. */
export function persistence(f: Finding, history: Analysis[]): number {
  const recent = history.slice(-T.PERSISTENCE_TAKES);
  const hits = recent.filter((h) => h.findings.some((x) => base(x.id) === base(f.id) && x.kind === 'issue')).length;
  return (hits + 1) / (recent.length + 1);
}
