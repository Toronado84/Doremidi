// Stage 6: tendencies, the intervention ledger, the learning profile, goals, NOTE and WEEK blocks, the .mid writer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genTake } from './helpers/takegen.ts';
import { analyseTake } from '../src/core/teacher/analyse.ts';
import type { Analysis } from '../src/core/teacher/types.ts';
import { buildTendencies, dueProbes, tendencyId, PROBE_DAYS } from '../src/core/teacher/tendencies.ts';
import { byType, bestFor, effectOf, fixability, settle, type Intervention } from '../src/core/teacher/ledger.ts';
import { buildProfile } from '../src/core/teacher/profile.ts';
import { homeworkFor, milestonesFor, newGoal, needsReentry, daysAway } from '../src/core/student.ts';
import { importBlocks } from '../src/core/blocks.ts';
import { coachFormats } from '../src/core/formats.ts';
import { weekBlock, type WeekInput } from '../src/core/teacher/weekblock.ts';
import { toMidiFile } from '../src/core/capture/midifile.ts';
import { registerFindings } from '../src/core/teacher/heat.ts';
import type { LedgerRow } from '../src/core/capture/summary.ts';

const DAY = 86400000;
const T0 = Date.UTC(2026, 10, 2, 18, 0, 0);
let seq = 0;
/** One analysed take at day `d`, late by `off` ms (0 = clean), over the default ii-V-I. */
const take = (d: number, off: number, extra: Parameters<typeof genTake>[0] = {}): Analysis =>
  analyseTake(genTake({ offsetMs: off, noiseMs: 3, seed: 100 + seq++, startedAt: T0 + d * DAY, ...extra }), { floorMs: 6, history: [] });

test('under three takes there is no tendency; three late takes make one, open', () => {
  assert.equal(buildTendencies([take(0, 40), take(1, 40)]).length, 0);
  const ts = buildTendencies([take(0, 40), take(1, 40), take(2, 40)]);
  const t = ts.find((x) => x.metric === 'offset.mean')!;
  assert.ok(t, 'a timing tendency');
  assert.equal(t.status, 'open');
  assert.equal(t.n, 3);
  assert.equal(t.id, tendencyId(t.scope.refId, 'offset.mean'));
});

test('improving: the same fault shrinking over takes is called improving, not resolved', () => {
  const ts = buildTendencies([take(0, 50), take(1, 46), take(2, 40), take(3, 30), take(4, 24)]);
  const t = ts.find((x) => x.metric === 'offset.mean')!;
  assert.equal(t.trend, 'better');
  assert.equal(t.status, 'improving');
});

test('resolved needs three clean takes in a row; two are not enough', () => {
  const base = [take(0, 40), take(1, 40), take(2, 40), take(3, 0), take(4, 0)];
  assert.notEqual(buildTendencies(base).find((x) => x.metric === 'offset.mean')?.status, 'resolved');
  const t = buildTendencies([...base, take(5, 0)]).find((x) => x.metric === 'offset.mean')!;
  assert.equal(t.status, 'resolved');
});

test('a resolved tendency is probed after 3, then 10, then 30 days, and regresses to open if it returns', () => {
  const run = [take(0, 40), take(1, 40), take(2, 40), take(3, 0), take(4, 0), take(5, 0)];
  const resolvedAt = run[5].startedAt;
  const ts = buildTendencies(run);
  assert.equal(dueProbes(ts, resolvedAt + 2 * DAY).length, 0);
  assert.equal(dueProbes(ts, resolvedAt + 3 * DAY).length, 1);
  // A clean take after 3 days passes the first probe; the next is due at 10.
  const after = buildTendencies([...run, take(9, 0)]);
  assert.equal(after[0].probeStep, 1);
  assert.equal(dueProbes(after, T0 + 9 * DAY + 5 * DAY).length, 0);
  assert.equal(dueProbes(after, resolvedAt + PROBE_DAYS[1] * DAY).length, 1);
  // It comes back.
  const back = buildTendencies([...run, take(9, 0), take(20, 40)]).find((x) => x.metric === 'offset.mean')!;
  assert.equal(back.status, 'open');
  assert.equal(back.regressed, true);
});

// ---------- A12.6 ledger ----------
const iv = (type: Intervention['type'], at: number, metric = 'offset.mean', refId = 'chunk:maj-251'): Intervention => ({ id: `iv-${seq++}`, tendencyId: `${refId}|${metric}`, type, startedAt: at, refId, metric });

