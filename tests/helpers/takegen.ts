// Synthetic take generator (spec A12.1): a loop over a chunk, played from the chord grid, with faults
// injected on purpose. No real playing, no book content: the engine has to find exactly the fault we put in.
import { EventBuffer } from '../../src/core/capture/buffer.ts';
import type { Take } from '../../src/core/capture/recorder.ts';
import { chunkById, realise } from '../../src/core/chunks.ts';
import { pcOf, tones, type ChordSpec, type Key } from '../../src/core/theory.ts';

export interface Gen {
  id?: string;
  startedAt?: number;
  chunk?: string;
  key?: Key;
  bpm?: number;
  speedPct?: number;
  bars?: number;
  seed?: number;
  /** Gaussian-ish timing noise on every onset, ms (the player's own steadiness). */
  noiseMs?: number;
  /** Every on-beat onset is moved by this much; positive is late. */
  offsetMs?: number;
  /** Onsets in these bars (1-based, inclusive) are moved by `ms` more. */
  lateBars?: { from: number; to: number; ms: number };
  /** Bars where the left hand leaps (beat 1 and beat 3 are far apart); with `lateAfterLeapMs` those onsets are late. */
  leapBars?: number[];
  lateAfterLeapMs?: number;
  /** Onsets where the chord changes are this late, ms. */
  lateOnChangeMs?: number;
  /** Lateness that grows from 0 to this at the end of the take (tiredness). */
  fatigueMs?: number;
  /** Replace the right-hand beat-1 note in these bars with this pitch, every take. */
  wrong?: { bar: number; pitch: number }[];
  /** A velocity for every note and no spread. */
  flatVel?: number;
  velMean?: number;
  /** 'through': pedal down for the whole take; 'clean': lifted at each change; none otherwise. */
  pedal?: 'through' | 'clean';
  /** The hands play a chord this far apart, ms, right hand late. */
  handLagMs?: number;
  /** Roll each right-hand chord over this many ms. */
  rollMs?: number;
  /** Beats 1 and 3 in the right hand land on the 5th instead of the 3rd or 7th. */
  noGuide?: boolean;
  aim?: string;
  handSplit?: number;
  /** Stall (no notes) for these bars. */
  silentBars?: number[];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => (r() + r() + r() + r() - 2) / 0.58;
const near = (pc: number, to: number) => { let best = to, d = 99; for (let n = to - 8; n <= to + 8; n++) if (((n % 12) + 12) % 12 === pc && Math.abs(n - to) < d) { best = n; d = Math.abs(n - to); } return best; };

export function genTake(o: Gen = {}): Take {
  const chunk = chunkById(o.chunk ?? 'maj-251')!;
  const key = o.key ?? 'C';
  const bpm = o.bpm ?? 100;
  const beatMs = 60000 / bpm;
  const startMs = 400;
  const loopBars = o.bars ?? 8;
  const r = rng(o.seed ?? 1);
  const grid = realise(chunk, key);
  const chordOf = (bar: number, beat: number): ChordSpec => { const b = grid[(bar - 1) % grid.length]; return b.length === 1 || beat < 2 ? b[0] : b[1]; };
  const ev: { t: number; m: number[] }[] = [];
  const noise = o.noiseMs ?? 4;
  const total = (1 + loopBars) * 4 * beatMs + startMs + 300;
  const vel = (base: number) => (o.flatVel ?? Math.max(30, Math.min(120, Math.round((o.velMean ?? 78) + (base - 78) + gauss(r) * 10))));
  const push = (t: number, m: number[]) => ev.push({ t, m });
  let lhPrev = 40;
  let prevChord: ChordSpec | null = null;

  for (let bar = 1; bar <= loopBars; bar++) {
    if (o.silentBars?.includes(bar)) continue;
    const leaps = o.leapBars?.includes(bar);
    for (let beat = 0; beat < 4; beat++) {
      const c = chordOf(bar, beat);
      const strong = beat === 0 || beat === 2;
      const changed = !!prevChord && (prevChord.root !== c.root || prevChord.quality !== c.quality);
      prevChord = c;
      let t = startMs + ((bar - 1 + 1) * 4 + beat) * beatMs + (o.offsetMs ?? 0) + gauss(r) * noise;
      if (o.lateBars && bar >= o.lateBars.from && bar <= o.lateBars.to) t += o.lateBars.ms;
      if (o.lateOnChangeMs && changed) t += o.lateOnChangeMs;
      if (o.fatigueMs) t += o.fatigueMs * (((bar - 1) * 4 + beat) / (loopBars * 4));
      // Left hand: beat 1 the root low down, beat 3 a fifth or (when leaping) an octave and a fifth above.
      let lh: number | null = null;
      if (strong) {
        const root = near(c.root, 41);
        lh = beat === 0 ? root : leaps ? Math.min(root + 19, 59) : near((c.root + 7) % 12, root);
        if (!leaps && Math.abs(lh - lhPrev) > 7) lh = beat === 0 ? root : root + 7 > 52 ? root - 5 : root + 7;
        if (leaps) { if (beat === 0) lh = near(c.root, lhPrev > 50 ? 36 : 41); }
        if (leaps && Math.abs((lh ?? 0) - lhPrev) <= 7) lh = (lh ?? 0) + (lhPrev > 50 ? -12 : 12);
        if (o.lateAfterLeapMs && Math.abs((lh ?? 0) - lhPrev) > 7) t += o.lateAfterLeapMs;
        lhPrev = lh ?? lhPrev;
      }
      // Right hand: a chord tone on 1 and 3 (the 3rd or 7th unless told otherwise), a passing note on 2 and 4.
      let rh: number;
      if (strong) {
        const pcs = beat === 0 && !o.noGuide ? [pcOf(c, 'third'), pcOf(c, 'seventh')] : tones(c);
        rh = near(pcs[(bar + beat) % pcs.length], 72);
        if (beat === 0 && o.noGuide) rh = near(pcOf(c, 'fifth'), 72);
        const w = o.wrong?.find((x) => x.bar === bar);
        if (w && beat === 0) rh = w.pitch;
      } else rh = near((c.root + 2) % 12 === pcOf(c, 'third') ? c.root + 5 : c.root + 2, 74);
      const v = vel(80);
      const lag = o.handLagMs ?? 0;
      const len = beatMs * 0.8;
      if (lh !== null) { push(t, [0x90, lh, vel(75)]); push(t + len, [0x80, lh, 64]); }
      push(t + lag, [0x90, rh, v]); push(t + lag + len, [0x80, rh, 64]);
      if (strong && o.rollMs) {
        const others = tones(c).filter((pc) => pc !== rh % 12);
        const third = near(others[0], rh - 5), fifth = near(others[1], rh - 9);
        push(t + lag + o.rollMs / 2, [0x90, third, v]); push(t + lag + o.rollMs / 2 + len, [0x80, third, 64]);
        push(t + lag + o.rollMs, [0x90, fifth, v]); push(t + lag + o.rollMs + len, [0x80, fifth, 64]);
      }
    }
    // Pedal at the bar line, where the chord changes.
    if (o.pedal === 'clean') {
      const tb = startMs + (bar * 4) * beatMs;
      push(tb - 40, [0xb0, 64, 0]); push(tb + 30, [0xb0, 64, 127]);
    }
  }
  if (o.pedal) push(startMs + 4 * beatMs + 10, [0xb0, 64, 127]);
  if (o.pedal === 'through') push(total - 50, [0xb0, 64, 0]);
  if (o.pedal === 'clean') push(total - 50, [0xb0, 64, 0]);
  ev.sort((a, b) => a.t - b.t);
  const buf = new EventBuffer(0);
  for (const e of ev) buf.push(Math.max(0, e.t), e.m, 0);
  return {
    id: o.id ?? `t-${o.seed ?? 1}`, startedAt: o.startedAt ?? 1_700_000_000_000 + (o.seed ?? 1) * 86_400_000, durationMs: total,
    kind: 'loop', refId: `chunk:${chunk.id}`, key, tempo: Math.round(bpm * (o.speedPct ?? 100) / 100), speedPct: o.speedPct, mode: 'click', aim: o.aim,
    handSplit: o.handSplit ?? 60, events: buf.snapshot(), ports: [], markers: [], t0: 0,
    settings: { latencyMs: 0, jitterFloorMs: 6, band: true }, status: 'closed',
    grid: { startMs, beatMs, countInBars: 1, loopBars },
  };
}
