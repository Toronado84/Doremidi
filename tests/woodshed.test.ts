import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iiVI, shell, rootPosition, guidePair, bandVoicing, symbolOf, KEY_ORDER, keyPc, type ChordSpec } from '../src/core/theory.ts';
import { checkVoicing, seventhFalls, scoreLoop, worstBar, type LoopNote } from '../src/core/drills.ts';
import { record, newItem, targetMs, gate, streak, currentUnit, type MasteryMap } from '../src/core/mastery.ts';
import { buildSession, closeSession, frontierKey, openSkills } from '../src/core/session.ts';
import { COURSE, ALL_SKILLS } from '../src/core/course.ts';
import type { Placement } from '../src/core/timing.ts';

const Dm7: ChordSpec = { root: 2, quality: 'm7' };
const G7: ChordSpec = { root: 7, quality: '7' };
const C: ChordSpec = { root: 0, quality: 'maj7' };

test('ii-V-I and symbols', () => {
  assert.deepEqual(iiVI('C'), [Dm7, G7, C]);
  assert.deepEqual(iiVI('Bb').map((c) => symbolOf(c, 'flat')), ['Cm7', 'F7', 'B♭∆7']);
  assert.equal(symbolOf({ root: 11, quality: 'm7b5' }, 'flat'), 'Bø7');
  assert.equal(KEY_ORDER.length, 12);
  assert.equal(new Set(KEY_ORDER.map(keyPc)).size, 12);
});

test('voicing builders', () => {
  assert.deepEqual(rootPosition(Dm7), [50, 53, 57, 60]);
  assert.deepEqual(shell(Dm7, '137'), [50, 53, 60]);
  assert.deepEqual(shell(G7, '173'), [43, 53, 59]);
  assert.deepEqual(guidePair(Dm7, true), [53, 60]);
  const v = bandVoicing(Dm7, null);
  assert.ok(v.every((n) => n >= 52 && n <= 74));
});

test('checkVoicing: all tones, any order', () => {
  assert.equal(checkVoicing([53, 57, 60, 62], Dm7, 'all-tones', 'flat').ok, true);
  const partial = checkVoicing([50, 53], Dm7, 'all-tones', 'flat');
  assert.equal(partial.ready, false);
  const wrong = checkVoicing([50, 54, 57, 60], Dm7, 'all-tones', 'flat'); // F# for F
  assert.equal(wrong.ok, false);
  assert.equal(wrong.tag, 'wrong_quality');
  assert.match(wrong.fix, /♭3 of Dm7 is F, not G♭/);
});

test('checkVoicing: root position wants the root at the bottom', () => {
  assert.equal(checkVoicing([50, 53, 57, 60], Dm7, 'root-position', 'flat').ok, true);
  const inv = checkVoicing([53, 57, 60, 62], Dm7, 'root-position', 'flat');
  assert.equal(inv.tag, 'wrong_inversion');
  assert.match(inv.fix, /Put D at the bottom/);
});

test('checkVoicing: shells name their shape; the 5th crowds', () => {
  assert.equal(checkVoicing([50, 53, 60], Dm7, 'shell', 'flat').shape, '137');
  assert.equal(checkVoicing([43, 53, 59], G7, 'shell', 'flat').shape, '173');
  const fifth = checkVoicing([50, 53, 57, 60], Dm7, 'shell', 'flat');
  assert.equal(fifth.tag, 'fifth_crowding');
  const gt = checkVoicing([50, 53, 60], Dm7, 'guide-tones', 'flat');
  assert.equal(gt.tag, 'root_in_rootless');
  assert.equal(checkVoicing([53, 60], Dm7, 'guide-tones', 'flat').ok, true);
});

test('7th falls to the 3rd through shells', () => {
  assert.equal(seventhFalls(Dm7, shell(Dm7, '137'), G7, shell(G7, '173')), true);
  assert.equal(seventhFalls(G7, shell(G7, '173'), C, shell(C, '137')), true);
  assert.equal(seventhFalls(Dm7, shell(Dm7, '137'), G7, shell(G7, '137')), false);
});

const at = (bar: number, beat: number): Placement => ({ offsetMs: 4, bar, beat, sub: 0, strong: true, phase: 0 });
const loopChord = (bar: number, _beat: number) => (bar < 2 ? null : [Dm7, G7, C, C][(bar - 2) % 4]);

test('scoreLoop: landing on 3rds and 7ths', () => {
  const notes: LoopNote[] = [
    { note: 65, place: at(2, 1), hand: 'rh' }, // F: ♭3 of Dm7
    { note: 65, place: at(3, 1), hand: 'rh' }, // F: ♭7 of G7
    { note: 66, place: at(4, 1), hand: 'rh' }, // F#: not in C∆7
  ];
  const r = scoreLoop('land-3-7', notes, [1, 2, 3, 4, 5], loopChord, 'flat');
  assert.equal(r.bars.length, 4);
  assert.deepEqual(r.bars.map((b) => b.ok), [true, true, false, false]);
  assert.equal(r.accuracy, 0.5);
  assert.equal(r.tag, 'weak_on_strong_beats');
  assert.equal(worstBar(r)?.bar, 4);
});

