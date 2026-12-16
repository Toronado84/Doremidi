import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectChord } from '../src/core/chords.ts';
import { classifyVoicing, voiceLeading } from '../src/core/voicing.ts';
import { metronomeGrid, place, summarise, fmtOffset } from '../src/core/timing.ts';
import { clashes, outsideBand, touch } from '../src/core/analysis.ts';
import { Ear, type ChordEvent, type LineEvent } from '../src/core/ear.ts';

const c = (notes: number[], bassNote?: number) => detectChord({ notes, bassNote })!;

test('voicing types', () => {
  assert.equal(classifyVoicing(c([50, 53, 60]), [50, 53, 60]).type, 'shell 1-3-7');
  assert.equal(classifyVoicing(c([43, 53, 59]), [43, 53, 59]).type, 'shell 1-7-3');
  const ra = c([53, 57, 60, 64], 38);
  assert.equal(classifyVoicing(ra, [53, 57, 60, 64]).type, 'rootless A');
  const rb = c([53, 57, 59, 64], 43);
  assert.equal(classifyVoicing(rb, [53, 57, 59, 64]).type, 'rootless B');
  const gt = c([52, 59], 36);
  assert.equal(classifyVoicing(gt, [52, 59]).type, 'guide tones');
  const sw = [52, 57, 62, 67, 71];
  assert.equal(classifyVoicing(c(sw), sw).type, 'so what');
  const v = classifyVoicing(c([48, 52, 55, 59]), [48, 52, 55, 59]);
  assert.equal(v.position, 'root');
  assert.equal(v.open, false);
  assert.equal(v.spread, 11);
});

test('ii-V-I shells: the 7th falls to the 3rd', () => {
  const dm7 = { chord: c([50, 53, 60]), notes: [50, 53, 60] };  // D F C
  const g7 = { chord: c([43, 53, 59]), notes: [43, 53, 59] };   // G F B
  const vl = voiceLeading(dm7, g7);
  assert.equal(vl.seventhToThird, true); // C (♭7 of Dm7) -> B (3 of G7)
  assert.equal(vl.common, 1);            // F held
  assert.equal(vl.total, 7 + 0 + 1);
});

test('timing on a metronome grid', () => {
  const g = metronomeGrid(1000, 120); // 500 ms beats
  const p = place(1520, g);
  assert.equal(Math.round(p.offsetMs), 20);
  assert.equal(p.strong, true);
  assert.equal(p.beat, 2);
  assert.equal(fmtOffset(p.offsetMs), '+20 MS');
  assert.equal(fmtOffset(-9), 'ON TIME');
  const early = [1000, 1500, 2000, 2500].map((t) => place(t - 25, g));
  assert.equal(summarise(early).trend, 'rushing');
  // Swung 8ths: off-beats at 2/3 of the beat
  const swung = [0, 1, 2, 3].map((b) => place(1000 + b * 500 + 333, g));
  assert.ok(Math.abs(summarise(swung).swing! - 2) < 0.05);
});

test('clash, bands and touch', () => {
  assert.equal(clashes({ player: [64], chords: [65] }).length, 1);
  assert.equal(clashes({ player: [64], chords: [67] }).length, 0);
  assert.equal(clashes({ player: [60], bass: [49] }).length, 1); // major 7th
  assert.equal(outsideBand([40, 44, 50], 'bass'), 1 / 3);
  const t = touch([{ note: 50, vel: 60 }, { note: 70, vel: 80 }, { note: 72, vel: 90 }], 60);
  assert.equal(t.left.mean, 60);
  assert.equal(t.right.mean, 85);
});

function ear() {
  const g = metronomeGrid(0, 120);
  return new Ear({ split: 60, accidentals: 'flat', grid: () => g, wallClock: () => Date.UTC(2026, 11, 16, 21, 30) });
}
const on = (t: number, note: number, vel = 70) => ({ kind: 'noteOn' as const, ch: 1, note, vel, t });
const off = (t: number, note: number) => ({ kind: 'noteOff' as const, ch: 1, note, vel: 0, t });

test('Ear groups notes within 60 ms into one chord', () => {
  const e = ear();
  const out: ChordEvent[] = [];
  e.onEvent((ev) => ev.kind === 'chord' && out.push(ev));
  [50, 53, 57, 60, 64].forEach((n, i) => e.push(on(1000 + i * 10, n), 'player'));
  e.flush(1100);
  assert.equal(out.length, 1);
  assert.equal(out[0].chord?.symbol, 'Dm9');
  assert.equal(out[0].place?.strong, true);
});

test('Ear names a rootless voicing over the backing bass, and RH notes against it', () => {
  const e = ear();
  const chords: ChordEvent[] = [];
  const lines: LineEvent[] = [];
  e.onEvent((ev) => (ev.kind === 'chord' ? chords.push(ev) : lines.push(ev)));
  e.push({ kind: 'noteOn', ch: 12, note: 38, vel: 100, t: 990 }, 'bass');
  [53, 57, 60, 64].forEach((n) => e.push(on(1000, n), 'player'));
  e.flush(1070);
  assert.equal(chords[0].chord?.symbol, 'Dm9');
  e.push(on(1250, 77), 'player');  // F5 = ♭3
  e.flush(1320);
  e.push(on(1500, 71), 'player');  // B4 = 13 (natural 6) over Dm
  e.flush(1570);
  assert.equal(lines[0].degree, '♭3');
  assert.equal(lines[0].role, 'chord');
  assert.equal(lines[1].degree, '13');
  assert.equal(lines[1].role, 'tension');
});

test('Ear starts a new take after 4 s of silence and measures voice leading', () => {
  const e = ear();
  const out: ChordEvent[] = [];
  e.onEvent((ev) => ev.kind === 'chord' && out.push(ev));
  [50, 53, 60].forEach((n) => e.push(on(1000, n), 'player'));
  e.flush(1070);
  [50, 53, 60].forEach((n) => e.push(off(1400, n), 'player'));
  [43, 53, 59].forEach((n) => e.push(on(1500, n), 'player'));
  e.flush(1570);
  assert.equal(out[1].lead?.seventhToThird, true);
  [43, 53, 59].forEach((n) => e.push(off(1900, n), 'player'));
  const first = e.take!.id;
  [48, 52, 59].forEach((n) => e.push(on(7000, n), 'player'));
  e.flush(7070);
  assert.notEqual(e.take!.id, first);
  assert.match(e.take!.id, /^t\d{8}-\d{4}-02$/);
});

test('sustain pedal keeps notes in the chord', () => {
  const e = ear();
  const out: ChordEvent[] = [];
  e.onEvent((ev) => ev.kind === 'chord' && out.push(ev));
  e.push({ kind: 'cc', ch: 1, cc: 64, value: 127, t: 900 }, 'player');
  e.push(on(1000, 36), 'player'); e.flush(1070);
  e.push(off(1100, 36), 'player');
  [52, 55, 59].forEach((n) => e.push(on(1200, n), 'player'));
  e.flush(1270);
  assert.equal(out[1].chord?.symbol, 'C∆7');
});
