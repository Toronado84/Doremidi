// Stage 8: improvisation metrics (A4.7) on hand-made lines over a synthetic grid. No real playing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { improvMetrics, rutOf, gramText } from '../src/core/teacher/metrics/improv.ts';
import { chunkById, realise } from '../src/core/chunks.ts';
import type { GridRef } from '../src/core/teacher/reference.ts';
import type { Note } from '../src/core/teacher/notes.ts';
import { analyseTake } from '../src/core/teacher/analyse.ts';
import { genTake } from './helpers/takegen.ts';

const BEAT = 500;
const ref: GridRef = { kind: 'grid', beatMs: BEAT, startMs: 0, countInBars: 1, loopBars: 8, chunkId: 'maj-251', key: 'C', bars: realise(chunkById('maj-251')!, 'C') };
/** A right-hand note at a position in beats after the count-in. */
const nt = (pos: number, pitch: number, len = 0.4): Note => ({ pitch, channel: 0, port: 0, onVel: 80, tOn: (pos + 4) * BEAT, tOffFinger: (pos + 4 + len) * BEAT, tOffSounding: (pos + 4 + len) * BEAT, pedalAtOn: { sustain: 0, sostenuto: 0, soft: 0 }, hand: 'R' });
// maj-251 in C, bars: Dm7, G7, Cmaj7, Cmaj7 repeating.
test('strong beats on chord tones, and the 3rd or 7th at each change', () => {
  const good = [nt(0, 77), nt(2, 72), nt(4, 71), nt(6, 74), nt(8, 76), nt(10, 72), nt(12, 76), nt(14, 79)];  // F, C, B(3rd of G7), D, E, C, E, G
  const m = improvMetrics(good, ref);
  assert.equal(m.ctStrong.of, 8);
  assert.ok(m.ctStrong.yes >= 7);
  assert.ok(m.guide.of >= 2 && m.guide.yes >= 2);
  const bad = [nt(0, 74), nt(2, 74), nt(4, 74), nt(6, 74), nt(8, 74), nt(10, 74), nt(12, 74), nt(14, 74)];
  const mb = improvMetrics(bad, ref);
  assert.ok(mb.ctStrong.yes < mb.ctStrong.of);
});
test('approach notes, outside notes and whether they resolved', () => {
  // beat 0 over Dm7: E♭? use C# (61+12=73) approaching D (74) by a half step on the way
  const m = improvMetrics([nt(0, 73, 0.4), nt(0.5, 74), nt(1, 77), nt(1.5, 78), nt(2, 79)], ref);
  assert.equal(m.approach.count >= 1, true);
  assert.ok(m.outside.count >= 1);
  assert.ok(m.outside.resolved >= 1);
});
test('phrases starting on beat 1 only, rests, rhythm vocabulary and entropy', () => {
  const l: Note[] = [];
  for (let p = 0; p < 6; p++) { const s = p * 4; l.push(nt(s, 72), nt(s + 0.5, 74), nt(s + 1, 76)); }
  const m = improvMetrics(l, ref);
  assert.equal(m.startBeat.allOnOne, true);
  assert.ok(m.space.restShare > 0.3);
  assert.ok(m.rhythm.vocab['8th'] >= 6);
  const mixed: Note[] = [];
  let pos = 0;
  for (const g of [0.5, 1, 0.5, 0.75, 0.25, 1.5, 0.5, 1, 0.33, 0.33]) { mixed.push(nt(pos, 72 + (mixed.length % 5))); pos += g; }
  assert.ok(improvMetrics(mixed, ref).rhythm.entropy > improvMetrics(l, ref).rhythm.entropy - 0.0001);
});
test('motif and contour', () => {
  const l = [nt(0, 72), nt(0.5, 74), nt(1, 76), nt(1.5, 72), nt(2, 74), nt(2.5, 76), nt(3, 72), nt(3.5, 74), nt(4, 76), nt(4.5, 79)];
  const m = improvMetrics(l, ref);
  assert.ok(m.motif.repeated.length >= 1);
  assert.equal(m.contour.range, 7);
  assert.ok(m.contour.turns >= 2);
});
test('rut: the same shape in 4 takes, never from fewer', () => {
  const g = ['2,2,-4', '1,2,3'];
  assert.equal(rutOf(g, [['2,2,-4'], ['2,2,-4']]), null);
  assert.deepEqual(rutOf(g, [['2,2,-4'], ['2,2,-4'], ['2,2,-4']]), { seq: '2,2,-4', takes: 4 });
  assert.equal(gramText('2,2,-4'), '+2 +2 -4');
});
test('analyseTake with the improvise aim reports improv metrics; without it, none', () => {
  const t = genTake({ aim: 'improv' });
  const a = analyseTake(t, { floorMs: 6 });
  assert.ok(a.metrics.improv && a.metrics.improv.n > 8);
  assert.equal(analyseTake(genTake({}), { floorMs: 6 }).metrics.improv, undefined);
});

// ---------- auto-tagging ----------
import { tagsOf, tagLine, qualityOf } from '../src/core/tags.ts';
import { pieceFromObject } from '../src/core/piece.ts';
import { CHUNKS } from '../src/core/chunks.ts';
import { parseSymbol } from '../src/core/symbols.ts';
const mk = (chords: string[][]) => pieceFromObject({ v: 1, id: 'p', title: 'Synthetic tags', kind: 'chart', key: 'C', time: '4/4', tempo: 100, feel: 'swing', bars: chords.map((c, i) => ({ n: i + 1, chords: c, rh: '', lh: '', conf: 'sure' })) } as never, 'p');
test('the library has about twenty chunks', () => { assert.equal(CHUNKS.length, 20); assert.equal(new Set(CHUNKS.map((c) => c.id)).size, 20); });
test('qualityOf maps rich symbols to the four qualities', () => {
  const q = (s: string) => qualityOf(parseSymbol(s)!);
  assert.deepEqual(['Cmaj9', 'Dm9', 'G13', 'Bm7b5', 'C6', 'Cdim7', 'Csus4'].map(q), ['maj7', 'm7', '7', 'm7b5', 'maj7', null, null]);
});
test('a ii-V-I in any key is found, with its bars', () => {
  const p = mk([['Fm7'], ['Bb7'], ['Ebmaj7'], ['Ebmaj7'], ['Am7'], ['D7'], ['Gmaj7'], ['Gmaj7']]);
  const t = tagsOf(p);
  const m = t.find((x) => x.chunkId === 'maj-251')!;
  assert.ok(m);
  assert.deepEqual(m.at.map((a) => [a.from, a.to]), [[1, 4], [5, 8]]);
  assert.match(tagLine(t), /Major ii-V-I/);
});
test('a longer chunk hides the shorter one inside it, and an unknown chord breaks a match', () => {
  const blues = mk([['C7'], ['F7'], ['C7'], ['C7'], ['F7'], ['F7'], ['C7'], ['A7'], ['Dm7'], ['G7'], ['C7', 'A7'], ['Dm7', 'G7']]);
  const ids = tagsOf(blues).map((x) => x.chunkId);
  assert.ok(ids.includes('blues-1-4') && ids.includes('blues-9-12'));
  const broken = mk([['Dm7'], ['Gsus4'], ['Cmaj7'], ['Cmaj7']]);
  assert.equal(tagsOf(broken).some((x) => x.chunkId === 'maj-251'), false);
});
