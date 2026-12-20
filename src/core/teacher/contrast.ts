// A5.4 Contrast analysis: why is this bar late? Split the onsets by features of the music and find
// the feature that separates the bad ones from the rest. Reported only if each group has enough events.
import type { Onset } from './align.ts';
import { T } from './thresholds.ts';
import { cohen, stat } from './stats.ts';
import type { When } from './types.ts';

interface Feature { id: string; text: string; test: (o: Onset) => boolean; hand?: 'L' | 'R' }

const FEATURES: Feature[] = [
  { id: 'leapL', text: 'the beat after a left-hand leap bigger than a 5th', test: (o) => (o.leap.L ?? 0) > T.LEAP_SEMITONES && o.mix !== 'R' },
  { id: 'leapR', text: 'the beat after a right-hand leap bigger than a 5th', test: (o) => (o.leap.R ?? 0) > T.LEAP_SEMITONES && o.mix !== 'L' },
  { id: 'change', text: 'the beat where the chord changes', test: (o) => o.changeHere },
  { id: 'beat1', text: 'beat 1', test: (o) => o.beatInBar === 0 },
  { id: 'beat2', text: 'beat 2', test: (o) => o.beatInBar === 1 },
  { id: 'beat3', text: 'beat 3', test: (o) => o.beatInBar === 2 },
  { id: 'beat4', text: 'beat 4', test: (o) => o.beatInBar === 3 },
  { id: 'handL', text: 'the left hand', test: (o) => o.mix === 'L', hand: 'L' },
  { id: 'handR', text: 'the right hand', test: (o) => o.mix === 'R', hand: 'R' },
  { id: 'dominant', text: 'dominant chords', test: (o) => o.chord?.quality === '7' },
];

export interface ContrastResult extends When { hand?: 'L' | 'R' }

/**
 * `dir` is +1 for late, -1 for early. An onset is "bad" when it is off by `badMs` or more in that direction.
 * Returns null unless some feature has at least MIN_GROUP events with it and without it, and a large effect.
 */
export function contrast(onsets: Onset[], dir: 1 | -1, badMs: number): ContrastResult | null {
  const on = onsets.filter((o) => o.onBeat);
  const feats = FEATURES;
  let best: { f: Feature; effect: number; a: typeof on; b: typeof on } | null = null;
  for (const f of feats) {
    const a = on.filter(f.test), b = on.filter((o) => !f.test(o));
    if (a.length < T.MIN_GROUP || b.length < T.MIN_GROUP) continue;
    const sa = stat(a.map((o) => o.offsetMs)), sb = stat(b.map((o) => o.offsetMs));
    if (dir * (sa.mean - sb.mean) <= 0) continue;
    const effect = cohen(sa, sb);
    if (effect >= T.CONTRAST_EFFECT && (!best || effect > best.effect)) best = { f, effect, a, b };
  }
  if (!best) return null;
  const bad = (o: Onset) => dir * o.offsetMs >= badMs;
  // "Only when X" has to be true: the rest must be clearly better, not late as well.
  if (best.a.filter(bad).length / best.a.length - best.b.filter(bad).length / best.b.length < 0.4) return null;
  return {
    feature: best.f.id, text: best.f.text, effect: best.effect, hand: best.f.hand,
    hit: { n: best.a.filter(bad).length, of: best.a.length },
    rest: { n: best.b.filter(bad).length, of: best.b.length },
  };
}

export interface Conditional extends ContrastResult { dir: 1 | -1; mean: number; sd: number; n: number; bars: [number, number] }

/**
 * Lateness that happens only under one condition ("late only after a left-hand leap") hides inside
 * the take's mean. If a feature's onsets are off by `thr` or more, the rest are not, and each group has
 * at least MIN_GROUP events, name it. The caller checks the take has MIN_ONSETS in all.
 */
export function conditional(onsets: Onset[], thr: number): Conditional | null {
  const on = onsets.filter((o) => o.onBeat);
  let best: Conditional | null = null;
  for (const f of FEATURES) {
    const a = on.filter(f.test), b = on.filter((o) => !f.test(o));
    if (a.length < T.MIN_GROUP || b.length < T.MIN_GROUP) continue;
    const sa = stat(a.map((o) => o.offsetMs)), sb = stat(b.map((o) => o.offsetMs));
    if (Math.abs(sa.mean) < thr || Math.abs(sb.mean) >= thr) continue;
    const dir = sa.mean > 0 ? 1 : -1;
    const effect = cohen(sa, sb);
    if (effect < T.CONTRAST_EFFECT || (best && effect <= best.effect)) continue;
    const bad = (o: Onset) => dir * o.offsetMs >= thr;
    const bars = a.map((o) => o.bar);
    best = { feature: f.id, text: f.text, effect, hand: f.hand, dir, mean: sa.mean, sd: sa.sd, n: sa.n,
      hit: { n: a.filter(bad).length, of: a.length }, rest: { n: b.filter(bad).length, of: b.length }, bars: [Math.min(...bars), Math.max(...bars)] };
  }
  return best;
}
