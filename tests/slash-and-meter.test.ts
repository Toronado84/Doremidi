// Slash-chord basses in the band, and a time signature per bar in PIECE v1. Synthetic material only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { importBlocks } from '../src/core/blocks.ts';
import { bassPcs } from '../src/core/theory.ts';
import { specOf, formGrid } from '../src/core/form.ts';
import { barStartsMs, layerNotes, totalMs } from '../src/core/layers.ts';
import { barsToCheck, checkAll, pieceFromObject, lengthOf, timeOf, type Piece } from '../src/core/piece.ts';
import { pieceFromMusicXml } from '../src/core/musicxml.ts';
import { coachFormats } from '../src/core/formats.ts';

// ---------- slash basses ----------
test('the band plays the pitch after the slash, and the old bass without one', () => {
  const dmOverC = specOf('Dm/C')!;
  assert.deepEqual(dmOverC, { root: 2, quality: 'm7', bass: 0 });
  assert.deepEqual(bassPcs(dmOverC), { beat1: 0, beat3: 0 });
  assert.deepEqual(bassPcs(specOf('Fmaj7/A')!), { beat1: 9, beat3: 9 });
  assert.deepEqual(bassPcs(specOf('E7/B')!), { beat1: 11, beat3: 11 });
  // no slash: root then fifth, exactly as before (half bars stay on the root)
  const c = specOf('Cmaj7')!;
  assert.equal('bass' in c, false);
  assert.deepEqual(bassPcs(c), { beat1: 0, beat3: 7 });
  assert.deepEqual(bassPcs(c, true), { beat1: 0, beat3: 0 });
  // a slash on the root itself is no slash
  assert.equal('bass' in specOf('C/C')!, false);
  assert.deepEqual(bassPcs({ root: 7, quality: '7' }), { beat1: 7, beat3: 2 });
});
test('slash chords reach the band grid and the bones layer', () => {
  const p = pieceFromObject({ title: 'Synthetic slash', kind: 'chart', key: 'C', time: '4/4', tempo: 100, bars: [{ n: 1, chords: ['Dm/C'], conf: 'sure' }, { n: 2, chords: ['G7'], conf: 'sure' }] }, 'p');
  assert.equal(formGrid(p)[0][0].bass, 0);
  assert.equal(formGrid(p)[1][0].bass, undefined);
  const bones = layerNotes(p, 'bones', 120);
  assert.equal(bones.find((n) => n.at === 0)!.note % 12, 0, 'the lowest note of bar 1 is C');
  const bar2 = bones.filter((n) => n.at >= 2000).sort((a, b) => a.note - b.note);
  assert.equal(bar2[0].note % 12, 7, 'without a slash the lowest note is still the root');
});

// ---------- a time signature per bar ----------
const mk = (bars: object[], time = '4/4') => ({ title: 'Synthetic meter', kind: 'lead', key: 'C', time, tempo: 120, bars });
const bar = (n: number, rh: string, extra: object = {}) => ({ n, chords: ['C'], rh, lh: '', conf: 'sure', ...extra });

