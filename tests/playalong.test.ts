import test from 'node:test';
import assert from 'node:assert/strict';
import { Matcher, Waiter, scoreOf, summariseTime, summariseWait } from '../src/core/playalong.ts';
import { pieceFromObject } from '../src/core/piece.ts';

const piece = pieceFromObject({
  title: 'Synthetic', kind: 'lead', key: 'C', time: '4/4', tempo: 120, feel: 'straight',
  sections: { A: [1, 3] }, roadmap: ['A'],
  bars: [
    { n: 1, chords: ['Cmaj7'], rh: 'E5/1 G5/1 C6/2', lh: 'C3/4', conf: 'sure' },
    { n: 2, chords: ['Dm7'], rh: 'r/1 D5/1 F5/1 A5/1', lh: '', conf: 'sure' },
    { n: 3, chords: ['G7'], rh: '[B4 D5]/2 ~[B4 D5]/2', lh: '', conf: 'sure' },
  ],
}, 'x');

test('score: range, hands and ties', () => {
  const s = scoreOf(piece, [1, 3], 'rh');
  assert.equal(s.totalBeats, 12);
  assert.deepEqual(s.targets.map((t) => t.beat), [0, 1, 2, 5, 6, 7, 8]);
  assert.deepEqual(s.targets[6].notes, [71, 74]);
  assert.equal(s.targets[6].beats, 4, 'the tied chord is one long target');
  assert.equal(scoreOf(piece, [2, 2], 'rh').targets[0].beat, 1);
  const both = scoreOf(piece, [1, 1], 'both');
  assert.deepEqual(both.targets[0].notes, [48, 76]);
  assert.equal(scoreOf(piece, [1, 1], 'lh').targets.length, 1);
});

test('time mode: hits, early and late, and what it says', () => {
  const s = scoreOf(piece, [1, 1], 'rh');
  const m = new Matcher(s, 500);
  assert.equal(m.press(76, 20), 0);
  assert.equal(m.press(79, 540), 1);
  assert.equal(m.press(70, 900), null, 'a wrong note matches nothing');
  m.sweep(5000);
  assert.equal(m.statusOf(0), 'hit');
  assert.equal(m.statusOf(2), 'miss');
  const r = summariseTime(m);
  assert.equal(r.hit, 2);
  assert.equal(r.total, 3);
  assert.equal(r.meanOffMs, 30);
  assert.match(r.lines.join(' '), /2 of 3/);
});

test('time mode: a note outside the window does not count, and a chord needs every note', () => {
  const s = scoreOf(piece, [3, 3], 'rh');
  const m = new Matcher(s, 500);
  assert.equal(m.press(71, 600), null);
  m.press(71, 10);
  assert.equal(m.statusOf(0), 'part');
  m.press(74, 30);
  assert.equal(m.statusOf(0), 'hit');
});

test('wait mode holds until the right notes are played', () => {
  const w = new Waiter(scoreOf(piece, [1, 3], 'rh'));
  assert.equal(w.press(60), 'wrong');
  assert.equal(w.press(76), 'advance');
  assert.equal(w.i, 1);
  assert.equal(w.press(79), 'advance');
  for (const n of [84, 74, 77, 81]) w.press(n);
  assert.equal(w.press(71), 'ok');
  assert.equal(w.press(74), 'advance');
  assert.equal(w.done, true);
  assert.equal(w.press(1), 'done');
  const lines = summariseWait(w).join(' ');
  assert.match(lines, /first time/);
  assert.doesNotMatch(lines, /wrong!|fail|bad/i);
});
