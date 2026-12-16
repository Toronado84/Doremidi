import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accidentalsForKey, keyToPc, noteLabel, noteName, noteText, octaveOf } from '../src/core/notes.ts';

test('scientific pitch: MIDI 60 = C4', () => {
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(21), 'A0');
  assert.equal(noteName(108), 'C8');
});

test('Elektron naming: MIDI 60 = C5', () => {
  assert.equal(noteName(60, { naming: 'elektron' }), 'C5');
  assert.equal(octaveOf(59, 'elektron'), 4);
});

test('label and text forms carry the MIDI number', () => {
  assert.equal(noteLabel(51), 'E♭3 · 51');
  assert.equal(noteText(53), 'F3(53)');
  assert.equal(noteName(61, { accidentals: 'sharp' }), 'C♯4');
});

test('keys spell the way they want', () => {
  assert.equal(accidentalsForKey(keyToPc('Ab')!), 'flat'); // D♭ not C♯ in A♭
  assert.equal(accidentalsForKey(keyToPc('E')!), 'sharp');
  assert.equal(accidentalsForKey(keyToPc('D')!, true), 'flat'); // D minor -> F major
  assert.equal(accidentalsForKey(keyToPc('E')!, true), 'sharp'); // E minor -> G major
  assert.equal(accidentalsForKey(keyToPc('Gb')!), 'flat');
  assert.equal(keyToPc('B♭'), 10);
  assert.equal(keyToPc('H'), null);
});
