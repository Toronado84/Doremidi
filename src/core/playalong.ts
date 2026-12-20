// Stage 9 Play-along: the score of a bar range as targets, and two ways of judging what is played against it.
// Pure: no DOM, no clock. Time mode judges each note against where it should be; wait mode holds the score
// until the right notes are played. Neither one scolds: the summary says what happened, in plain words.
import { lengthOf, parseHand, type Piece } from './piece.ts';

export type Hand = 'rh' | 'lh' | 'both';

/** Everything that starts at one moment: one note, or a chord. `beat` counts from the start of the range. */
export interface Target { id: number; beat: number; notes: number[]; beats: number; bar: number }
export interface BarSpan { n: number; beat: number; beats: number }
export interface Score { targets: Target[]; bars: BarSpan[]; totalBeats: number; lo: number; hi: number }

const safe = (s: string) => { try { return parseHand(s); } catch { return []; } };

export function scoreOf(p: Piece, range: [number, number], hand: Hand): Score {
  // The bars as numbered, once each: a chosen section is practised as it stands, without the roadmap's repeats.
  const order = p.bars.map((b) => b.n).filter((b) => b >= range[0] && b <= range[1]);
  const bars: BarSpan[] = [];
  const raw: { beat: number; note: number; beats: number; bar: number }[] = [];
  let beat = 0;
  for (const n of order) {
    const bar = p.bars[n - 1];
    const len = lengthOf(p, bar);
    bars.push({ n, beat, beats: len });
    for (const src of [hand !== 'lh' ? bar.rh : '', hand !== 'rh' ? bar.lh : '']) {
      let t = beat;
      const open = new Map<number, (typeof raw)[number]>();
      for (const h of safe(src)) {
        if (!h.rest) for (const note of h.pitches) {
          const before = h.tie ? open.get(note) : undefined;
          if (before) before.beats += h.beats;
          else { const r = { beat: t, note, beats: h.beats, bar: n }; raw.push(r); open.set(note, r); }
        }
        t += h.beats;
      }
    }
    beat += len;
  }
  raw.sort((a, b) => a.beat - b.beat || a.note - b.note);
  const targets: Target[] = [];
  for (const r of raw) {
    const last = targets[targets.length - 1];
    if (last && Math.abs(last.beat - r.beat) < 1e-6) { if (!last.notes.includes(r.note)) last.notes.push(r.note); last.beats = Math.max(last.beats, r.beats); }
    else targets.push({ id: targets.length, beat: r.beat, notes: [r.note], beats: r.beats, bar: r.bar });
  }
  const all = targets.flatMap((t) => t.notes);
  return { targets, bars, totalBeats: beat, lo: all.length ? Math.min(...all) : 60, hi: all.length ? Math.max(...all) : 72 };
}

export type Status = 'pending' | 'hit' | 'part' | 'miss';

/** Time mode. Times are in ms from the start of the range (the count-in is not part of it). */
export class Matcher {
  readonly got: number[][];
  readonly offs: number[][];
  private done: boolean[];
  extra = 0;
  readonly score: Score;
  readonly beatMs: number;
  readonly windowMs: number;
  constructor(score: Score, beatMs: number, windowMs = 200) {
    this.score = score; this.beatMs = beatMs; this.windowMs = windowMs;
    this.got = score.targets.map(() => []);
    this.offs = score.targets.map(() => []);
    this.done = score.targets.map(() => false);
  }
  private at(i: number) { return this.score.targets[i].beat * this.beatMs; }
  statusOf(i: number): Status {
    const t = this.score.targets[i], n = this.got[i].length;
    if (n === t.notes.length) return 'hit';
    if (!this.done[i]) return n ? 'part' : 'pending';
    return n ? 'part' : 'miss';
  }
  /** A key went down at `ms`. Returns the target it counted for, or null when it matched nothing. */
  press(note: number, ms: number): number | null {
    let best = -1, bestOff = Infinity;
    for (let i = 0; i < this.score.targets.length; i++) {
      const off = ms - this.at(i);
      if (off < -this.windowMs) break;
      if (off > this.windowMs || !this.score.targets[i].notes.includes(note) || this.got[i].includes(note)) continue;
      if (Math.abs(off) < Math.abs(bestOff)) { best = i; bestOff = off; }
    }
    if (best < 0) { this.extra++; return null; }
    this.got[best].push(note); this.offs[best].push(bestOff);
    return best;
  }
  /** Time has moved on: anything whose window has closed is settled. */
  sweep(ms: number): void {
    for (let i = 0; i < this.done.length; i++) if (!this.done[i] && ms - this.at(i) > this.windowMs) this.done[i] = true;
  }
  finish(): void { this.done.fill(true); }
}

