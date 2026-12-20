// SECOND-EAR-WEEK v1 (spec A9.2): the last seven days, app to Claude. At most 20,000 characters, trimmed by priority.
import type { Analysis } from './types.ts';
import type { Goal } from '../student.ts';
import type { Intervention } from './ledger.ts';
import type { Profile } from './profile.ts';
import { trendWord, type Tendency } from './tendencies.ts';
import { BLOCK_LIMIT } from './takeblock.ts';

const ymd = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export interface WeekInput {
  now: number;
  analyses: Analysis[];
  tendencies: Tendency[];
  interventions: Intervention[];
  profile: Profile;
  goal: Goal | null;
  set: string;
  /** Up to three. */
  questions: string[];
  /** Minutes played per day, from sessions. */
  minutes: number;
  sessions: number;
}

export function weekBlock(i: WeekInput): string {
  const since = i.now - 7 * 86400000;
  const takes = i.analyses.filter((a) => a.startedAt >= since);
  const body: Record<string, unknown> = {
    week: { from: ymd(since), to: ymd(i.now), sessions: i.sessions, minutes: Math.round(i.minutes), takes: takes.length },
    set: i.set,
    goal: i.goal ? { text: i.goal.text, milestone: i.goal.milestones.find((m) => !m.done)?.text ?? null } : null,
    tendencies: i.tendencies.filter((t) => t.status !== 'resolved').slice(0, 6).map((t) => ({ text: t.text, trend: trendWord(t), n: t.n, conf: t.confidence, stat: `${t.stat} ${t.unit}`, status: t.status })),
    resolved: i.tendencies.filter((t) => t.status === 'resolved').slice(0, 4).map((t) => t.text),
    tried: i.interventions.filter((v) => v.startedAt >= since).map((v) => ({ type: v.type, on: v.metric, effect: v.effect ?? null })),
    pieces: [],
    learning: { ladderStep: i.profile.ladder?.step ?? null, sessionsSeen: i.profile.sessions, works: i.profile.drills.filter((d) => d.works).map((d) => d.type), perception: i.profile.perception },
    takesList: takes.map((a) => ({ id: a.takeId, date: ymd(a.startedAt), ref: a.refId ?? null, off: a.metrics.offAbs, wrong: a.metrics.wrongKeys.length })),
    questions: i.questions.map((q) => q.trim().slice(0, 200)).filter(Boolean).slice(0, 3),
  };
  const render = () => `SECOND-EAR-WEEK v1\n${JSON.stringify(body)}`;
  let text = render();
  for (const step of [
    () => { body.takesList = (body.takesList as unknown[]).slice(0, 10); },
    () => { body.takesList = []; },
    () => { body.resolved = []; },
    () => { body.tendencies = (body.tendencies as unknown[]).slice(0, 3); },
  ]) { if (text.length <= BLOCK_LIMIT) break; step(); text = render(); }
  return text;
}

export function weekPacket(i: WeekInput): string {
  return ['SECOND EAR PACKET v1 · week · ' + ymd(i.now), 'Please give me my weekly lesson as my jazz teacher: what changed, what to do next, and answer my questions. Finish with a SECOND-EAR-NOTE block.', '', weekBlock(i)].join('\n');
}
