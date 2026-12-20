// A Woodshed session: warm-up, new, play, close. Built from mastery, so the
// same code plans the first session and the hundredth. Pure.
import { COURSE, type Drill, type Skill, type Unit } from './course.ts';
import { ERROR_WHY, type ErrorTag } from './drills.ts';
import { get, targetMs, type Change, type MasteryMap } from './mastery.ts';
import { KEY_ORDER, type Key } from './theory.ts';
import type { WeekSet } from './set.ts';
import { drillById, type LoopGoal } from './course.ts';
import { dueProbes, isOpen, type Tendency } from './teacher/tendencies.ts';
import { bestFor, type Intervention, type InterventionType } from './teacher/ledger.ts';
import type { Goal } from './student.ts';

export type SegmentKind = 'warmup' | 'new' | 'learn' | 'language' | 'play';
export interface PlanItem {
  skill: string; key: Key; drill: Drill; tempo: number;
  /** Loop over this chunk instead of the unit's ii-V-I. */
  chunk?: string;
  /** False for items that never move a mastery box (Daily Play). */
  record?: boolean;
  /** Share of the target tempo this loop is played at, when it is a slowed Try. */
  speedPct?: number;
  /** A7.6: this item works on a tendency, or re-checks a resolved one. */
  tendencyId?: string;
  retention?: boolean;
  /** The ledger type of this try, when it is one. */
  intervention?: InterventionType;
}
export interface Segment {
  kind: SegmentKind; minutes: number; items: PlanItem[];
  /** Learn from a lesson instead: play its steps from `step`. */
  lesson?: { id: string; title: string; step: number };
}
export interface SessionPlan { unit: number; minutes: number; segments: Segment[]; closeMinutes?: number; weekOf?: string; /** The goal this day serves, in his words. */ goal?: string }

const SPLIT: Record<number, [number, number, number]> = { 10: [2, 5, 3], 20: [5, 10, 5], 30: [7, 15, 8] };
export const SEGMENT_TITLE: Record<SegmentKind, string> = { warmup: 'Warm-up', new: 'New', learn: 'Learn', language: 'Language', play: 'Play' };

/** Tempo ladder for loop drills: 80 BPM in box 1, up 10 a box, 120 at most. */
export const ladderTempo = (box: number) => Math.min(120, 80 + (box - 1) * 10);

const loopSkills = (u: Unit) => u.skills.filter((s) => s.drills[0].kind === 'loop');
const chordSkills = (u: Unit) => u.skills.filter((s) => s.drills[0].kind !== 'loop');

function item(skill: Skill, key: Key, m: MasteryMap): PlanItem {
  return { skill: skill.id, key, drill: skill.drills[0], tempo: ladderTempo(get(m, skill.id, key).box) };
}

/** A skill opens once the one before it reaches box 2 in any key. */
export function openSkills(skills: Skill[], m: MasteryMap): Skill[] {
  const out: Skill[] = [];
  for (let i = 0; i < skills.length; i++) {
    if (i > 0 && !KEY_ORDER.some((k) => get(m, skills[i - 1].id, k).box >= 2)) break;
    out.push(skills[i]);
  }
  return out;
}

/** The next key to work on for a skill: a seen key still in box 1, else the next new one. */
export function frontierKey(skill: Skill, m: MasteryMap): Key {
  const seen = KEY_ORDER.filter((k) => get(m, skill.id, k).seen > 0);
  const stuck = seen.filter((k) => get(m, skill.id, k).box < 2);
  if (stuck.length) return stuck.sort((a, b) => (get(m, skill.id, a).last ?? '').localeCompare(get(m, skill.id, b).last ?? ''))[0];
  return KEY_ORDER.find((k) => get(m, skill.id, k).seen === 0) ?? KEY_ORDER[0];
}

