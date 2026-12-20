// A4.6 Pedal (CC64). Reads the raw events: the pedal is data, not a note.
import { decode, type Decoded } from '../../capture/buffer.ts';
import { notesSounding } from './sounding.ts';
import { changesOf, type GridRef } from '../reference.ts';
import { T } from '../thresholds.ts';
import type { Note } from '../notes.ts';

export interface PedalMetrics {
  /** Seconds-of-take share with the sustain pedal down (value 64 or more). */
  share: number;
  /** 'switch' when only on/off values appear; 'continuous' when it sends in-between values. [T] on the NV10S pedal. */
  mode: 'none' | 'switch' | 'continuous';
  presses: number;
  /** Chord changes where the pedal was down just before: [clean (lifted within the window), total]. */
  cleanChanges: { clean: number; of: number } | null;
  /** Changes where the pedal stayed down across it while the previous chord's notes still sounded. */
  blur: { count: number; of: number } | null;
  /** Soft-pedal (CC67) presses: logged and shown, not judged in v1. */
  una: number;
  /** Sostenuto (CC66) presses, and the lowest and highest sustain value seen (0 to 127). */
  sostenuto: number;
  sustainRange: [number, number] | null;
}

export function pedalMetrics(events: Uint32Array | Decoded[], durationMs: number, notes: Note[], ref: GridRef | null): PedalMetrics {
  const ev = events instanceof Uint32Array ? decode(events) : events;
  const cc = ev.filter((e) => e.type === 0xb0 && e.d1 === 64);
  const vals = new Set(cc.map((e) => e.d2));
  const mode: PedalMetrics['mode'] = !cc.length ? 'none' : [...vals].some((v) => v > 20 && v < 107) ? 'continuous' : 'switch';
  const iv: [number, number][] = [];
  let down: number | null = null;
  let presses = 0;
  for (const e of cc) {
    if (e.d2 >= 64 && down === null) { down = e.t; presses++; }
    else if (e.d2 < 64 && down !== null) { iv.push([down, e.t]); down = null; }
  }
  if (down !== null) iv.push([down, durationMs]);
  const share = durationMs > 0 ? iv.reduce((s, [a, b]) => s + (b - a), 0) / durationMs : 0;
  const una = ev.filter((e) => e.type === 0xb0 && e.d1 === 67 && e.d2 >= 64).length;
  let cleanChanges: PedalMetrics['cleanChanges'] = null;
  let blur: PedalMetrics['blur'] = null;
  if (ref && iv.length) {
    let clean = 0, of = 0, bl = 0;
    const ups = iv.map(([, b]) => b);
    for (const c of changesOf(ref)) {
      const downBefore = iv.some(([a, b]) => a <= c.t + T.PEDAL_WINDOW_MS && b >= c.t - T.PEDAL_WINDOW_MS);
      if (!downBefore) continue;
      of++;
      if (ups.some((u) => Math.abs(u - c.t) <= T.PEDAL_WINDOW_MS)) clean++;
      else if (notesSounding(notes, c.t + T.PEDAL_WINDOW_MS).some((n) => n.tOn < c.t - 40)) bl++;
    }
    if (of) { cleanChanges = { clean, of }; blur = { count: bl, of }; }
  }
  const sostenuto = ev.filter((e) => e.type === 0xb0 && e.d1 === 66 && e.d2 >= 64).length;
  const sustainRange: [number, number] | null = cc.length ? [Math.min(...cc.map((e) => e.d2)), Math.max(...cc.map((e) => e.d2))] : null;
  return { share, mode, presses, cleanChanges, blur, una, sostenuto, sustainRange };
}
