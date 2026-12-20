// The shapes the Teacher Engine passes around (spec A5.1 and A6). No DOM, no storage.
import type { Confidence } from './thresholds.ts';
import type { ImprovMetrics } from './metrics/improv.ts';

export type ProblemType = 'knowledge' | 'coordination' | 'reading' | 'attention' | 'feel';
export const PROBLEM_WORD: Record<ProblemType, string> = {
  knowledge: 'a knowledge problem', coordination: 'a coordination problem', reading: 'a reading or recall problem',
  attention: 'an attention or fatigue problem', feel: 'a feel problem',
};
/** A symbol per type, so colour never works alone (A6.1). */
export const PROBLEM_SYMBOL: Record<ProblemType, string> = { knowledge: '♪', coordination: '⇄', reading: '◔', attention: '≈', feel: '∿' };

export interface Scope { bars?: [number, number]; hand?: 'L' | 'R'; beat?: number; key?: string }

/** The feature that separates the bad onsets from the rest (A5.4). */
export interface When {
  feature: string;
  /** Plain words, e.g. "the beat after a left-hand leap bigger than a 5th". */
  text: string;
  /** How many onsets with the feature showed the problem, of how many. */
  hit: { n: number; of: number };
  /** The same for the onsets without it. */
  rest: { n: number; of: number };
  effect: number;
}

export interface Finding {
  id: string;
  metric: string;
  scope: Scope;
  value: number;
  unit: string;
  effect: number;
  n: number;
  confidence: Confidence;
  evidence: { takeId: string; bar: number }[];
  /** 'issue' is something to fix, 'strength' something to praise, 'info' a baseline fact. */
  kind: 'issue' | 'strength' | 'info';
  /** ± on the value, one standard error. */
  pm?: number;
  when?: When;
  type?: ProblemType;
  /** 5 or more takes on this with no improvement. */
  plateau?: boolean;
  priority?: number;
  /** A fact worth quoting, e.g. "F♯ on beat 3". */
  detail?: string;
  /** Takes (including this one) showing the same wrong note at the same place; 2 or more is a knowledge signal. */
  repeat?: number;
  /** Coordination and knowledge are both plausible: the Try is a 30-second probe take (A5.5). */
  probe?: boolean;
  /** Positive means late or high; used for wording. */
  direction?: 'late' | 'early' | 'high' | 'low';
}

export interface BarCell {
  bar: number;
  /** Mean onset offset in ms for this bar, null with no on-beat onsets. */
  offMs: number | null;
  wrong: number;
  vel: number | null;
  n: number;
  /** 0 (fine) to 3 (most trouble). */
  level: 0 | 1 | 2 | 3;
  type: ProblemType | null;
}

/** The small numbers kept per take so later takes can be compared (A7.1, A5.6). */
export interface CompactMetrics {
  offMean: number | null;
  offAbs: number | null;
  offSd: number | null;
  onsets: number;
  guideShare: number | null;
  chordToneShare: number | null;
  /** Pitch classes played wrong, as "bar:pc", for repeat-wrong detection. */
  wrongKeys: string[];
  velMean: number | null;
  velRange: number | null;
  spreadMedian: number | null;
  pedalClean: number | null;
  pedalShare: number;
  /** Improvisation facts, only for takes with the improvise aim (A4.7). */
  improv?: ImprovMetrics;
  /** Pedal facts for the brief to Claude: CC64 sustain, CC66 sostenuto, CC67 soft. */
  pedal?: { mode: 'none' | 'switch' | 'continuous'; presses: number; share: number; clean: [number, number] | null; blur: [number, number] | null; sostenuto: number; soft: number; range: [number, number] | null };
}

export interface Analysis {
  v: 1;
  takeId: string;
  startedAt: number;
  refId?: string;
  key?: string;
  speedPct?: number;
  tempo: number;
  aim?: string;
  hasRef: boolean;
  durationMs: number;
  floorMs: number;
  findings: Finding[];
  /** The finding id for the Fix, the next three behind "More", and the Win. */
  fixId: string | null;
  moreIds: string[];
  winId: string | null;
  aimId: string | null;
  baseId: string;
  bars: BarCell[];
  metrics: CompactMetrics;
  /** Whether the take hit a channel-mode flag or stuck notes; shown, never judged. */
  flags: string[];
}
