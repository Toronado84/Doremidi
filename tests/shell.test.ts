// Stage 4: route aliases, history push on overlays, the slider's behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, layoutOf, destinationOf, DESTINATIONS } from '../src/core/routes.ts';
import { Overlays, type HistoryLike } from '../src/core/overlays.ts';
import {
  TEMPO, SPEED, SWING, LEVEL, fromDrag, stepBy, quantise, parseEntry, valueText, keyValue, tapTempo, loopRange, detentFor,
} from '../src/core/slider.ts';

test('route aliases: the five old routes redirect', () => {
  const cases: [string, string][] = [
    ['#/woodshed', 'library/course'], ['#/progress', 'you'], ['#/live', 'play'],
    ['#/lessons', 'library/lessons'], ['#/diagnostics', 'drawer/diagnostics'], ['#/settings', 'drawer/settings'],
  ];
  for (const [from, to] of cases) {
    const r = parseRoute(from);
    assert.equal(r.canonical, to, from);
    assert.ok(r.redirected, from);
  }
  assert.equal(parseRoute('#/lessons/abc').canonical, 'library/lessons/abc');
  assert.equal(parseRoute('#/lessons/abc').arg, 'abc');
});

test('route map: every documented route parses to itself', () => {
  for (const h of ['today', 'play', 'play/free', 'play/drill/ii-v-i', 'play/loop/ii-v-i-major', 'library', 'library/pieces', 'library/tunes',
    'library/lessons', 'library/chunks', 'library/course', 'you', 'you/tendencies', 'you/skills', 'you/takes', 'you/goals', 'you/notebook',
    'drawer/settings', 'drawer/diagnostics', 'drawer/import', 'drawer/data', 'take/take-abc']) {
    const r = parseRoute(`#/${h}`);
    assert.equal(r.canonical, h);
    assert.ok(!r.redirected, h);
  }
  assert.equal(parseRoute('#/take/take-abc').arg, 'take-abc');
});

test('route map: junk and empty go Today; unknown sub-routes go to the destination', () => {
  assert.equal(parseRoute('').canonical, 'today');
  assert.equal(parseRoute('#/nonsense').canonical, 'today');
  assert.equal(parseRoute('#/you/zzz').canonical, 'you');
  assert.equal(parseRoute('#/take').canonical, 'you/takes');
});

test('four destinations, always in the same order', () => {
  assert.deepEqual([...DESTINATIONS], ['today', 'play', 'library', 'you']);
  assert.equal(destinationOf(parseRoute('#/take/x')), 'you');
  assert.equal(destinationOf(parseRoute('#/drawer/settings'), 'play'), 'play');
});

test('layout classes: a phone on the piano is compact landscape', () => {
  assert.equal(layoutOf(412, 915), 'compact-portrait');
  assert.equal(layoutOf(915, 412), 'compact-landscape');
  assert.equal(layoutOf(800, 1200), 'medium');
  assert.equal(layoutOf(1280, 800), 'medium');
});

class FakeHistory implements HistoryLike {
  entries: unknown[] = [null]; i = 0; onpop: () => void = () => {};
  pushState(s: unknown) { this.entries = this.entries.slice(0, this.i + 1); this.entries.push(s); this.i++; }
  back() { this.go(-1); }
  go(d: number) { this.i = Math.max(0, this.i + d); queueMicrotask(() => this.onpop()); }
}
const settle = () => new Promise((r) => setTimeout(r, 0));

test('overlays: opening a sheet pushes a history entry, and back closes the sheet first', async () => {
  const hist = new FakeHistory();
  const ov = new Overlays(hist, () => '#/play');
  hist.onpop = () => ov.popstate();
  let closed = 0;
  ov.push(() => closed++);
  assert.equal(hist.i, 1);
  assert.equal(ov.depth, 1);
  hist.back();                       // the system back gesture
  await settle();
  assert.equal(closed, 1);
  assert.equal(ov.depth, 0);
  assert.equal(hist.i, 0, 'still on the same screen');
});