export interface Summary { hit: number; total: number; meanOffMs: number | null; weakBar: number | null; extra: number; lines: string[] }

export function summariseTime(m: Matcher): Summary {
  m.finish();
  const total = m.score.targets.reduce((a, t) => a + t.notes.length, 0);
  const hit = m.got.reduce((a, g) => a + g.length, 0);
  const offs = m.offs.flat();
  const meanOffMs = offs.length ? Math.round(offs.reduce((a, b) => a + b, 0) / offs.length) : null;
  const missByBar = new Map<number, number>();
  m.score.targets.forEach((t, i) => missByBar.set(t.bar, (missByBar.get(t.bar) ?? 0) + t.notes.length - m.got[i].length));
  let weakBar: number | null = null, worst = 1;
  for (const [bar, n] of missByBar) if (n > worst) { worst = n; weakBar = bar; }
  const lines = [`You played ${hit} of ${total} notes where they were written.`];
  if (meanOffMs !== null) lines.push(Math.abs(meanOffMs) < 30 ? 'Your timing sat close to the beat.' : `On average you were ${Math.abs(meanOffMs)} ms ${meanOffMs > 0 ? 'late' : 'early'}.`);
  if (weakBar !== null) lines.push(`Bar ${weakBar} had the most notes missed. That is the one to take slowly.`);
  if (m.extra > 3) lines.push(`${m.extra} notes did not match the score.`);
  if (hit === total && total > 0) lines.push('Every note landed.');
  return { hit, total, meanOffMs, weakBar, extra: m.extra, lines };
}

/** Wait mode: the score holds on the next target until every one of its notes has been played. */
export class Waiter {
  i = 0;
  wrong = 0;
  private heard = new Set<number>();
  readonly tries: number[];
  readonly score: Score;
  constructor(score: Score) { this.score = score; this.tries = score.targets.map(() => 0); }
  get done() { return this.i >= this.score.targets.length; }
  get current(): Target | null { return this.done ? null : this.score.targets[this.i]; }
  /** Returns 'advance' when this note completed the target, 'ok' when it was one of its notes, 'wrong' otherwise. */
  press(note: number): 'advance' | 'ok' | 'wrong' | 'done' {
    const t = this.current;
    if (!t) return 'done';
    if (!t.notes.includes(note)) { this.wrong++; this.tries[this.i]++; return 'wrong'; }
    this.heard.add(note);
    if (this.heard.size < t.notes.length) return 'ok';
    this.heard.clear(); this.i++;
    return 'advance';
  }
}

export function summariseWait(w: Waiter): string[] {
  const total = w.score.targets.length;
  const first = w.tries.filter((n) => n === 0).length;
  const lines = [`You got ${first} of ${total} first time.`];
  if (w.wrong) lines.push(`${w.wrong} other notes along the way, which is normal when learning a line.`);
  const hard = w.tries.reduce((b, n, i) => (n > w.tries[b] ? i : b), 0);
  if (w.tries[hard] >= 2) lines.push(`Bar ${w.score.targets[hard].bar} took the most tries. Take it on its own.`);
  return lines;
}

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** "E5", "Bb4": the name Alex reads off the staff. */
export const noteName = (n: number, flats: boolean) => `${(flats ? FLAT : SHARP)[n % 12]}${Math.floor(n / 12) - 1}`;
