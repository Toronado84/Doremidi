// Per-take aggregates (spec M6), computed once and kept forever. Pure.
import { decode, typeName, type BufferCounts, type Decoded } from './buffer.ts';
import { clusters, deriveNotes, type Note } from '../teacher/notes.ts';

/** Onsets below this velocity are flagged: soft keys are the least reliable for timing. [T] */
export const SOFT_VELOCITY = 20;

export interface Range { min: number; max: number }
export interface TakeSummary {
  durationMs: number;
  events: number;
  counts: Record<string, number>;
  velHist: number[];
  pitchHist: number[];
  softOnsets: number;
  onsets: number;
  clusters: number;
  pedalShare: number;
  controllers: Record<string, { min: number; max: number; changes: number }>;
  bend?: Range;
  pressure?: Range;
  tempoBpm?: number;
  activeSensing: number;
  activeSensingLongestGapMs: number;
  sysexDropped: number;
  malformed: number;
  dropped: number;
  orphanOffs: number;
  stuck: number;
  flagged: boolean;
}

export function summarise(events: Uint32Array, durationMs: number, extra?: Partial<BufferCounts>): TakeSummary {
  const ev = decode(events);
  const counts: Record<string, number> = {};
  const velHist = new Array<number>(128).fill(0);
  const pitchHist = new Array<number>(128).fill(0);
  const controllers: TakeSummary['controllers'] = {};
  const lastCc = new Map<number, number>();
  let bend: Range | undefined;
  let pressure: Range | undefined;
  let onsets = 0;
  let soft = 0;
  const clockT: number[] = [];
  for (const e of ev) {
    const name = typeName(e.type);
    counts[name] = (counts[name] ?? 0) + 1;
    if (e.type === 0x90 && e.d2 > 0) {
      velHist[e.d2]++; pitchHist[e.d1]++; onsets++;
      if (e.d2 < SOFT_VELOCITY) soft++;
    } else if (e.type === 0xb0) {
      const k = String(e.d1);
      const c = controllers[k] ?? (controllers[k] = { min: e.d2, max: e.d2, changes: 0 });
      c.min = Math.min(c.min, e.d2); c.max = Math.max(c.max, e.d2);
      if (lastCc.get(e.d1 | (e.ch << 8)) !== e.d2) c.changes++;
      lastCc.set(e.d1 | (e.ch << 8), e.d2);
    } else if (e.type === 0xe0) {
      const v = ((e.d2 << 7) | e.d1) - 8192;
      bend = bend ? { min: Math.min(bend.min, v), max: Math.max(bend.max, v) } : { min: v, max: v };
    } else if (e.type === 0xd0 || e.type === 0xa0) {
      const v = e.type === 0xd0 ? e.d1 : e.d2;
      pressure = pressure ? { min: Math.min(pressure.min, v), max: Math.max(pressure.max, v) } : { min: v, max: v };
    } else if (e.type === 0xf8) clockT.push(e.t);
  }
  const model = deriveNotes(ev, durationMs);
  let tempoBpm: number | undefined;
  if (clockT.length >= 3) {
    const d = clockT.slice(1).map((t, i) => t - clockT[i]).sort((a, b) => a - b);
    const med = d[Math.floor(d.length / 2)];
    if (med > 0) tempoBpm = Math.round((60000 / med) * 10) / 10;
  }
  return {
    durationMs, events: ev.length, counts, velHist, pitchHist, softOnsets: soft, onsets,
    clusters: clusters(model.notes).length,
    pedalShare: durationMs > 0 ? Math.min(1, model.sustainMs / durationMs) : 0,
    controllers, bend, pressure, tempoBpm,
    activeSensing: extra?.activeSensing ?? 0,
    activeSensingLongestGapMs: Math.round(extra?.activeSensingLongestGapMs ?? 0),
    sysexDropped: extra?.sysexDropped ?? 0,
    malformed: extra?.malformed ?? 0,
    dropped: extra?.dropped ?? 0,
    orphanOffs: model.orphanOffs,
    stuck: model.notes.filter((n) => n.stuck).length,
    flagged: model.flagged,
  };
}

// --- The note ledger: one row per MIDI note 21-108, across all takes ---
export interface LedgerRow {
  pitch: number;
  onsets: number;
  velMean: number;
  /** Sum of squared deviations (Welford), so the spread can be merged without raw takes. */
  velM2: number;
  errors: number;
  lastPlayed: number;
}
export const LOWEST_KEY = 21;
export const HIGHEST_KEY = 108;

export const velSd = (r: LedgerRow) => (r.onsets > 1 ? Math.sqrt(r.velM2 / (r.onsets - 1)) : 0);

/** Fold a take's notes into the ledger. Returns only the rows that changed. */
export function mergeLedger(rows: Map<number, LedgerRow>, notes: Note[], playedAt: number, errorsByPitch?: Map<number, number>): LedgerRow[] {
  const touched = new Map<number, LedgerRow>();
  for (const n of notes) {
    if (n.pitch < LOWEST_KEY || n.pitch > HIGHEST_KEY) continue;
    const r = touched.get(n.pitch) ?? { ...(rows.get(n.pitch) ?? { pitch: n.pitch, onsets: 0, velMean: 0, velM2: 0, errors: 0, lastPlayed: 0 }) };
    r.onsets++;
    const d = n.onVel - r.velMean;
    r.velMean += d / r.onsets;
    r.velM2 += d * (n.onVel - r.velMean);
    r.lastPlayed = Math.max(r.lastPlayed, playedAt);
    touched.set(n.pitch, r);
  }
  errorsByPitch?.forEach((c, pitch) => {
    const r = touched.get(pitch) ?? { ...(rows.get(pitch) ?? { pitch, onsets: 0, velMean: 0, velM2: 0, errors: 0, lastPlayed: 0 }) };
    r.errors += c;
    touched.set(pitch, r);
  });
  touched.forEach((r, k) => rows.set(k, r));
  return [...touched.values()];
}

export type { Decoded };
