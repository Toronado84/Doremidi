import test from 'node:test';
import assert from 'node:assert/strict';
import { alongRoute, dragSelect, isWhole, label, moveHandle, readPicked, single, tapBar } from '../src/core/selection.ts';
import { parseRoute } from '../src/core/routes.ts';

test('a single bar, a drag and a reverse drag', () => {
  assert.deepEqual(single(5, 32), { from: 5, to: 5 });
  assert.deepEqual(dragSelect(5, 8, 32), { from: 5, to: 8 });
  assert.deepEqual(dragSelect(8, 5, 32), { from: 5, to: 8 }, 'dragging backwards gives the same range');
  assert.deepEqual(dragSelect(0, 99, 32), { from: 1, to: 32 }, 'clamped to the piece');
});

test('handles move one end and never invert', () => {
  const s = { from: 5, to: 8 };
  assert.deepEqual(moveHandle(s, 'end', 12, 32), { from: 5, to: 12 });
  assert.deepEqual(moveHandle(s, 'start', 2, 32), { from: 2, to: 8 });
  assert.deepEqual(moveHandle(s, 'start', 10, 32), { from: 8, to: 10 }, 'dragging the start past the end swaps');
  assert.deepEqual(moveHandle(s, 'end', 3, 32), { from: 3, to: 5 });
});

test('two taps make a range; a tap on a range starts again; clearing is null', () => {
  assert.deepEqual(tapBar(null, 4, 32), { from: 4, to: 4 });
  assert.deepEqual(tapBar({ from: 4, to: 4 }, 9, 32), { from: 4, to: 9 });
  assert.deepEqual(tapBar({ from: 4, to: 4 }, 4, 32), { from: 4, to: 4 });
  assert.deepEqual(tapBar({ from: 4, to: 9 }, 12, 32), { from: 12, to: 12 });
  assert.equal(isWhole(null, 32), true);
  assert.equal(isWhole({ from: 1, to: 32 }, 32), true);
  assert.equal(isWhole({ from: 2, to: 32 }, 32), false);
});

test('labels', () => {
  assert.equal(label({ from: 5, to: 8 }), 'Bars 5 to 8');
  assert.equal(label({ from: 5, to: 5 }), 'Bar 5');
});

test('what is remembered is read back safely', () => {
  assert.deepEqual(readPicked({ from: 8, to: 5, hand: 'rh', speed: 70, loop: true }, 32), { from: 5, to: 8, hand: 'rh', speed: 70, loop: true });
  assert.deepEqual(readPicked({ from: 2, to: 3, hand: 'x', speed: 33 }, 32), { from: 2, to: 3, hand: 'both', speed: 85, loop: false });
  assert.equal(readPicked(null, 32), null);
  assert.equal(readPicked({ from: 'a' }, 32), null);
  assert.deepEqual(readPicked({ from: 1, to: 50 }, 8)?.to, 8);
});

test('the play-along route round-trips through the router', () => {
  const r = parseRoute(alongRoute('piece-abc', { from: 5, to: 8 }, 'both'));
  assert.equal(r.dest, 'play');
  assert.equal(r.sub, 'along');
  assert.equal(r.arg, 'piece-abc/5-8/both');
  assert.equal(r.redirected, false);
});
