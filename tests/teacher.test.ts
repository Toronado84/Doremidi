// Spec A12: the Teacher Engine against synthetic takes with faults injected on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genTake } from './helpers/takegen.ts';
import { analyseTake } from '../src/core/teacher/analyse.ts';
import { buildDebrief, describe, perceptionCheck, type Debrief } from '../src/core/teacher/debrief.ts';
import { T, timingThreshold } from '../src/core/teacher/thresholds.ts';
import { deriveNotes } from '../src/core/teacher/notes.ts';
import { assignHands } from '../src/core/teacher/hands.ts';
import { placeOnsets } from '../src/core/teacher/align.ts';
import { gridRefFor } from '../src/core/teacher/reference.ts';
import type { Analysis, Finding } from '../src/core/teacher/types.ts';

const run = (g: Parameters<typeof genTake>[0], history: Analysis[] = [], opts: Parameters<typeof analyseTake>[1] = {}) =>
  analyseTake(genTake(g), { floorMs: 6, history, ...opts });
const f = (a: Analysis, id: string) => a.findings.find((x) => x.id === id);
const fix = (a: Analysis) => a.findings.find((x) => x.id === a.fixId);

test('alignment places every note on the band grid and ignores the count-in', () => {
  const t = genTake({ offsetMs: 0, noiseMs: 0 });
  const notes = assignHands(deriveNotes(t.events, t.durationMs).notes, 60);
  const { onsets } = placeOnsets(notes, gridRefFor(t)!);
  assert.equal(onsets.filter((o) => o.onBeat).length, 32);
  assert.equal(onsets[0].bar, 1);
  assert.ok(onsets.every((o) => Math.abs(o.offsetMs) < 1e-6));
  assert.equal(onsets[0].chord!.root, 2); // Dm7 in C
});

// ---------- 1. each fault is found, with the right scope and a sensible confidence ----------
test('rushing by 30 ms is found as early, over the whole loop, with high confidence', () => {
  const a = run({ offsetMs: -30 });
  const x = fix(a)!;
  assert.equal(x.metric, 'offset.mean');
  assert.equal(x.direction, 'early');
  assert.ok(Math.abs(x.value + 30) < 4, String(x.value));
  assert.equal(x.confidence, 'high');
  assert.deepEqual(x.scope.bars, [1, 8]);
  assert.equal(x.type, 'feel');
});

test('lateness in bars 5 to 8 is found in those bars', () => {
  const a = run({ lateBars: { from: 5, to: 8, ms: 40 } });
  const x = fix(a)!;
  assert.deepEqual(x.scope.bars, [5, 8]);
  assert.ok(x.value > 30 && x.value < 50);
  assert.ok(x.n >= T.MIN_ONSETS);
});

test('late only after a left-hand leap: the contrast names the leap, with counts', () => {
  const a = run({ leapBars: [2, 4, 6, 8], lateAfterLeapMs: 45 });
  const x = fix(a)!;
  assert.equal(x.when?.feature, 'leapL');
  assert.ok(x.when!.hit.of >= T.MIN_GROUP && x.when!.rest.of >= T.MIN_GROUP);
  assert.equal(x.when!.hit.n, x.when!.hit.of);
  assert.ok(x.when!.rest.n / x.when!.rest.of < 0.2);
  assert.equal(x.type, 'coordination');
  const d = buildDebrief(a);
  assert.match(d.fix[0].text, /left-hand leap bigger than a 5th/);
});

test('late at chord changes is a reading problem', () => {
  const a = run({ lateOnChangeMs: 45 });
  const x = fix(a)!;
  assert.equal(x.when?.feature, 'change');
  assert.equal(x.type, 'reading');
});

test('a wrong note in bar 6 in every take is found, and is knowledge from the second take', () => {
  const g = { wrong: [{ bar: 6, pitch: 70 }] };
  const a1 = run({ ...g, seed: 1 });
  const x1 = fix(a1)!;
  assert.equal(x1.id, 'pitch.wrong@bar6');
  assert.equal(x1.repeat, 1);
  assert.notEqual(x1.confidence, 'high');
  const a2 = run({ ...g, seed: 2 }, [a1]);
  const x2 = fix(a2)!;
  assert.equal(x2.repeat, 2);
  assert.equal(x2.confidence, 'high');
  assert.equal(x2.type, 'knowledge');
  assert.match(describe(x2, a2, 8), /again; the same note in 2 takes/);
});