test('effect: a clear drop after the try gives a large positive effect; nothing before two later takes', () => {
  const before = [take(0, 40), take(1, 42), take(2, 38)];
  const x = iv('slow-down', T0 + 2.5 * DAY);
  assert.equal(effectOf(x, [...before, take(3, 10)]), null, 'one later take is not enough');
  const r = effectOf(x, [...before, take(3, 10), take(4, 8)])!;
  assert.ok(r.effect >= 0.5, String(r.effect));
  assert.equal(r.after, 2);
});

test('effect: no change gives about zero, and getting worse gives a negative effect', () => {
  const before = [take(0, 30), take(1, 32), take(2, 28)];
  const same = effectOf(iv('slow-down', T0 + 2.5 * DAY), [...before, take(3, 30), take(4, 31)])!;
  assert.ok(Math.abs(same.effect) < 0.5, String(same.effect));
  const worse = effectOf(iv('slow-down', T0 + 2.5 * DAY), [...before, take(3, 55), take(4, 60)])!;
  assert.ok(worse.effect < 0);
});

test('"works for you" needs effect >= 0.5 in at least 3 trials; two good trials are not enough', () => {
  const mk = (type: Intervention['type'], effect: number): Intervention => ({ ...iv(type, T0), effect });
  const two = [mk('hands-separate', 1.2), mk('hands-separate', 0.9), mk('slow-down', 0.1)];
  assert.equal(byType(two).find((t) => t.type === 'hands-separate')!.works, false);
  assert.equal(bestFor(two), null);
  const three = [...two, mk('hands-separate', 0.6)];
  assert.equal(byType(three).find((t) => t.type === 'hands-separate')!.works, true);
  assert.equal(bestFor(three), 'hands-separate');
  // A trial under 0.5 does not count towards the three.
  assert.equal(byType([...two, mk('hands-separate', 0.3)]).find((t) => t.type === 'hands-separate')!.works, false);
});

test('fixability is 0.5 with no ledger and rises when earlier tries moved the metric', () => {
  assert.equal(fixability([], 'offset.mean'), 0.5);
  assert.ok(fixability([{ ...iv('slow-down', T0), effect: 1.5 }], 'offset.mean') > 0.5);
  assert.ok(fixability([{ ...iv('slow-down', T0), effect: -1 }], 'offset.mean') < 0.5);
});

test('settle fills in effects only once there are two later takes', () => {
  const as = [take(0, 40), take(1, 42), take(2, 38), take(3, 5), take(4, 6)];
  const ch = settle([iv('slow-down', T0 + 2.5 * DAY)], as);
  assert.equal(ch.length, 1);
  assert.ok(ch[0].effect! > 0.5);
  assert.equal(settle(ch, as).length, 0, 'nothing changes the second time');
});

// ---------- profile ----------
test('the profile says what it is missing and does not guess under eight sessions', () => {
  const p = buildProfile([take(0, 30), take(1, 30)], []);
  assert.equal(p.length, null);
  assert.equal(p.timeOfDay, null);
  assert.equal(p.ladder, null);
  assert.ok(p.lines.some((l) => /needs 8 sessions/.test(l)));
});

test('time of day and session length appear with eight sessions', () => {
  const as: Analysis[] = [];
  for (let d = 0; d < 9; d++) { as.push(take(d, 12)); as.push(take(d + 0.01, 12)); }
  const p = buildProfile(as, []);
  assert.ok(p.length && p.timeOfDay);
  assert.equal(p.sessions, 9);
});

// ---------- goals, homework, re-entry ----------
test('a goal works back to weekly milestones that end in his own words', () => {
  const m = milestonesFor('Play Autumn Leaves for my sister', 6);
  assert.equal(m.length, 6);
  assert.equal(m[5].text, 'Play Autumn Leaves for my sister');
  assert.ok(m.every((x, i) => x.week === i + 1));
  assert.equal(newGoal('  hello  ', 4).text, 'hello');
});

test('homework is one sentence and one exercise, using what works for him', () => {
  const ts = buildTendencies([take(0, 40), take(1, 40), take(2, 40)]);
  const works = [1, 2, 3].map(() => ({ ...iv('hands-separate', T0), effect: 1 }));
  const hw = homeworkFor(ts[0], works, { chunkId: 'maj-251', key: 'C', tempo: 100, chunkName: 'Major ii-V-I' });
  assert.match(hw.text, /hands separate/);
  assert.equal(hw.launch.chunkId, 'maj-251');
  const none = homeworkFor(null, [], { chunkId: 'maj-251', key: 'C', tempo: 100, chunkName: 'Major ii-V-I' });
  assert.ok(none.text.length > 0 && none.launch.speedPct > 0);
});