test('overlays: a sheet closed by its own button pops its entry without closing twice', async () => {
  const hist = new FakeHistory();
  const ov = new Overlays(hist, () => '#/play');
  hist.onpop = () => ov.popstate();
  let closed = 0;
  const h = ov.push(() => closed++);
  h.release();
  await settle();
  assert.equal(closed, 0, 'the owner closed it; close() is not called again');
  assert.equal(hist.i, 0);
  assert.equal(ov.depth, 0);
});

test('overlays: stacked sheets close top-first, one back each', async () => {
  const hist = new FakeHistory();
  const ov = new Overlays(hist, () => '#/today');
  hist.onpop = () => ov.popstate();
  const order: string[] = [];
  ov.push(() => order.push('drawer'));
  ov.push(() => order.push('sheet'));
  hist.back(); await settle();
  assert.deepEqual(order, ['sheet']);
  hist.back(); await settle();
  assert.deepEqual(order, ['sheet', 'drawer']);
  assert.equal(hist.i, 0);
});

test('overlays: a link inside the drawer closes it, then navigates', async () => {
  const hist = new FakeHistory();
  const ov = new Overlays(hist, () => '#/today');
  hist.onpop = () => ov.popstate();
  let closed = 0, went = 0;
  ov.push(() => closed++);
  ov.closeAllThen(() => went++);
  await settle();
  assert.equal(closed, 1);
  assert.equal(went, 1);
  assert.equal(hist.i, 0);
});

test('slider: a drag snaps to a detent and says so; away from one it follows the step', () => {
  assert.deepEqual(fromDrag(SPEED, 84), { value: 85, snapped: true });
  assert.deepEqual(fromDrag(SPEED, 92.4), { value: 92, snapped: false });
  assert.equal(detentFor(TEMPO, 101), 100);
  assert.deepEqual(fromDrag(TEMPO, 111), { value: 111, snapped: false });
  assert.deepEqual(fromDrag(SWING, 27), { value: 25, snapped: true });
});

test('slider: steppers move one step and stop at the ends', () => {
  assert.equal(stepBy(TEMPO, 100, 1), 101);
  assert.equal(stepBy(TEMPO, 40, -1), 40);
  assert.equal(stepBy(TEMPO, 200, 1), 200);
  assert.equal(stepBy(SWING, 50, 1), 55);
});

test('slider: number entry, reset value, aria text', () => {
  assert.equal(parseEntry(TEMPO, '132'), 132);
  assert.equal(parseEntry(TEMPO, '999'), 200);
  assert.equal(parseEntry(TEMPO, 'abc'), null);
  assert.equal(parseEntry(TEMPO, ''), null);
  assert.equal(TEMPO.def, 100);
  assert.equal(valueText(TEMPO, 92), '92 BPM');
  assert.equal(valueText(SWING, 25), 'Light');
  assert.equal(valueText(LEVEL, 70), '70 %');
  assert.equal(quantise(SWING, 52), 50);
});

test('slider: keyboard arrows, page keys, Home and End', () => {
  assert.equal(keyValue(TEMPO, 100, 'ArrowRight'), 101);
  assert.equal(keyValue(TEMPO, 100, 'ArrowDown'), 99);
  assert.equal(keyValue(TEMPO, 100, 'PageUp'), 110);
  assert.equal(keyValue(TEMPO, 100, 'Home'), 40);
  assert.equal(keyValue(TEMPO, 100, 'End'), 200);
  assert.equal(keyValue(TEMPO, 100, 'x'), null);
});

test('tap tempo: the mean of the last taps; a long pause starts again', () => {
  assert.equal(tapTempo([0, 500, 1000, 1500]), 120);
  assert.equal(tapTempo([0]), null);
  assert.equal(tapTempo([0, 500, 1000, 5000, 5600, 6200]), 100);
});

test('loop slider: whole bars, at least one bar between the thumbs', () => {
  assert.deepEqual(loopRange(16, 3.4, 9.6, 'a'), [3, 10]);
  assert.deepEqual(loopRange(16, 12, 9, 'a'), [9, 9]);
  assert.deepEqual(loopRange(16, 5, 2, 'b'), [5, 5]);
  assert.deepEqual(loopRange(8, 0, 99, 'a'), [1, 8]);
});