export function buildSession(m: MasteryMap, unitN: number, minutes: number): SessionPlan {
  const unit = COURSE.find((u) => u.n === unitN) ?? COURSE[0];
  const [w, n, p] = SPLIT[minutes] ?? SPLIT[20];
  const open = openSkills(chordSkills(unit), m);
  const newest = open[open.length - 1];
  const newItems = [item(newest, frontierKey(newest, m), m)];
  if (open.length > 1) {
    const prev = open[open.length - 2];
    newItems.push(item(prev, frontierKey(prev, m), m));
  }

  // Warm-up: what you have met before, weakest and longest ago first.
  const seen = unit.skills
    .filter((s) => s.drills[0].kind !== 'loop')
    .flatMap((s) => KEY_ORDER.map((k) => ({ s, k, it: get(m, s.id, k) })))
    .filter(({ it, s, k }) => it.seen > 0 && !newItems.some((x) => x.skill === s.id && x.key === k))
    .sort((a, b) => a.it.box - b.it.box || (a.it.last ?? '').localeCompare(b.it.last ?? ''));
  const warm = seen.slice(0, 3).map(({ s, k }) => item(s, k, m));
  if (!warm.length) {
    const first = unit.skills[0];
    warm.push(item(first, 'C', m));
  }

  // Play: the first loop skill not yet in box 3 for the new key.
  const loops = loopSkills(unit);
  const key = newItems[0].key;
  const loop = loops.find((s) => get(m, s.id, key).box < 3) ?? loops[0];
  const play = loop ? [item(loop, key, m)] : [];

  return {
    unit: unit.n,
    minutes,
    segments: [
      { kind: 'warmup', minutes: w, items: warm },
      { kind: 'new', minutes: n, items: newItems },
      { kind: 'play', minutes: p, items: play },
    ].filter((s) => s.items.length) as Segment[],
  };
}

// ---------- The day's session (Amendment 3): built from the weekly Set ----------

/** Minutes per block: warm-up, learn, language, play, close. 2 min is warm-up + Daily Play. */
export const DAY_SPLIT: Record<number, [number, number, number, number, number]> = {
  2: [1, 0, 0, 1, 0],
  10: [2, 3, 2, 2, 1],
  20: [4, 5, 5, 5, 1],
  30: [6, 8, 7, 8, 1],
};
export const DAY_LENGTHS = [2, 10, 20, 30] as const;

/** Daily Play: a free loop over the Set's chunk, judged but never recorded to a box. */
export const DAILY_PLAY: Drill = {
  id: 'daily.play', kind: 'loop', goal: 'rh-chord-tones', title: 'Daily Play',
  how: 'Play anything you like over the loop. Land a chord tone on each beat 1.',
};

export interface DayOptions {
  /** A lesson in progress: its next step becomes Learn. */
  lesson?: { id: string; title: string; step: number } | null;
  /** The coach's PLAN, used when its week matches the Set's. */
  plan?: { week_of: string; warmup: { skill: string; key: Key }[]; drills: { id: string; keys: Key[]; tempo: number }[] } | null;
  /** A7.6: what the student model knows. */
  tendencies?: Tendency[];
  ledger?: Intervention[];
  goal?: Goal | null;
  now?: number;
}

function goalSkill(unit: Unit, goal: LoopGoal): Skill | null {
  return unit.skills.find((s) => s.drills[0].goal === goal) ?? null;
}

const LANGUAGE_GOAL: Record<number, LoopGoal> = { 1: 'land-3-7-twice', 2: 'guide-tone-line' };
const PLAY_GOAL: Record<number, LoopGoal> = { 1: 'land-3-7', 2: 'rh-chord-tones' };