test('flat velocity, pedal held through changes, hands apart, rolled chords, no guide tones', () => {
  assert.equal(fix(run({ flatVel: 70 }))!.metric, 'vel.range');
  const p = fix(run({ pedal: 'through' }))!;
  assert.equal(p.metric, 'pedal.blur');
  assert.equal(p.value, p.n);
  assert.ok(f(run({ pedal: 'clean' }), 'pedal.clean'));
  assert.equal(f(run({ pedal: 'clean' }), 'pedal.blur'), undefined);
  assert.ok(f(run({ handLagMs: 45 }), 'chord.handSync')!.value > 40);
  assert.ok(f(run({ rollMs: 30 }), 'chord.spread')!.value >= 25);
  const g = f(run({ noGuide: true }), 'guide.land')!;
  assert.equal(g.kind, 'issue');
  assert.equal(g.value, 0);
});

// ---------- 2. silence ----------
test('a clean take yields no Fix, and the Win carries a number', () => {
  const a = run({});
  assert.equal(a.fixId, null);
  const d = buildDebrief(a);
  assert.equal(d.hasFix, false);
  assert.match(d.win[0].text, /\d/);
  assert.match(d.win[0].text, /8 of 8 bars/);
});

test('a take under the minimums makes no timing claim, however late', () => {
  const a = run({ bars: 3, offsetMs: 60 });
  assert.ok(a.metrics.onsets < T.MIN_ONSETS);
  assert.equal(a.findings.filter((x) => x.metric.startsWith('offset')).length, 0);
  const d = buildDebrief(a);
  assert.ok(!/\d+ ms/.test(d.headline.text));
});

test('an offset smaller than max(2 x jitter floor, 15 ms) is never reported', () => {
  assert.equal(timingThreshold(6), 15);
  assert.equal(timingThreshold(12), 24);
  assert.equal(fix(run({ offsetMs: 12 })), undefined);
  assert.equal(fix(run({ offsetMs: 20 }, [], { floorMs: 14 })), undefined); // floor 14: needs 28
  assert.ok(fix(run({ offsetMs: 30 }, [], { floorMs: 14 })));
});

test('nothing measurable to praise: the baseline is shown instead of an invented win', () => {
  const a = run({ offsetMs: 40, noGuide: true });
  assert.equal(a.winId, null);
  const d = buildDebrief(a);
  assert.equal(d.win[0].text, 'Nothing measurable to praise yet.');
});

// ---------- 3 and 4. traceability and wording ----------
const gens = [{}, { offsetMs: -30 }, { leapBars: [2, 4, 6, 8], lateAfterLeapMs: 45 }, { wrong: [{ bar: 6, pitch: 70 }] }, { flatVel: 70 }, { pedal: 'through' as const }, { fatigueMs: 70 }, { noGuide: true }, { bars: 3, offsetMs: 60 }, { handLagMs: 45 }, { aim: 'time', offsetMs: 25 }, { aim: 'dynamics' }];

function sentences(d: Debrief) { return [d.headline, ...(d.aim ? [d.aim] : []), ...d.win, ...d.fix, d.try, ...d.more]; }

test('every debrief sentence names a finding that exists', () => {
  for (const g of gens) {
    const a = run(g);
    const ids = new Set(a.findings.map((x) => x.id));
    for (const s of sentences(buildDebrief(a))) assert.ok(ids.has(s.findingId), `${JSON.stringify(g)}: "${s.text}" -> ${s.findingId}`);
  }
});

test('debriefs stay under 90 words before More, with no hype, exclamation marks or emoji', () => {
  for (const g of gens) {
    const d = buildDebrief(run(g));
    assert.ok(d.words < 90, `${JSON.stringify(g)}: ${d.words}`);
    for (const s of sentences(d)) { assert.ok(!/!/.test(s.text)); assert.ok(!/\p{Extended_Pictographic}/u.test(s.text)); }
  }
});

test('wording follows confidence: low never states plainly, nothing says always or never below n 12', () => {
  const low: Finding = { id: 'x', metric: 'offset.mean', scope: { bars: [5, 6] }, value: 38, unit: 'ms late', effect: 2, n: 5, confidence: 'low', evidence: [], kind: 'issue', direction: 'late', pm: 6 };
  const a = run({});
  const text = describe(low, a, 8);
  assert.match(text, /might be|worth a look/);
  assert.ok(!/ is late/.test(text));
  assert.match(describe({ ...low, confidence: 'medium' }, a, 8), /look late/);
  assert.match(describe({ ...low, confidence: 'high', n: 24 }, a, 8), /are late/);
  for (const g of gens) for (const s of sentences(buildDebrief(run(g)))) assert.ok(!/\b(always|never)\b/i.test(s.text), s.text);
});

