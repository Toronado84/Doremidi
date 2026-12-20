import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSymbol, voiceDegrees, chordPcs } from '../src/core/symbols.ts';
import { CHUNKS, chunkById, realise, chordAtBeat, chunkSymbols } from '../src/core/chunks.ts';
import { weekOf, nextPair, proposeSet } from '../src/core/set.ts';
import { importBlocks, hasBlock, normKey } from '../src/core/blocks.ts';
import { buildDay, DAY_SPLIT } from '../src/core/session.ts';
import { COURSE } from '../src/core/course.ts';
import { record, newItem, itemId, type MasteryMap } from '../src/core/mastery.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');

test('symbols: parse and display', () => {
  const d = (s: string) => parseSymbol(s)?.display;
  assert.equal(d('Cmaj7'), 'C∆7');
  assert.equal(d('Bm7b5'), 'Bø7');
  assert.equal(d('E7b9'), 'E7♭9');
  assert.equal(d('C/E'), 'C/E');
  assert.equal(parseSymbol('Hm7'), null);
  assert.equal(parseSymbol('Cmaj7')!.degrees.includes('7'), true);
  assert.deepEqual(chordPcs(parseSymbol('G7')!).sort((a, b) => a - b), [2, 5, 7, 11]);
});

test('symbols: voicing moves smoothly and stays in band', () => {
  const dm = voiceDegrees(parseSymbol('Dm9')!, ['b3', '5', 'b7', '9'], null);
  const g = voiceDegrees(parseSymbol('G13')!, ['b7', '9', '3', '13'], dm.notes);
  for (const n of [...dm.notes, ...g.notes]) assert.ok(n >= 48 && n <= 76);
  const moved = dm.notes.reduce((s, n, i) => s + Math.abs(n - g.notes[i]), 0);
  assert.ok(moved <= 6, `moved ${moved}`);
});

test('chunks: realised in every key, beats pick the right chord', () => {
  assert.equal(new Set(CHUNKS.map((c) => c.id)).size, CHUNKS.length);
  for (const u of COURSE) for (const id of u.chunks) assert.ok(chunkById(id), id);
  const ii = realise(chunkById('maj-251')!, 'F');
  assert.deepEqual(chunkSymbols(chunkById('maj-251')!, 'F', 'flat'), ['Gm7', 'C7', 'F∆7', 'F∆7']);
  assert.equal(chordAtBeat(ii, 1, 1), null);
  assert.equal(chordAtBeat(ii, 2, 1)!.root, 7);
  assert.equal(chordAtBeat(ii, 6, 3)!.root, 7); // loops round
  const two = CHUNKS.find((c) => c.bars.some((b) => b.length === 2))!;
  const bars = realise(two, 'C');
  const i = bars.findIndex((b) => b.length === 2);
  assert.notDeepEqual(chordAtBeat(bars, i + 2, 1), chordAtBeat(bars, i + 2, 3));
});

test('set: week starts Monday, keys walk the cycle', () => {
  assert.equal(weekOf(new Date(2026, 11, 17)), '2026-12-14'); // Thursday
  assert.equal(weekOf(new Date(2026, 11, 14)), '2026-12-14');
  assert.equal(weekOf(new Date(2026, 11, 20)), '2026-12-14'); // Sunday
  assert.deepEqual(nextPair(null), ['C', 'F']);
  assert.deepEqual(nextPair('G'), ['C', 'F']);
  const m: MasteryMap = new Map();
  const a = proposeSet(m, 1, '2026-12-14', null);
  assert.deepEqual(a.keys, ['C', 'F']);
  assert.ok(COURSE[0].chunks.includes(a.chunk));
  const b = proposeSet(m, 1, '2026-12-21', a);
  assert.deepEqual(b.keys, ['Bb', 'Eb']);
  assert.deepEqual(proposeSet(m, 1, '2026-12-14', a).keys, a.keys);
});

