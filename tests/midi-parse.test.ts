import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi } from '../src/core/midi-parse.ts';
import { describe as describeEvent, digitaktPattern } from '../src/core/format.ts';

test('note on, and velocity 0 counts as note off', () => {
  assert.deepEqual(parseMidi([0x90, 60, 100]), { kind: 'noteOn', ch: 1, note: 60, vel: 100 });
  assert.deepEqual(parseMidi([0x9b, 38, 0]), { kind: 'noteOff', ch: 12, note: 38, vel: 0 });
  assert.deepEqual(parseMidi([0x8d, 64, 40]), { kind: 'noteOff', ch: 14, note: 64, vel: 40 });
});

test('sustain pedal and program change', () => {
  assert.deepEqual(parseMidi([0xb0, 64, 127]), { kind: 'cc', ch: 1, cc: 64, value: 127 });
  assert.deepEqual(parseMidi([0xc0, 17]), { kind: 'programChange', ch: 1, program: 17 });
});

test('realtime messages', () => {
  assert.equal(parseMidi([0xf8]).kind, 'clock');
  assert.equal(parseMidi([0xfa]).kind, 'start');
  assert.equal(parseMidi([0xfb]).kind, 'continue');
  assert.equal(parseMidi([0xfc]).kind, 'stop');
  assert.equal(parseMidi([0xfe]).kind, 'activeSensing');
});

test('pitch bend centre is 0', () => {
  assert.deepEqual(parseMidi([0xe0, 0x00, 0x40]), { kind: 'pitchBend', ch: 1, value: 0 });
});

test('Digitakt pattern names', () => {
  assert.equal(digitaktPattern(0), 'A01');
  assert.equal(digitaktPattern(17), 'B02');
  assert.equal(digitaktPattern(127), 'H16');
  assert.equal(describeEvent({ kind: 'programChange', ch: 1, program: 17 }), 'PROGRAM 17 (B02)');
});
