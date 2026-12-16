// Touch, clash check and register bands (from Alex's Harmony_Spec). Pure, no DOM.

export interface Stats { mean: number; sd: number; n: number }

export function stats(values: number[]): Stats {
  const n = values.length;
  if (!n) return { mean: 0, sd: 0, n: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  return { mean, sd: Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n), n };
}

export interface Touch { left: Stats; right: Stats }

export function touch(onsets: { note: number; vel: number }[], split: number): Touch {
  return {
    left: stats(onsets.filter((o) => o.note < split).map((o) => o.vel)),
    right: stats(onsets.filter((o) => o.note >= split).map((o) => o.vel)),
  };
}

export type Part = 'player' | 'bass' | 'chords' | 'synth';
export interface Clash { a: number; b: number; partA: Part; partB: Part }

/** A semitone rub (minor 2nd or major 7th) within an octave between two different parts. */
export function clashes(parts: Partial<Record<Part, number[]>>): Clash[] {
  const out: Clash[] = [];
  const entries = Object.entries(parts) as [Part, number[]][];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [pa, na] = entries[i];
      const [pb, nb] = entries[j];
      for (const a of na) for (const b of nb) {
        const d = Math.abs(a - b);
        if (d === 1 || d === 11) out.push({ a, b, partA: pa, partB: pb });
      }
    }
  }
  return out;
}

export const BANDS = { bass: [28, 48], chords: [52, 72], lead: [72, 88] } as const;
export type Band = keyof typeof BANDS;

/** Share of notes outside a band, 0-1. A part is flagged when most of a take sits outside. */
export function outsideBand(notes: number[], band: Band): number {
  if (!notes.length) return 0;
  const [lo, hi] = BANDS[band];
  return notes.filter((n) => n < lo || n > hi).length / notes.length;
}