test('re-entry after three or more days, and nothing about the gap', () => {
  assert.equal(daysAway('2026-12-10', '2026-12-13'), 3);
  assert.equal(needsReentry(2), false);
  assert.equal(needsReentry(3), true);
});

// ---------- NOTE and WEEK blocks ----------
const note = (o: unknown) => `Here you go.\nSECOND-EAR-NOTE v1\n${JSON.stringify(o)}`;
test('NOTE: a good note parses; goal and assign are optional', () => {
  const r = importBlocks(note({ title: 'Week one', body: 'You rushed less. Keep the left hand quiet.', assign: ['Shells at 70%'], goal: 'Autumn Leaves' }))[0];
  assert.equal(r.type, 'NOTE');
  assert.ok(r.ok && r.data.assign.length === 1);
  const bare = importBlocks(note({ title: 'T', body: 'B' }))[0];
  assert.ok(bare.ok && bare.type === 'NOTE' && bare.data.assign.length === 0);
});
test('NOTE: clear one-line errors, raw text kept', () => {
  const long = importBlocks(note({ title: 'T', body: 'x'.repeat(601) }))[0];
  assert.ok(!long.ok && /body.*601.*600/.test(long.error));
  assert.ok(!long.ok && long.raw.startsWith('SECOND-EAR-NOTE v1'));
  const noTitle = importBlocks(note({ body: 'B' }))[0];
  assert.ok(!noTitle.ok && /title/.test(noTitle.error));
  const many = importBlocks(note({ title: 'T', body: 'B', assign: ['1', '2', '3', '4', '5', '6'] }))[0];
  assert.ok(!many.ok && /assign/.test(many.error));
  const cut = importBlocks('SECOND-EAR-NOTE v1\n{"title":"T","body":"B')[0];
  assert.ok(!cut.ok);
});
test('the formats file documents NOTE and WEEK', () => {
  assert.match(coachFormats(), /## NOTE/);
  assert.match(coachFormats(), /## WEEK/);
});

const weekInput = (over: Partial<WeekInput> = {}): WeekInput => {
  const as = [take(0, 40), take(1, 40), take(2, 40)];
  return { now: T0 + 3 * DAY, analyses: as, tendencies: buildTendencies(as), interventions: [], profile: buildProfile(as, []), goal: newGoal('Autumn Leaves', 6, T0), set: 'Ch 1 · Major ii-V-I · C F', questions: ['What next?'], minutes: 60, sessions: 3, ...over };
};
test('WEEK: carries the seven days, tendencies, goal and questions, within 20,000 characters', () => {
  const t = weekBlock(weekInput());
  assert.ok(t.startsWith('SECOND-EAR-WEEK v1\n'));
  const j = JSON.parse(t.split('\n')[1]);
  assert.equal(j.week.takes, 3);
  assert.equal(j.goal.text, 'Autumn Leaves');
  assert.deepEqual(j.questions, ['What next?']);
  assert.ok(j.tendencies.length >= 1);
  assert.ok(t.length <= 20000);
});
test('WEEK: a huge week is trimmed to fit', () => {
  const many = Array.from({ length: 400 }, (_, i) => take(i % 6, 30 + (i % 5)));
  assert.ok(weekBlock(weekInput({ analyses: many })).length <= 20000);
});

// ---------- .mid ----------
test('.mid: a valid format-0 file, 480 ticks, tempo from the take, notes in order', () => {
  const t = genTake({ offsetMs: 0, noiseMs: 0, bpm: 120 });
  const b = toMidiFile(t.events, t.durationMs, 120);
  const s = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  assert.equal(s(0, 4), 'MThd');
  assert.equal((b[8] << 8) | b[9], 0, 'format 0');
  assert.equal((b[10] << 8) | b[11], 1, 'one track');
  assert.equal((b[12] << 8) | b[13], 480, 'ticks per quarter');
  assert.equal(s(14, 4), 'MTrk');
  const len = (b[18] << 24) | (b[19] << 16) | (b[20] << 8) | b[21];
  assert.equal(b.length, 22 + len);
  assert.deepEqual([...b.slice(-3)], [0xff, 0x2f, 0]);
  // tempo meta: 500000 us per quarter at 120 BPM
  assert.deepEqual([...b.slice(22, 29)], [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]);
  // every Note On has a matching Note Off
  let on = 0, off = 0, i = 22 + 7 + 8 + 0;
  let lastTick = 0;
  // Walk the events properly: delta, then a status; meta events are skipped.
  i = 22;
  while (i < b.length) {
    let d = 0;
    do { d = (d << 7) | (b[i] & 0x7f); } while (b[i++] & 0x80);
    lastTick += d;
    const st = b[i++];
    if (st === 0xff) { const n = b[i + 1]; i += 2 + n; continue; }
    if ((st & 0xf0) === 0x90) on++;
    if ((st & 0xf0) === 0x80) off++;
    i += 2;
  }
  assert.ok(lastTick > 0);
  assert.ok(on > 20 && Math.abs(on - off) <= 2, `${on} on, ${off} off`);
});

// ---------- note ledger views ----------
test('register findings: silent under 60 notes, hedged with counts above', () => {
  const row = (pitch: number, onsets: number, errors = 0): LedgerRow => ({ pitch, onsets, velMean: 70, velM2: 0, errors, lastPlayed: 0 });
  assert.match(registerFindings([row(72, 10)])[0], /Not enough notes/);
  const rows = [60, 62, 64, 65, 67, 69, 71, 72, 74].map((p) => row(p + 5, 20)).concat([row(40, 30), row(45, 30, 8)]);
  const out = registerFindings(rows);
  assert.ok(out.some((l) => /right hand lives between/.test(l)));
  assert.ok(out.some((l) => /left hand lives between/.test(l)));
  assert.ok(out.some((l) => /slips land on/.test(l)));
});

// ---------- planner (A7.6) ----------
import { buildDay } from '../src/core/session.ts';
import { proposeSet } from '../src/core/set.ts';
import type { MasteryMap } from '../src/core/mastery.ts';

const m0: MasteryMap = new Map();
const set0 = proposeSet(m0, 1, '2026-11-02', null);
const resolvedRun = () => buildTendencies([take(0, 40), take(1, 40), take(2, 40), take(3, 0), take(4, 0), take(5, 0)]);

test('planner: with no student model the day is what it was', () => {
  const d = buildDay(m0, set0, 20, {});
  assert.equal(d.segments.length, 4);
  assert.ok(d.segments.every((s) => s.items.every((i) => !i.retention && !i.tendencyId)));
});

test('planner: Learn takes the top open tendency, slowed, with a ledger type', () => {
  const ts = buildTendencies([take(0, 40), take(1, 40), take(2, 40)]);
  const d = buildDay(m0, set0, 20, { tendencies: ts, ledger: [] });
  const learn = d.segments.find((s) => s.kind === 'learn')!;
  assert.equal(learn.items.length, 1);
  assert.equal(learn.items[0].tendencyId, ts[0].id);
  assert.equal(learn.items[0].speedPct, 70);
  assert.equal(learn.items[0].intervention, 'slow-down');
  assert.equal(learn.items[0].chunk, 'maj-251');
});

test('planner: a lesson in progress or the coach\'s plan still wins Learn', () => {
  const ts = buildTendencies([take(0, 40), take(1, 40), take(2, 40)]);
  const d = buildDay(m0, set0, 20, { tendencies: ts, lesson: { id: 'x', title: 'X', step: 2 } });
  assert.equal(d.segments.find((s) => s.kind === 'learn')!.lesson?.id, 'x');
});

test('planner: Learn uses the intervention that works for him', () => {
  const ts = buildTendencies([take(0, 40), take(1, 40), take(2, 40)]);
  const ledger = [1, 2, 3].map(() => ({ ...iv('accent-drill', T0), effect: 1 }));
  const learn = buildDay(m0, set0, 20, { tendencies: ts, ledger }).segments.find((s) => s.kind === 'learn')!;
  assert.equal(learn.items[0].intervention, 'accent-drill');
  assert.equal(learn.items[0].speedPct, 80);
});

test('planner: one due retention probe joins the warm-up, and not before it is due', () => {
  const ts = resolvedRun();
  const resolvedAt = ts[0].resolvedAt!;
  const early = buildDay(m0, set0, 20, { tendencies: ts, now: resolvedAt + 1 * DAY });
  assert.ok(early.segments[0].items.every((i) => !i.retention));
  const due = buildDay(m0, set0, 20, { tendencies: ts, now: resolvedAt + 3 * DAY });
  assert.equal(due.segments[0].items.filter((i) => i.retention).length, 1);
  // and never in a 2-minute re-entry
  assert.ok(buildDay(m0, set0, 2, { tendencies: ts, now: resolvedAt + 3 * DAY }).segments[0].items.every((i) => !i.retention));
});

test('planner: the goal rides along for the Today line', () => {
  assert.equal(buildDay(m0, set0, 20, { goal: newGoal('Autumn Leaves', 6) }).goal, 'Autumn Leaves');
});