export function buildDay(m: MasteryMap, set: WeekSet, minutes: number, opts: DayOptions = {}): SessionPlan {
  const unit = COURSE.find((u) => u.n === set.unit) ?? COURSE[0];
  const [w, l, g, p, c] = DAY_SPLIT[minutes] ?? DAY_SPLIT[20];
  const [k0, k1] = set.keys;
  const chunkBox = (k: Key) => get(m, `chunk:${set.chunk}`, k).box;
  const plan = opts.plan && opts.plan.week_of === set.weekOf ? opts.plan : null;
  const segments: Segment[] = [];
  const top = [...(opts.tendencies ?? [])].filter((t) => isOpen(t) && t.scope.refId.startsWith('chunk:') && t.scope.key)
    .sort((a, b) => Number(a.status === 'improving') - Number(b.status === 'improving') || b.n - a.n || b.lastSeen - a.lastSeen)[0];

  // Warm-up: the four qualities in this week's keys, then two spaced reviews.
  const q = unit.skills[0].drills[0].kind === 'build' ? unit.skills[0] : COURSE[0].skills[0];
  const warm: PlanItem[] = [item(q, k0, m)];
  if (minutes > 2) {
    warm.push(item(q, k1, m));
    const fromPlan = (plan?.warmup ?? [])
      .map(({ skill, key }) => ({ s: unit.skills.find((x) => x.id === skill) ?? null, key }))
      .filter((x): x is { s: Skill; key: Key } => !!x.s && x.s.drills[0].kind !== 'loop');
    const review = fromPlan.length
      ? fromPlan.map(({ s, key }) => item(s, key, m))
      : unit.skills
          .filter((s) => s.drills[0].kind !== 'loop')
          .flatMap((s) => KEY_ORDER.map((k) => ({ s, k, it: get(m, s.id, k) })))
          .filter(({ it, s, k }) => it.seen > 0 && !(s.id === q.id && (k === k0 || k === k1)))
          .sort((a, b) => a.it.box - b.it.box || (a.it.last ?? '').localeCompare(b.it.last ?? ''))
          .map(({ s, k }) => item(s, k, m));
    warm.push(...review.slice(0, 2));
  }
  // A7.6: one resolved tendency that is due its retention check (3, 10, then 30 days) joins the warm-up.
  const loopSkill = goalSkill(unit, PLAY_GOAL[unit.n] ?? 'land-3-7');
  const due = dueProbes(opts.tendencies ?? [], opts.now ?? Date.now()).find((t) => t.scope.refId.startsWith('chunk:') && t.scope.key);
  if (minutes > 2 && due && loopSkill) {
    const base = item(loopSkill, due.scope.key as Key, m);
    warm.push({ ...base, tempo: Math.round(base.tempo * 0.9), chunk: due.scope.refId.slice(6), speedPct: 90, record: false, tendencyId: due.id, retention: true });
  }
  segments.push({ kind: 'warmup', minutes: w, items: warm });

  // Learn: the lesson in progress, else the newest open chord skill in this week's keys.
  if (l > 0) {
    if (opts.lesson) segments.push({ kind: 'learn', minutes: l, items: [], lesson: opts.lesson });
    else {
      const fromPlan = (plan?.drills ?? [])
        .map((d) => ({ d, drill: drillById(d.id) }))
        .filter((x) => x.drill && x.drill.kind !== 'loop');
      if (fromPlan.length) {
        const { d, drill } = fromPlan[0];
        const s = unit.skills.find((x) => x.id === drill!.skill) ?? q;
        const keys = d.keys.length ? d.keys.slice(0, 2) : [k0, k1];
        segments.push({ kind: 'learn', minutes: l, items: keys.map((k) => ({ ...item(s, k, m), tempo: d.tempo })) });
      } else if (top && loopSkill) {
        // The top open tendency's drill, with the kind of try that has worked for him (A7.2).
        const type = bestFor(opts.ledger ?? [], top.metric);
        const pct = type === 'slow-down' || type === null ? 70 : 80;
        const key = top.scope.key as Key;
        const base = item(loopSkill, key, m);
        segments.push({ kind: 'learn', minutes: l, items: [{ ...base, tempo: Math.round((base.tempo * pct) / 100), chunk: top.scope.refId.slice(6), speedPct: pct, record: false, tendencyId: top.id, intervention: type ?? 'slow-down' }] });
      } else {
        const open = openSkills(chordSkills(unit), m);
        const s = open[open.length - 1];
        segments.push({ kind: 'learn', minutes: l, items: [item(s, k0, m), item(s, k1, m)] });
      }
    }
  }

  // Language: a target-note line over the chunk in the first key.
  if (g > 0) {
    const s = goalSkill(unit, LANGUAGE_GOAL[unit.n] ?? 'land-3-7');
    if (s) segments.push({ kind: 'language', minutes: g, items: [{ ...item(s, k0, m), chunk: set.chunk, tempo: ladderTempo(chunkBox(k0)) }] });
  }

  // Play: the chunk in the second key at ladder tempo; at 2 minutes, Daily Play.
  if (minutes <= 2) {
    segments.push({ kind: 'play', minutes: p, items: [{ skill: 'daily', key: k0, drill: DAILY_PLAY, tempo: ladderTempo(chunkBox(k0)), chunk: set.chunk, record: false }] });
  } else {
    const s = goalSkill(unit, PLAY_GOAL[unit.n] ?? 'land-3-7');
    if (s) segments.push({ kind: 'play', minutes: p, items: [{ ...item(s, k1, m), chunk: set.chunk, tempo: ladderTempo(chunkBox(k1)) }] });
  }

  return { unit: unit.n, minutes, segments, closeMinutes: c, weekOf: set.weekOf, goal: opts.goal?.text };
}

