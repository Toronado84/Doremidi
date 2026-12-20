// Following the score in the Ask card: events are tagged with the bar they most likely belong to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAskCard } from '../src/core/askcard.ts';
import { Ear } from '../src/core/ear.ts';
import { followBars } from '../src/core/follow.ts';
import { pieceFromObject } from '../src/core/piece.ts';
import { metronomeGrid } from '../src/core/timing.ts';
import { getFollowing, setFollowing } from '../src/io/follow.ts';

const ctx = { question: '', date: new Date(2026, 11, 16), unit: null, mode: 'Live · free play', tempo: '120 BPM metronome', backing: null, split: 60, naming: {} };
const piece = pieceFromObject({ title: 'Synthetic follower', kind: 'lead', key: 'C', time: '4/4', tempo: 100,
  bars: [{ n: 1, chords: ['Dm7'], rh: 'F5/4', conf: 'sure' }, { n: 2, chords: ['G7'], rh: 'D5/4', conf: 'sure' }, { n: 3, chords: ['Cmaj7'], rh: 'E5/4', conf: 'sure' }, { n: 4, chords: ['Cmaj7'], rh: 'G5/4', conf: 'sure' }] }, 'p');

const SHAPES: Record<string, number[]> = { Dm7: [50, 53, 60], G7: [43, 53, 59], Cmaj7: [48, 52, 59] };
/** Play a chord and then a right-hand note over it, `step` ms apart. */
function play(seq: [string, number][], useGrid = true) {
  const g = metronomeGrid(0, 120);
  const e = new Ear({ split: 60, accidentals: 'flat', grid: () => (useGrid ? g : null), wallClock: () => new Date(2026, 11, 16, 21, 30).getTime() });
  seq.forEach(([chord, note], i) => {
    const t = 1000 + i * 1000;
    SHAPES[chord].forEach((x) => e.push({ kind: 'noteOn', ch: 1, note: x, vel: 64, t }, 'player'));
    e.flush(t + 70);
    e.push({ kind: 'noteOn', ch: 1, note: note, vel: 80, t: t + 250 }, 'player');
    e.flush(t + 320);
    [...SHAPES[chord], note].forEach((x) => e.push({ kind: 'noteOff', ch: 1, note: x, vel: 0, t: t + 700 }, 'player'));
  });
  return e.take;
}
const run: [string, number][] = [['Dm7', 77], ['G7', 74], ['Cmaj7', 76], ['Cmaj7', 79]];

test('free play with no piece loaded gives exactly the packet it always did', () => {
  const take = play(run);
  const plain = buildAskCard(take, ctx);
  assert.equal(buildAskCard(take, { ...ctx, following: null }), plain);
  assert.equal(buildAskCard(take, { ...ctx, following: undefined }), plain);
  assert.doesNotMatch(plain, /Following piece|piece bar/);
});
test('following a piece: the Context line names it and each event carries its bar', () => {
  const card = buildAskCard(play(run, false), { ...ctx, following: piece });
  assert.match(card, /Context: Live · free play · 120 BPM metronome · hand split [^\n]* · Following piece: Synthetic follower\n/);
  const events = card.split('Chords and right-hand notes, in order:\n')[1].split('\n');
  assert.equal(events.length, 8);
  assert.match(events[0], /Dm7[^\n]*· bar 1 ·/);
  assert.match(events[1], /RH [^\n]*bar 1 vel/);
  assert.match(events[2], /G7[^\n]*· bar 2 ·/);
  assert.match(events[4], /C∆7[^\n]*· bar 3 ·/);
  assert.match(events[7], /RH [^\n]*bar 4 vel/);
});
test('with a grid too, the piece bar is added to the grid position, not swapped for it', () => {
  const card = buildAskCard(play(run, true), { ...ctx, following: piece });
  assert.match(card, /piece bar 2/);
});
test('uncertain events are left without a bar', () => {
  const take = play([['Dm7', 77], ['G7', 61], ['Cmaj7', 76]], false);   // C#4/Db4 is in no bar
  const bars = followBars(piece, take.events);
  assert.deepEqual(bars, [1, 1, 2, null, 3, 3]);
  const card = buildAskCard(take, { ...ctx, following: piece });
  const ev = card.split('Chords and right-hand notes, in order:\n')[1].split('\n');
  assert.doesNotMatch(ev[3], /bar \d/, 'the stray note has no bar');
  assert.match(ev[3], /no grid/);
});
test('the first event aligns only when it fits one bar; an ambiguous start is left off', () => {
  // Cmaj7 fits bars 3 and 4: ambiguous at the start, so no bar. A note that fits one bar then settles it.
  const bars = followBars(piece, play([['Cmaj7', 76], ['Cmaj7', 79]], false).events);
  assert.equal(bars[0], null);
  assert.equal(bars[1], 3, 'E5 is only in bar 3, so that settles it');
  assert.equal(bars[3], 4, 'and G5 is only in bar 4');
});
test('a repeated bar is told apart by where the player has got to', () => {
  const twice = pieceFromObject({ title: 'Synthetic twice', kind: 'chart', key: 'C', time: '4/4', tempo: 100, sections: { A: [1, 2], B: [3, 3] }, roadmap: ['A', 'A', 'B'],
    bars: [{ n: 1, chords: ['Dm7'], conf: 'sure' }, { n: 2, chords: ['G7'], conf: 'sure' }, { n: 3, chords: ['Cmaj7'], conf: 'sure' }] }, 'p');
  const take = play([['Dm7', 77], ['G7', 74], ['Dm7', 77], ['G7', 74], ['Cmaj7', 76]], false);
  const chords = followBars(twice, take.events).filter((_, i) => take.events[i].kind === 'chord');
  assert.deepEqual(chords, [1, 2, 1, 2, 3]);
});
test('the following piece is set by the player and cleared when it closes', () => {
  assert.equal(getFollowing(), null);
  setFollowing(piece); assert.equal(getFollowing()!.title, 'Synthetic follower');
  setFollowing(null); assert.equal(getFollowing(), null);
});
