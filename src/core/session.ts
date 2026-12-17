// A Woodshed session: warm-up, new, play, close. Built from mastery, so the
// same code plans the first session and the hundredth. Pure.
import { COURSE, type Drill, type Skill, type Unit } from './course.ts';
import { ERROR_WHY, type ErrorTag } from './drills.ts';
import { get, targetMs, type Change, type MasteryMap } from './mastery.ts';
import { KEY_ORDER, type Key } from './theory.ts';

export type SegmentKind = 'warmup' | 'new' | 'play';
export interface PlanItem { skill: string; key: Key; drill: Drill; tempo: number }
export interface Segment { kind: SegmentKind; minutes: number; items: PlanItem[] }
export interface SessionPlan { unit: number; minutes: number; segments: Segment[] }

const SPLIT: Record<number, [number, number, number]> = { 10: [2, 5, 3], 20: [5, 10, 5], 30: [7, 15, 8] };
export const SEGMENT_TITLE: Record<SegmentKind, string> = { warmup: 'Warm-up', new: 'New', play: 'Play' };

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