test('scoreLoop: guide-tone line wants steps', () => {
  const notes: LoopNote[] = [
    { note: 72, place: at(2, 1), hand: 'rh' }, // C: ♭7 of Dm7
    { note: 71, place: at(3, 1), hand: 'rh' }, // B: 3 of G7
    { note: 77, place: at(4, 1), hand: 'rh' }, // F: not 3/7 of C∆7 anyway
  ];
  const r = scoreLoop('guide-tone-line', notes, [2, 3, 4], loopChord, 'flat');
  assert.deepEqual(r.bars.map((b) => b.ok), [true, true, false]);
});

test('mastery: up after two good days, down after two weak sessions', () => {
  let it = newItem('u2.shells', 'F');
  assert.equal(targetMs(1), 2500);
  assert.equal(targetMs(5), 1000);
  ({ item: it } = record(it, { date: '2026-12-17', accuracy: 1, medianMs: 1800, reps: 6 }));
  assert.equal(it.box, 1);
  ({ item: it } = record(it, { date: '2026-12-17', accuracy: 1, medianMs: 1800, reps: 6 }));
  assert.equal(it.box, 1, 'same day twice does not count');
  let change;
  ({ item: it, change } = record(it, { date: '2026-12-18', accuracy: 0.95, medianMs: 2000, reps: 6 }));
  assert.equal(it.box, 2);
  assert.deepEqual(change, { from: 1, to: 2 });
  ({ item: it } = record(it, { date: '2026-12-19', accuracy: 0.5, medianMs: 3000, reps: 6 }));
  assert.equal(it.box, 2);
  ({ item: it, change } = record(it, { date: '2026-12-20', accuracy: 0.6, medianMs: 3000, reps: 6 }));
  assert.equal(it.box, 1);
  assert.deepEqual(change, { from: 2, to: 1 });
});

test('gate and streak', () => {
  const m: MasteryMap = new Map();
  assert.equal(gate(COURSE[0], m).passed, false);
  assert.equal(currentUnit(m).n, 1);
  assert.equal(streak(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17'), 3);
  assert.equal(streak(['2026-12-15', '2026-12-16'], '2026-12-17'), 2);
  assert.equal(streak(['2026-12-14'], '2026-12-17'), 0);
});

test('session plan: a first session, then the frontier moves', () => {
  const m: MasteryMap = new Map();
  const plan = buildSession(m, 1, 20);
  assert.deepEqual(plan.segments.map((s) => [s.kind, s.minutes]), [['warmup', 5], ['new', 10], ['play', 5]]);
  assert.equal(plan.segments[1].items[0].skill, 'u1.qualities');
  assert.equal(plan.segments[1].items[0].key, 'C');
  assert.equal(plan.segments[2].items[0].skill, 'u1.landing');
  assert.equal(plan.segments[2].items[0].tempo, 80);
  // C qualities reaches box 2: the ii-V-I opens and the next key comes in.
  const it = { ...newItem('u1.qualities', 'C'), box: 2, seen: 2, last: '2026-12-16' };
  m.set(it.id, it);
  const skills = COURSE[0].skills.filter((s) => s.drills[0].kind !== 'loop');
  assert.deepEqual(openSkills(skills, m).map((s) => s.id), ['u1.qualities', 'u1.iivi']);
  assert.equal(frontierKey(skills[0], m), 'F');
  const p2 = buildSession(m, 1, 20);
  assert.equal(p2.segments[1].items[0].skill, 'u1.iivi');
  assert.equal(p2.segments[0].items[0].skill, 'u1.qualities');
});

test('close: honest Win, one Fix, Try next', () => {
  const c = closeSession([
    { skill: 'u2.shells', key: 'F', title: 'Shells in F', reps: 6, correct: 5, times: [1400, 1200, 1600], errors: { fifth_crowding: 2 }, fixes: ['Leave out the 5th (C).'], examples: { fifth_crowding: 'Leave out the 5th (C).' }, box: 1 },
  ], [], 'Shells in B♭ at 80 BPM.');
  assert.match(c.win, /5 of 6 right, median 1\.4 s/);
  assert.match(c.fix, /5th crowding the shell \(2×\)/);
  assert.match(c.why, /Last time: “Leave out the 5th \(C\)\.”/);
  assert.equal(c.try, 'Shells in B♭ at 80 BPM.');
  const none = closeSession([], [], 'x');
  assert.match(none.win, /Nothing measured/);
});

test('course ids are unique and stable in shape', () => {
  const ids = ALL_SKILLS.flatMap((s) => [s.id, ...s.drills.map((d) => d.id)]);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^u\d+\.[a-z0-9]+(\.[a-z]+)?$/);
});
