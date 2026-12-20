// A7.3 Learning profile. Every number is hedged by its minimum and says so when it has not got there. Pure.
import type { Analysis } from './types.ts';
import { byType, INTERVENTION_WORD, type Intervention, type TypeStats } from './ledger.ts';
import { median, stat } from './stats.ts';

export const MIN_SESSIONS = 8;
const dayKey = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const hourOf = (ms: number) => new Date(ms).getHours();

export interface Profile {
  sessions: number;
  takes: number;
  /** The speed step (percentage points) he usually manages without the timing slipping, once seen 3 times. */
  ladder: { step: number; n: number } | null;
  /** Minutes into a session after which timing slips, after 8 sessions. */
  length: { after: number | null; sessions: number } | null;
  timeOfDay: { best: 'morning' | 'afternoon' | 'evening' | null; sessions: number } | null;
  drills: TypeStats[];
  perception: { pairs: number; matched: number } | null;
  lines: string[];
}

export function buildProfile(analyses: Analysis[], ivs: Intervention[], perception?: { pairs: number; matched: number }): Profile {
  const as = [...analyses].filter((a) => a.metrics.offAbs !== null).sort((a, b) => a.startedAt - b.startedAt);
  const days = new Map<string, Analysis[]>();
  for (const a of as) days.set(dayKey(a.startedAt), [...(days.get(dayKey(a.startedAt)) ?? []), a]);
  const sessions = days.size;

  // Tempo-step ladder: a rise in speed on the same loop, same day, that kept the timing within 10%.
  const steps: number[] = [];
  for (const d of days.values()) for (let i = 1; i < d.length; i++) {
    const p = d[i - 1], c = d[i];
    if (p.refId && p.refId === c.refId && p.speedPct !== undefined && c.speedPct !== undefined && c.speedPct > p.speedPct && (c.metrics.offAbs ?? 99) <= (p.metrics.offAbs ?? 0) * 1.1 + 1) steps.push(c.speedPct - p.speedPct);
  }
  const ladder = steps.length >= 3 ? { step: Math.round(median(steps)), n: steps.length } : null;

  // Session length: timing in the first twelve minutes of a day against later.
  let length: Profile['length'] = null;
  if (sessions >= MIN_SESSIONS) {
    const early: number[] = [], late: number[] = [];
    for (const d of days.values()) for (const a of d) ((a.startedAt - d[0].startedAt) / 60000 < 12 ? early : late).push(a.metrics.offAbs!);
    const slips = early.length >= 5 && late.length >= 5 && stat(late).mean > stat(early).mean * 1.15 + 2;
    length = { after: slips ? 12 : null, sessions };
  }

  // Time of day, only with eight sessions and three in each bucket compared.
  let timeOfDay: Profile['timeOfDay'] = null;
  if (sessions >= MIN_SESSIONS) {
    const b: Record<string, number[]> = { morning: [], afternoon: [], evening: [] };
    const count: Record<string, number> = { morning: 0, afternoon: 0, evening: 0 };
    for (const d of days.values()) {
      const k = hourOf(d[0].startedAt) < 12 ? 'morning' : hourOf(d[0].startedAt) < 17 ? 'afternoon' : 'evening';
      count[k]++; b[k].push(...d.map((a) => a.metrics.offAbs!));
    }
    const ok = Object.keys(b).filter((k) => count[k] >= 3);
    let best = null as 'morning' | 'afternoon' | 'evening' | null;
    if (ok.length >= 2) {
      const ranked = ok.map((k) => ({ k, m: stat(b[k]).mean })).sort((x, y) => x.m - y.m);
      if (ranked[1].m > ranked[0].m * 1.15) best = ranked[0].k as 'morning' | 'afternoon' | 'evening';
    }
    timeOfDay = { best, sessions };
  }

  const drills = byType(ivs);
  const lines: string[] = [];
  lines.push(ladder ? `You usually take a ${ladder.step}-point speed step without the timing slipping (seen ${ladder.n} times).` : 'Tempo steps: not enough speed-ups yet to say what suits you.');
  lines.push(length ? (length.after ? `Your timing tends to slip after about ${length.after} minutes. Shorter blocks may suit you.` : 'No drop in timing within a session so far.') : `Session length: needs ${MIN_SESSIONS} sessions; you have ${sessions}.`);
  lines.push(timeOfDay ? (timeOfDay.best ? `Your timing is steadier in the ${timeOfDay.best}.` : 'No clear time-of-day effect so far.') : `Time of day: needs ${MIN_SESSIONS} sessions; you have ${sessions}.`);
  const works = drills.filter((d) => d.works);
  lines.push(works.length ? `Works for you: ${works.map((d) => INTERVENTION_WORD[d.type]).join(', ')}.` : drills.length ? 'Nothing has earned "works for you" yet. It takes three good trials.' : 'No tries measured yet.');
  if (perception && perception.pairs >= 5) lines.push(`Your sense of time matched the numbers in ${perception.matched} of ${perception.pairs} takes.`);
  return { sessions, takes: as.length, ladder, length, timeOfDay, drills, perception: perception && perception.pairs >= 5 ? perception : null, lines };
}