// ---------- 5. taxonomy ----------
test('the five problem types, and plateau, from synthetic cases', () => {
  assert.equal(fix(run({ wrong: [{ bar: 6, pitch: 70 }], speedPct: 60 }))!.type, 'knowledge');
  assert.equal(fix(run({ leapBars: [2, 4, 6, 8], lateAfterLeapMs: 45 }))!.type, 'coordination');
  assert.equal(fix(run({ lateOnChangeMs: 45 }))!.type, 'reading');
  assert.equal(fix(run({ fatigueMs: 70 }))!.type, 'attention');
  assert.equal(fix(run({ offsetMs: -30 }))!.type, 'feel');
  // Plateau: the same lateness on the same loop, five takes running.
  const hist: Analysis[] = [];
  for (let i = 1; i <= 4; i++) hist.push(run({ seed: i, offsetMs: 30, bars: 8 }, hist));
  assert.equal(fix(hist[3])!.plateau, false);
  const fifth = run({ seed: 5, offsetMs: 30 }, hist);
  assert.equal(fix(fifth)!.plateau, true);
  const d = buildDebrief(fifth, { history: hist });
  assert.match(d.fix.map((s) => s.text).join(' '), /Stop repeating it; change how you practise it/);
  assert.equal(d.exercise.type, 'change-method');
});

test('an improving habit is not a plateau', () => {
  const hist: Analysis[] = [];
  [60, 50, 40, 30].forEach((ms, i) => hist.push(run({ seed: i + 1, offsetMs: ms }, hist)));
  assert.equal(fix(run({ seed: 5, offsetMs: 20 }, hist))!.plateau, false);
});

test('coordination and knowledge both plausible: the Try is a 30-second probe', () => {
  const a = run({ wrong: [{ bar: 6, pitch: 70 }] });
  assert.equal(fix(a)!.probe, true);
  assert.equal(buildDebrief(a).exercise.type, 'probe');
});

// ---------- priority and the exercise ----------
test('persistence: a habit that is new ranks lower; the Fix is the top finding and the next three go behind More', () => {
  const g = { offsetMs: -30, flatVel: 70, pedal: 'through' as const, wrong: [{ bar: 6, pitch: 70 }] };
  const a1 = run({ ...g, seed: 1 });
  const clean = run({ seed: 0 });
  const a2 = run({ ...g, seed: 2 }, [a1]);
  const fresh = run({ ...g, seed: 3 }, [clean]);
  const p = (a: Analysis, id: string) => f(a, id)!.priority!;
  assert.ok(p(fresh, 'offset.mean') < p(a2, 'offset.mean'));
  const issues = a2.findings.filter((x) => x.kind === 'issue').sort((x, y) => y.priority! - x.priority!);
  assert.equal(a2.fixId, issues[0].id);
  assert.deepEqual(a2.moreIds, issues.slice(1, 4).map((x) => x.id));
});

test('the Try is computed from the loop: same chunk, same key, a slower tempo, hands as diagnosed', () => {
  const a = run({ leapBars: [2, 4, 6, 8], lateAfterLeapMs: 45 });
  const d = buildDebrief(a, { symbolAt: () => 'Dm7' });
  assert.equal(d.exercise.type, 'hands-separate');
  assert.equal(d.exercise.hands, 'L');
  assert.equal(d.exercise.launch!.chunkId, 'maj-251');
  assert.equal(d.exercise.launch!.key, 'C');
  assert.equal(d.exercise.launch!.tempo, 70);
  assert.match(d.exercise.text, /left hand alone/);
});

test('the aim is judged first', () => {
  const d = buildDebrief(run({ aim: 'time', offsetMs: -30 }));
  assert.match(d.aim!.text, /^Your aim was time\./);
  assert.match(d.aim!.text, /early/);
  const none = buildDebrief(run({ aim: 'time', bars: 2 }));
  assert.match(none.aim!.text, /Not enough yet to measure it/);
});

test('compare: this take against the last and against four weeks ago', () => {
  const old = run({ seed: 1, offsetMs: 40, noiseMs: 0, startedAt: Date.UTC(2026, 10, 1) });
  const last = run({ seed: 2, offsetMs: 30, noiseMs: 0, startedAt: Date.UTC(2026, 11, 18) }, [old]);
  const now = run({ seed: 3, offsetMs: 8, startedAt: Date.UTC(2026, 11, 20) }, [old, last]);
  const d = buildDebrief(now, { history: [old, last], now: Date.UTC(2026, 11, 20) });
  const row = d.compare.find((r) => r.label === 'Off the beat')!;
  assert.equal(row.last, '30 ms');
  assert.equal(row.month, '40 ms');
  assert.ok(f(now, 'offset.improved'));
});