test('a bar may override the piece time; the other bars keep it', () => {
  const p = pieceFromObject(mk([bar(1, 'C5/4'), bar(2, 'D5/1 E5/1', { time: '2/4' }), bar(3, 'C5/4')]), 'p');
  assert.deepEqual(p.bars.map((b) => b.time), [undefined, '2/4', undefined]);
  assert.deepEqual(p.bars.map((b) => timeOf(p, b)), ['4/4', '2/4', '4/4']);
  assert.deepEqual(p.bars.map((b) => lengthOf(p, b)), [4, 2, 4]);
  assert.deepEqual(barsToCheck(p), [], 'the 2/4 bar adds up to 2 beats, so it passes');
});
test('the arithmetic is checked against the bar\'s own time', () => {
  const p = pieceFromObject(mk([bar(1, 'C5/4'), bar(2, 'D5/1 E5/1 F5/1 G5/1', { time: '2/4' })]), 'p');
  const c = checkAll(p);
  assert.ok(c[1].issues.some((i) => /a bar of 2\/4 has 2/.test(i)));
  assert.equal(c[0].issues.length, 0);
});
test('a bad per-bar time is refused with the bar number; one equal to the piece time is dropped', () => {
  assert.throws(() => pieceFromObject(mk([bar(1, 'C5/4', { time: '4/5' })]), 'p'), /Bar 1: "time" "4\/5" must look like/);
  assert.throws(() => pieceFromObject(mk([bar(1, 'C5/4', { time: 3 })]), 'p'), /Bar 1: "time"/);
  const p = pieceFromObject(mk([bar(1, 'C5/4', { time: '4/4' }), bar(2, 'C5/4', { time: '' })]), 'p');
  assert.deepEqual(p.bars.map((b) => 'time' in b), [false, false]);
  const r = importBlocks(`SECOND-EAR-PIECE v1\n${JSON.stringify(mk([bar(1, 'C5/4', { time: 'x' })]))}`)[0];
  assert.equal(r.ok, false);
});
test('pieces without it behave exactly as before', () => {
  const p = pieceFromObject(mk([bar(1, 'C5/4'), bar(2, 'D5/4')]), 'p');
  assert.equal(p.bars.some((b) => 'time' in b), false);
  assert.deepEqual(barStartsMs(p, [1, 2], 120), [0, 2000]);
  assert.equal(totalMs(p, 120), 4000);
  const n = layerNotes(p, 'melody', 120);
  assert.deepEqual(n.map((x) => x.at), [0, 2000]);
});
test('bar timing honours a short bar: starts, total and note times', () => {
  const p = pieceFromObject(mk([bar(1, 'C5/4'), bar(2, 'D5/2', { time: '2/4' }), bar(3, 'E5/4')]), 'p');
  assert.deepEqual(barStartsMs(p, [1, 2, 3], 120), [0, 2000, 3000]);
  assert.equal(totalMs(p, 120), 5000);
  assert.deepEqual(layerNotes(p, 'melody', 120).map((x) => x.at), [0, 2000, 3000]);
  const dm = pieceFromObject(mk([{ n: 1, chords: ['C', 'G7'], conf: 'sure' }, { n: 2, chords: ['C', 'G7'], conf: 'sure', time: '2/4' }]), 'p');
  const together = layerNotes(dm, 'shells', 120);
  assert.ok(together.some((x) => x.at === 2500), 'the second chord of the 2/4 bar starts one beat in');
});
test('MusicXML measures in another time signature keep it', () => {
  const m = (n: number, attrs: string, notes: string) => `<measure number="${n}"><attributes><divisions>1</divisions>${attrs}</attributes>${notes}</measure>`;
  const note = (beats: number) => `<note><pitch><step>C</step><octave>5</octave></pitch><duration>${beats}</duration></note>`;
  const xml = `<?xml version="1.0"?><score-partwise><work><work-title>Synthetic XML meter</work-title></work><part-list><score-part id="P1"/></part-list><part id="P1">` +
    m(1, '<time><beats>4</beats><beat-type>4</beat-type></time>', note(4)) + m(2, '<time><beats>2</beats><beat-type>4</beat-type></time>', note(2)) + m(3, '<time><beats>4</beats><beat-type>4</beat-type></time>', note(4)) + `</part></score-partwise>`;
  const p: Piece = pieceFromMusicXml(xml, 'x');
  assert.equal(p.time, '4/4');
  assert.deepEqual(p.bars.map((b) => b.time), [undefined, '2/4', undefined]);
  assert.deepEqual(barsToCheck(p), []);
});
test('the coach formats describe it, with an example', () => {
  const t = coachFormats();
  assert.match(t, /"time" when the meter changes/);
  assert.match(t, /"n":4,"time":"2\/4"/);
  assert.match(t, /slash bass/);
  assert.equal(fs.readFileSync(new URL('../docs/coach-formats.md', import.meta.url), 'utf8'), t);
});
