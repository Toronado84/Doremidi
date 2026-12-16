import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ClockTracker, NO_CLOCK_MS } from '../src/core/clock.ts';

function feed(c: ClockTracker, bpm: number, n: number, jitter = 0, t0 = 0) {
  const iv = 60000 / (bpm * 24);
  let t = t0;
  for (let i = 0; i < n; i++) {
    c.tick(t + (i % 2 ? jitter : -jitter));
    t += iv;
  }
  return t;
}

test('steady 124 BPM clock', () => {
  const c = new ClockTracker();
  const end = feed(c, 124, 96);
  const s = c.state(end);
  assert.ok(s.present);
  assert.ok(Math.abs(s.bpm! - 124) < 0.01);
});

test('median holds within 0.5 BPM under 2 ms USB jitter', () => {
  const c = new ClockTracker();
  const end = feed(c, 120, 96, 2);
  assert.ok(Math.abs(c.state(end).bpm! - 120) < 0.5);
});

test('no clock after a second of silence', () => {
  const c = new ClockTracker();
  const end = feed(c, 120, 48);
  const s = c.state(end + NO_CLOCK_MS + 1);
  assert.equal(s.present, false);
  assert.equal(s.bpm, null);
});

test('never seen a tick reads as no clock', () => {
  assert.equal(new ClockTracker().state(5000).present, false);
});

test('transport follows start and stop', () => {
  const c = new ClockTracker();
  c.start();
  assert.equal(c.state(0).transport, 'playing');
  c.stop();
  assert.equal(c.state(0).transport, 'stopped');
});