test('set: the least practised chunk is chosen', () => {
  const m: MasteryMap = new Map();
  for (const k of ['C', 'F'] as const) {
    let it = newItem('chunk:maj-251', k);
    for (const date of ['2026-12-01', '2026-12-02']) it = record(it, { date, accuracy: 1, medianMs: null, reps: 8 }).item;
    m.set(itemId('chunk:maj-251', k), it);
  }
  assert.notEqual(proposeSet(m, 1, '2026-12-14', null).chunk, 'maj-251');
});

test('blocks: three good lessons import', () => {
  for (const f of ['lesson-guide-tones.txt', 'lesson-shells.txt', 'lesson-by-ear.txt']) {
    const [r] = importBlocks(fx(f));
    assert.equal(r.type, 'LESSON');
    assert.ok(r.ok, f + ': ' + (!r.ok ? r.error : ''));
  }
  const [g] = importBlocks(fx('lesson-guide-tones.txt'));
  assert.ok(g.ok && g.type === 'LESSON' && g.data.steps.length === 8);
});

test('blocks: bad lessons are refused with a reason', () => {
  const [a] = importBlocks(fx('bad-degree.txt'));
  assert.ok(!a.ok && /b7 is not in C∆7/.test(a.error), !a.ok ? a.error : '');
  const [b] = importBlocks(fx('bad-drill.txt'));
  assert.ok(!b.ok && /not in the course map/.test(b.error));
});

test('blocks: note names and MIDI numbers are never accepted', () => {
  const t = 'SECOND-EAR-LESSON v1 {"id":"x","title":"x","unit":1,"chapter":"Ch 1","minutes":5,"key":"C","tempo":80,"steps":[{"t":"play","kind":"chord","chord":"C7","degrees":["3"],"say":"x","notes":[60,64]}]}';
  const [r] = importBlocks(t);
  assert.ok(!r.ok && /"notes" is not accepted/.test(r.error));
});

test('blocks: SET, REPLY, PLAN and mixed text', () => {
  const set = 'chat first\nSECOND-EAR-SET v1\n{"week_of":"2026-12-14","chapter":"Levine Ch 2 · The Major Modes and II-V-I","tune":"Tune Up","chunk":"maj-251","phrase_hint":"Two bars over the ii-V.","keys":["D","G"],"note":""}\nthanks';
  const [s] = importBlocks(set);
  assert.ok(s.ok && s.type === 'SET' && s.data.chapterN === 2 && s.data.keys[1] === 'G');
  const bad = importBlocks(set.replace('maj-251', 'nope'))[0];
  assert.ok(!bad.ok);
  const reply = 'SECOND-EAR-REPLY v1 {"take":"","win":"a","fix":"b","try":"c","why":"d","drill":{"id":"u1.guide.move","key":"F#","tempo":90}}';
  const [r] = importBlocks(reply);
  assert.ok(r.ok && r.type === 'REPLY' && r.data.drill.key === 'Gb');
  assert.equal(importBlocks(set + '\n' + reply).length, 2);
  assert.ok(hasBlock(reply) && !hasBlock('hello'));
  assert.equal(normKey('C#'), 'Db');
  const [song] = importBlocks('SECOND-EAR-SONG v1 {"title":"x"}');
  assert.ok(!song.ok && /Stage 4/.test(song.error));
});

