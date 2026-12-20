// Slider logic (spec B5.4). Pure: the DOM component only draws it.

export interface SliderSpec {
  min: number;
  max: number;
  step: number;
  /** Where Reset (double-tap) returns to. */
  def: number;
  /** Musical values the thumb snaps to. */
  detents?: readonly number[];
  /** Detent capture width, in the slider's own units. Defaults to 2.5% of the range. */
  capture?: number;
  unit?: string;
  /** Spoken or shown names for particular values (the Swing detents). */
  names?: Record<number, string>;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Nearest step, inside the range. */
export function quantise(spec: SliderSpec, v: number): number {
  const q = Math.round((v - spec.min) / spec.step) * spec.step + spec.min;
  return clamp(round(q, spec.step), spec.min, spec.max);
}

/** Round away float noise from steps like 0.05. */
function round(v: number, step: number): number {
  const d = Math.max(0, Math.ceil(-Math.log10(step)) + 1);
  return Math.round(v * 10 ** d) / 10 ** d;
}

/** The detent within reach of `v`, if any. */
export function detentFor(spec: SliderSpec, v: number): number | null {
  if (!spec.detents?.length) return null;
  const reach = spec.capture ?? (spec.max - spec.min) * 0.025;
  let best: number | null = null;
  for (const d of spec.detents) {
    if (Math.abs(d - v) <= reach && (best === null || Math.abs(d - v) < Math.abs(best - v))) best = d;
  }
  return best;
}

/** Drag result: snapped to a detent when close, else to the step. `snapped` says a detent was hit. */
export function fromDrag(spec: SliderSpec, raw: number): { value: number; snapped: boolean } {
  const d = detentFor(spec, raw);
  return d !== null ? { value: d, snapped: true } : { value: quantise(spec, raw), snapped: false };
}

/** One tap on a stepper. */
export function stepBy(spec: SliderSpec, v: number, dir: 1 | -1): number {
  return quantise(spec, v + dir * spec.step);
}

/** Typed entry: a number inside the range, or null when it cannot be read. */
export function parseEntry(spec: SliderSpec, text: string): number | null {
  const t = text.replace(/[^\d.\-]/g, '');
  const n = Number(t);
  if (!t || !Number.isFinite(n)) return null;
  return quantise(spec, n);
}

/** What a screen reader hears. */
export function valueText(spec: SliderSpec, v: number): string {
  return spec.names?.[v] ?? `${v}${spec.unit ? ` ${spec.unit}` : ''}`;
}

/** Keyboard: arrows move one step, Page keys ten, Home and End jump. Returns null for other keys. */
export function keyValue(spec: SliderSpec, v: number, key: string): number | null {
  switch (key) {
    case 'ArrowRight': case 'ArrowUp': return stepBy(spec, v, 1);
    case 'ArrowLeft': case 'ArrowDown': return stepBy(spec, v, -1);
    case 'PageUp': return quantise(spec, v + spec.step * 10);
    case 'PageDown': return quantise(spec, v - spec.step * 10);
    case 'Home': return spec.min;
    case 'End': return spec.max;
    default: return null;
  }
}

/** Tap-tempo: the BPM from the last few taps (ms timestamps), or null with fewer than two. */
export function tapTempo(taps: number[], lo = 40, hi = 200): number | null {
  const recent = taps.slice(-6);
  // A pause of 2 s or more starts a fresh count.
  let from = 0;
  for (let i = 1; i < recent.length; i++) if (recent[i] - recent[i - 1] > 2000) from = i;
  const t = recent.slice(from);
  if (t.length < 2) return null;
  const mean = (t[t.length - 1] - t[0]) / (t.length - 1);
  return clamp(Math.round(60000 / mean), lo, hi);
}

/** Pair for the Loop slider: snaps to whole bars with at least one bar between thumbs. */
export function loopRange(totalBars: number, a: number, b: number, moved: 'a' | 'b'): [number, number] {
  let lo = clamp(Math.round(a), 1, totalBars);
  let hi = clamp(Math.round(b), 1, totalBars);
  if (moved === 'a') lo = Math.min(lo, hi);
  else hi = Math.max(hi, lo);
  return [lo, hi];
}

// --- The sliders the app needs (B5.4) ---
export const TEMPO: SliderSpec = { min: 40, max: 200, step: 1, def: 100, detents: [40, 60, 80, 100, 120, 140, 160, 180, 200], capture: 1.5, unit: 'BPM' };
export const SPEED: SliderSpec = { min: 50, max: 120, step: 1, def: 100, detents: [50, 70, 85, 100], capture: 2, unit: '%' };
export const SWING_NAMES: Record<number, string> = { 0: 'Straight', 25: 'Light', 50: 'Medium', 75: 'Hard', 100: 'Shuffle' };
export const SWING: SliderSpec = { min: 0, max: 100, step: 5, def: 50, detents: [0, 25, 50, 75, 100], capture: 4, names: SWING_NAMES };
export const LEVEL: SliderSpec = { min: 0, max: 100, step: 1, def: 70, unit: '%' };
