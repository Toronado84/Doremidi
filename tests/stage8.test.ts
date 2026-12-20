// Stage 8: form, fading chart, ladder, hear the function, voicing deck, piece takes with a grid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formGrid, specOf, shownChords, ladderOf, toggleRung, withBoss, RUNGS } from '../src/core/form.ts';
import { ask, levelAfter, LEVELS, feedback, funcById } from '../src/core/hear.ts';
import { newDeck, review, dueCards, checkCard, showNotes, chordFor, VOICINGS, cardId } from '../src/core/deck.ts';
import { pieceFromObject } from '../src/core/piece.ts';
import { gridRefFor } from '../src/core/teacher/reference.ts';
import { analyseTake } from '../src/core/teacher/analyse.ts';
import { genTake } from './helpers/takegen.ts';

const mk = (chords: string[][], extra: object = {}) => pieceFromObject({ v: 1, id: 'p', title: 'Synthetic form', kind: 'chart', key: 'C', time: '4/4', tempo: 100, feel: 'swing', bars: chords.map((c, i) => ({ n: i + 1, chords: c, rh: '', lh: '', conf: 'sure' })), ...extra } as never, 'p');
const eight = mk([['Dm7'], ['G7'], ['Cmaj7'], ['Cmaj7'], ['Am7'], ['D7'], ['G6'], ['Gsus4']]);

test('formGrid: one chorus in play order, rare chords become their nearest of the four', () => {
  const g = formGrid(eight);
  assert.equal(g.length, 8);
  assert.deepEqual(g[0], [{ root: 2, quality: 'm7' }]);
  assert.equal(g[6][0].quality, 'maj7');   // G6
  assert.equal(specOf('Cdim7')!.quality, 'm7b5');
  assert.equal(specOf('xyz'), null);
});
test('formGrid follows the roadmap', () => {
  const p = mk([['C'], ['F'], ['G7'], ['C']], { sections: { A: [1, 2], B: [3, 4] }, roadmap: ['A', 'A', 'B'] });
  assert.equal(formGrid(p).length, 6);
});
test('fading chart: full, odd bars, signposts, gone', () => {
  assert.deepEqual(shownChords(eight, 2, 0), ['G7']);
  assert.deepEqual(shownChords(eight, 2, 1), []);
  assert.deepEqual(shownChords(eight, 3, 1), ['Cmaj7']);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => shownChords(eight, n, 2).length), [1, 0, 0, 0, 1]);
  assert.deepEqual([1, 5].map((n) => shownChords(eight, n, 3).length), [0, 0]);
});
test('ladder: eight rungs, current is the first not done, cleared when all are', () => {
  assert.equal(RUNGS.length, 8);
  let l = ladderOf({ layersDone: ['hear', 'bones'] });
  assert.equal(l.current!.id, 'shells');
  assert.equal(l.cleared, false);
  assert.equal(ladderOf({ layersDone: RUNGS.map((r) => r.id) }).cleared, true);
  assert.deepEqual(toggleRung(['hear'], 'hear'), []);
  assert.deepEqual(toggleRung(undefined, 'bones'), ['bones']);
});
test('boss tune: only one at a time', () => {
  const a = mk([['C']]), b = { ...mk([['F']]), id: 'q' };
  const r = withBoss([{ ...a, boss: true }, b], 'q');
  assert.deepEqual(r.map((x) => !!x.boss), [false, true]);
  assert.deepEqual(withBoss(r, null).map((x) => !!x.boss), [false, false]);
});
test('hear the function: question shape, no repeat, level rises after 7 of 8, never falls', () => {
  let s = 3; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let q = ask(0, rnd);
  for (let i = 0; i < 30; i++) { const n = ask(0, rnd, q); assert.notEqual(n.answer, q.answer); assert.ok(LEVELS[0].includes(n.answer)); q = n; }
  assert.equal(q.cadence.length, 3);
  const hist = (ok: number) => Array.from({ length: 8 }, (_, i) => ({ ok: i < ok, level: 0 }));
  assert.equal(levelAfter(0, hist(7)), 1);
  assert.equal(levelAfter(0, hist(6)), 0);
  assert.equal(levelAfter(1, hist(0).map((h) => ({ ...h, level: 1 }))), 1);
  assert.match(feedback({ ...q, answer: 'V' }, 'IV'), /It was V7/);
  assert.equal(funcById('V').quality, '7');
});
test('voicing deck: 20 cards, review moves boxes and due dates, never negative', () => {
  const d = newDeck('2026-01-01');
  assert.equal(d.length, VOICINGS.length * 4);
  let c = d[0];
  c = review(c, true, '2026-01-01'); assert.equal(c.box, 1); assert.equal(c.due, '2026-01-02');
  c = review(c, true, '2026-01-02'); assert.equal(c.due, '2026-01-05');
  c = review(c, false, '2026-01-05'); assert.equal(c.box, 1); assert.equal(c.due, '2026-01-05');
  assert.equal(review(d[1], false, '2026-01-01').box, 0);
  assert.equal(dueCards([c, { ...d[1], due: '2026-02-01' }], '2026-01-05').length, 1);
});
test('voicing deck: judging a card', () => {
  const c = newDeck('2026-01-01').find((x) => x.id === cardId('rootlessA', 'm7'))!;
  const chord = { root: 2, quality: 'm7' as const };            // Dm7: F A C E
  assert.deepEqual(checkCard(c, chord, [53, 57, 60, 64]), { ready: true, ok: true, fix: '' });
  assert.equal(checkCard(c, chord, [50, 53, 57, 60]).ok, false);   // root D added
  assert.match(checkCard(c, chord, [50, 53, 57, 60]).fix, /Leave it out/);
  assert.match(checkCard(c, chord, [57, 60, 64, 65]).fix, /bottom/);
  assert.equal(checkCard(c, chord, [53, 57]).ready, false);
  const notes = showNotes(c, chord);
  assert.equal(checkCard(c, chord, notes).ok, true);
  const b = newDeck('2026-01-01').find((x) => x.id === cardId('rootlessB', '7'))!;
  const g7 = { root: 7, quality: '7' as const };                 // G7: F A B E
  assert.equal(checkCard(b, g7, showNotes(b, g7)).ok, true);
  assert.equal(chordFor(c, () => 0).key, 'C');
});
test('a take over a piece has a grid, and improvising over it measures the form', () => {
  const base = genTake({ aim: 'improv' });
  const grid = formGrid(eight).slice(0, 4);
  const t = { ...base, refId: 'piece:p', gridChords: grid };
  const ref = gridRefFor(t)!;
  assert.equal(ref.chunkId, 'piece');
  const a = analyseTake(t, { floorMs: 6 });
  assert.ok(a.metrics.improv!.form.choruses >= 2);
  // a piece take without gridChords stays a take with no reference
  assert.equal(gridRefFor({ ...base, refId: 'piece:p' }), null);
});