test('day: minutes split as Amendment 3 lays out', () => {
  const m: MasteryMap = new Map();
  const set = proposeSet(m, 1, '2026-12-14', null);
  for (const min of [2, 10, 20, 30]) {
    const p = buildDay(m, set, min);
    const total = p.segments.reduce((s, x) => s + x.minutes, 0) + (p.closeMinutes ?? 0);
    assert.equal(total, min, `${min}`);
    assert.equal(DAY_SPLIT[min].reduce((a, b) => a + b, 0), min);
  }
  const two = buildDay(m, set, 2);
  assert.deepEqual(two.segments.map((s) => s.kind), ['warmup', 'play']);
  assert.equal(two.segments[1].items[0].record, false);
  const twenty = buildDay(m, set, 20);
  assert.deepEqual(twenty.segments.map((s) => s.kind), ['warmup', 'learn', 'language', 'play']);
  assert.equal(twenty.segments[2].items[0].key, set.keys[0]);
  assert.equal(twenty.segments[3].items[0].key, set.keys[1]);
  assert.equal(twenty.segments[3].items[0].chunk, set.chunk);
});

test('day: a lesson in progress becomes Learn; a plan for this week steers warm-up', () => {
  const m: MasteryMap = new Map();
  const set = proposeSet(m, 1, '2026-12-14', null);
  const p = buildDay(m, set, 10, { lesson: { id: 'x', title: 'X', step: 3 } });
  assert.equal(p.segments[1].lesson?.step, 3);
  const plan = { week_of: '2026-12-14', warmup: [{ skill: 'u1.iivi', key: 'Eb' as const }, { skill: 'u1.guide', key: 'Ab' as const }], drills: [] };
  const w = buildDay(m, set, 20, { plan }).segments[0].items.map((i) => `${i.skill}|${i.key}`);
  assert.ok(w.includes('u1.iivi|Eb') && w.includes('u1.guide|Ab'));
  const stale = buildDay(m, set, 20, { plan: { ...plan, week_of: '2026-12-07' } }).segments[0].items.map((i) => i.skill);
  assert.ok(!stale.includes('u1.iivi'));
});

test('graph: builds on and used in', async () => {
  const { buildGraph, buildsOn, usedIn, tuneId } = await import('../src/core/graph.ts');
  const [l] = importBlocks(fx('lesson-guide-tones.txt'));
  assert.ok(l.ok && l.type === 'LESSON');
  const g = buildGraph([], [l.data]);
  const on = buildsOn(g, 'lesson:guide-tones-ii-v-i').map((n) => n.id);
  assert.ok(on.includes('ch:2') && on.includes('u1.guide'));
  assert.ok(usedIn(g, 'chunk:maj-251').some((n) => n.id === tuneId('Tune Up')));
  assert.ok(usedIn(g, 'u1.guide').some((n) => n.id === 'lesson:guide-tones-ii-v-i'));
  for (const x of g.links) assert.ok(g.nodes.has(x.from) && g.nodes.has(x.to));
});

test('storage: audio never leaves the phone', async () => {
  const { EXPORTED, STORES, DB_VERSION } = await import('../src/store/db.ts');
  assert.equal(DB_VERSION, 3);
  assert.ok(STORES.includes('audioRefs') && !EXPORTED.includes('audioRefs'));
  for (const s of ['lessons', 'sets', 'songs', 'phrases', 'nodes', 'links', 'monthlyTakes'] as const) assert.ok(EXPORTED.includes(s));
});

test('coach formats: the doc matches the app', async () => {
  const { coachFormats } = await import('../src/core/formats.ts');
  assert.equal(readFileSync(new URL('../docs/coach-formats.md', import.meta.url), 'utf8'), coachFormats());
});

test('voicings read each chord in its own quality', async () => {
  const { fitVoicing } = await import('../src/core/symbols.ts');
  assert.deepEqual(fitVoicing(parseSymbol('Dm7')!, ['3', '7']), ['b3', 'b7']);
  assert.deepEqual(fitVoicing(parseSymbol('Cmaj7')!, ['3', '7']), ['3', '7']);
  assert.equal(fitVoicing(parseSymbol('C')!, ['3', '7']), null);
  const [g] = importBlocks(fx('lesson-guide-tones.txt'));
  assert.ok(g.ok && g.type === 'LESSON');
  for (const s of g.data.steps) if ('warn' in s) assert.equal(s.warn, null);
});