// ---------- Close: Win, Fix, Try next ----------

export interface ItemResult {
  skill: string;
  key: Key;
  title: string;      // "Shells through ii-V-I in F"
  reps: number;       // prompts or bars judged
  correct: number;
  times: number[];    // ms to voice, for chord drills
  errors: Partial<Record<ErrorTag, number>>;
  fixes: string[];    // the one-line fixes shown, newest last
  examples?: Partial<Record<ErrorTag, string>>; // the latest fix shown for each tag
  box: number;        // box at the start
  chunk?: string;     // the chunk a loop ran over: also recorded as chunk:<id>|<key>
  record?: boolean;   // false: never moves a box (Daily Play)
}

export interface Close { win: string; fix: string; why: string; try: string }

const pct = (r: ItemResult) => (r.reps ? r.correct / r.reps : 0);
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Only measured things, each with its number. */
export function closeSession(results: ItemResult[], changes: (Change & { title: string })[], next: string): Close {
  const done = results.filter((r) => r.reps > 0);
  const best = [...done].sort((a, b) => pct(b) - pct(a) || b.reps - a.reps)[0];
  let win = 'Nothing measured yet: play at least one full set.';
  if (best) {
    const med = best.times.length ? [...best.times].sort((a, b) => a - b)[best.times.length >> 1] : null;
    win = `${best.title}: ${best.correct} of ${best.reps} right${med !== null ? `, median ${secs(med)} to voice (target ${secs(targetMs(best.box))})` : ''}.`;
  }
  const up = changes.find((c) => c.to > c.from);
  if (up) win = `${up.title} moved up to box ${up.to}. ${win}`;

  const tally = new Map<ErrorTag, number>();
  for (const r of done) for (const [t, n] of Object.entries(r.errors) as [ErrorTag, number][]) tally.set(t, (tally.get(t) ?? 0) + n);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
  let fix = 'No error repeated this session.';
  let why = '';
  if (top) {
    const [tag, n] = top;
    const example = done.map((r) => r.examples?.[tag]).filter(Boolean).at(-1);
    fix = `${tagText(tag)} (${n}×). ${ERROR_WHY[tag].do}`;
    why = example ? `${ERROR_WHY[tag].why} Last time: “${example}”` : ERROR_WHY[tag].why;
  }
  return { win, fix, why, try: next };
}

export function tagText(tag: ErrorTag): string {
  return ({
    wrong_quality: 'Wrong note in the chord',
    wrong_inversion: 'Root not at the bottom',
    root_in_rootless: 'Root doubled',
    seventh_not_resolving: '7th not falling to the 3rd',
    fifth_crowding: '5th crowding the shell',
    rushing: 'Rushing',
    dragging: 'Dragging',
    swing_too_straight: 'Swing too straight',
    weak_on_strong_beats: 'Off the chord on beat 1',
    scale_runs_only: 'Scale runs only',
    no_space_between_phrases: 'No space between phrases',
    range_too_narrow: 'Range too narrow',
  } as Record<ErrorTag, string>)[tag];
}