test('teacher asks at most one question, from the bank, and not twice', () => {
  const d = buildDebrief(run({ offsetMs: -30 }));
  assert.equal(d.ask!.id, 'felt:1');
  assert.equal(buildDebrief(run({ offsetMs: -30 }), { answered: [{ q: 'felt:1', a: 'Rushed' }] }).ask, null);
  const w = buildDebrief(run({ wrong: [{ bar: 6, pitch: 70 }] })).ask!;
  assert.equal(w.id, 'finger:6');
});

test('perception check: how often the feel matched the numbers', () => {
  const r = perceptionCheck([
    { felt: 'Rushed', offMs: -30 }, { felt: 'Steady', offMs: 4 }, { felt: 'Dragging', offMs: -20 },
    { felt: 'Not sure', offMs: 40 }, { felt: 'Steady', offMs: 50 }, { felt: 'Dragging', offMs: 33 },
  ], 6);
  assert.deepEqual(r, { pairs: 5, matched: 3 });
});

// ---------- free play: patterns only, no errors ----------
test('free play: no reference, so no timing or pitch errors, only patterns', () => {
  const t = { ...genTake({ flatVel: 70 }), kind: 'free' as const, refId: undefined, grid: undefined };
  const a = analyseTake(t, { floorMs: 6 });
  assert.equal(a.hasRef, false);
  assert.ok(a.findings.every((x) => !x.metric.startsWith('offset') && !x.metric.startsWith('pitch')));
  assert.equal(a.bars.length, 0);
  assert.equal(fix(a)?.metric, 'vel.range');
});

// ---------- 9. perf ----------
test('analysing a five-minute take is fast', () => {
  const t = genTake({ bars: 120, bpm: 96, seed: 9, offsetMs: -20 });
  assert.ok(t.durationMs > 290_000, String(t.durationMs));
  const t0 = performance.now();
  const a = analyseTake(t, { floorMs: 6 });
  const ms = performance.now() - t0;
  assert.ok(a.metrics.onsets > 400);
  // Budget: under 300 ms on a 4x CPU throttle, so under 75 ms here.
  assert.ok(ms < 75, `${ms.toFixed(1)} ms`);
});

// ---------- the TAKE block ----------
import { takeBlock, takePacket, BLOCK_LIMIT } from '../src/core/teacher/takeblock.ts';
test('TAKE block: valid JSON in the A9.1 shape, within the size limit, keys as flats', () => {
  const t = genTake({ leapBars: [2, 4, 6, 8], lateAfterLeapMs: 45, key: 'Db', aim: 'time' });
  const a = analyseTake(t, { floorMs: 6 });
  const d = buildDebrief(a);
  const text = takeBlock(t, a, d, { question: 'Why only after leaps?' });
  assert.ok(text.startsWith('SECOND-EAR-TAKE v1\n'));
  assert.ok(text.length <= BLOCK_LIMIT);
  const j = JSON.parse(text.split('\n')[1]);
  assert.equal(j.take.key, 'Db');
  assert.equal(j.take.ref, 'chunk:maj-251');
  assert.equal(j.take.jitterMs, 6);
  assert.equal(j.findings[0].type, 'coordination');
  assert.match(j.findings[0].when, /left-hand leap/);
  assert.equal(j.ask, 'Why only after leaps?');
  assert.equal(j.bars.length, 8);
  assert.ok(takePacket(t, a, d).includes('SECOND-EAR-TAKE v1'));
});

test('TAKE block: a huge history is trimmed to fit', () => {
  const t = genTake({ offsetMs: -30 });
  const a = analyseTake(t, { floorMs: 6 });
  const d = buildDebrief(a);
  const hist = Array.from({ length: 3 }, () => a);
  assert.ok(takeBlock(t, a, d, { history: hist }).length <= BLOCK_LIMIT);
});

test('TAKE block: the pedals are reported as data, and absent when none moved', () => {
  const t = genTake({ pedal: 'clean' });
  const a = analyseTake(t, { floorMs: 6 });
  const j = JSON.parse(takeBlock(t, a, buildDebrief(a)).split('\n')[1]);
  assert.ok(j.pedal && j.pedal.presses > 0);
  assert.equal(j.pedal.mode, 'switch');
  assert.ok(Array.isArray(j.pedal.range));
  const t2 = genTake({});
  const a2 = analyseTake(t2, { floorMs: 6 });
  assert.equal(JSON.parse(takeBlock(t2, a2, buildDebrief(a2)).split('\n')[1]).pedal, undefined);
});
