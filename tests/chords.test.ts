import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectChord, describeDyad, noteRole } from '../src/core/chords.ts';

const sym = (notes: number[], bassNote?: number, accidentals: 'flat' | 'sharp' = 'flat') =>
  detectChord({ notes, bassNote, accidentals })?.symbol;

test('seventh chord qualities', () => {
  assert.equal(sym([60, 64, 67, 71]), 'C∆7');
  assert.equal(sym([55, 59, 62, 65]), 'G7');
  assert.equal(sym([62, 65, 69, 72]), 'Dm7');
  assert.equal(sym([59, 62, 65, 69]), 'Bø7');
  assert.equal(sym([59, 62, 65, 68]), 'B°7');
  assert.equal(sym([60, 63, 67, 71]), 'Cm∆7');
});

test('extensions the jazz way', () => {
  assert.equal(sym([50, 53, 57, 60, 64]), 'Dm9');
  assert.equal(sym([43, 53, 59, 64]), 'G13');      // G F B E: shell plus 13
  assert.equal(sym([52, 56, 59, 62, 65]), 'E7♭9');
  assert.equal(sym([48, 52, 58, 62]), 'C9');
  assert.equal(sym([48, 55, 62, 64, 69]), 'C6/9');
  assert.equal(sym([50, 53, 57, 60, 67]), 'Dm11');
});

test('rootless voicing over the ch 12 bass', () => {
  // F A C E alone is F∆7; over a D bass it is Dm9.
  assert.equal(sym([53, 57, 60, 64]), 'F∆7');
  const c = detectChord({ notes: [53, 57, 60, 64], bassNote: 38 })!;
  assert.equal(c.symbol, 'Dm9');
  assert.equal(c.rootFromBass, true);
  assert.equal(c.inversion, null);
  // Rootless B voicing for G13 over a G bass: F A B E -> G13 (7 9 3 13)
  assert.equal(sym([53, 57, 59, 64], 43), 'G13');
});

test('A-C-E-G over D is a 9sus4, also heard as m11 with no 3rd', () => {
  const c = detectChord({ notes: [57, 60, 64, 67], bassNote: 38 })!;
  assert.equal(c.symbol, 'D9sus4');
  assert.equal(c.alt, 'Dm11 (no 3rd)');
});

test('inversions and slash bass', () => {
  const c = detectChord({ notes: [52, 55, 59, 60] })!;
  assert.equal(c.symbol, 'C∆7/E');
  assert.equal(c.inversion, 1);
  assert.equal(sym([57, 60, 64, 67]), 'Am7');
  assert.equal(sym([60, 64, 67, 69]), 'C6');
});

test('shell voicings name the chord', () => {
  assert.equal(sym([50, 53, 60]), 'Dm7');   // 1 3 7
  assert.equal(sym([43, 53, 59]), 'G7');    // 1 7 3
  assert.equal(sym([48, 59, 64]), 'C∆7');   // 1 7 3
});

test('sus and Phrygian', () => {
  assert.equal(sym([43, 48, 50, 53]), 'G7sus4');
  assert.equal(sym([40, 41, 45, 47, 50]), 'E7sus4♭9');
});

test('key spelling', () => {
  assert.equal(sym([56, 60, 63, 67]), 'A♭∆7');
  assert.equal(sym([54, 58, 61, 65], undefined, 'sharp'), 'F♯∆7');
});

test('dyads and roles', () => {
  assert.equal(detectChord({ notes: [60, 64] }), null);
  assert.equal(describeDyad([60, 64]), 'C + E · M3');
  const c = detectChord({ notes: [48, 52, 55, 59] })!; // C∆7
  assert.equal(noteRole(c, 2), 'tension');   // D = 9
  assert.equal(noteRole(c, 5), 'avoid');     // F = 11 over a major 3rd
  assert.equal(noteRole(c, 7), 'chord');
  const g = detectChord({ notes: [43, 47, 50, 53] })!; // G7
  assert.equal(noteRole(g, 8), 'tension');   // A♭ = ♭9 on a dominant
  assert.equal(noteRole(g, 6), 'avoid');     // F♯ = natural 7 against ♭7
});
