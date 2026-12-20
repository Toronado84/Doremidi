// Every constant the Teacher Engine judges by, in one file (spec A5.2, A5.6). [T] marks a guess
// that Alex's own playing will tune; none of them is a fact about music.

export const T = {
  /** Notes within this many ms form one onset cluster (A3.4). */
  CLUSTER_MS: 35,
  /** A timing claim needs this many onsets in scope. */
  MIN_ONSETS: 16,
  /** A timing offset smaller than this is never reported, whatever the jitter floor. */
  TIMING_MIN_MS: 15,
  /** ...and it must also beat this many jitter floors. */
  TIMING_FLOORS: 2,
  /** Used when the Timing test has not been run. [T] */
  DEFAULT_FLOOR_MS: 8,
  /** A feature contrast ("only when X") needs this many events in each group. */
  MIN_GROUP: 5,
  /** A trend or habit across takes. */
  MIN_TAKES_TREND: 3,
  /** "Resolved" is this many consecutive takes under threshold. */
  RESOLVED_TAKES: 3,
  /** Anything about time of day or session length. */
  MIN_SESSIONS_TOD: 8,
  /** "Always" or "never" only from this many events with no exceptions. */
  ALWAYS_N: 12,
  /** Plateau: this many takes on the same reference with no improvement. */
  PLATEAU_TAKES: 5,
  /** An onset this close (in beats) to a beat is judged against it. */
  ON_BEAT_WINDOW: 0.2,
  /** A gap longer than this many beats is a hesitation. */
  HESITATION_BEATS: 1.5,
  /** Chord notes are "together" under this spread. */
  TOGETHER_MS: 25,
  /** Pedal lifts this close to a chord change count as a clean change. */
  PEDAL_WINDOW_MS: 120,
  /** Left-hand leap bigger than a fifth, in semitones. */
  LEAP_SEMITONES: 7,
  /** A contrast feature must be this large (standardised) to be named. */
  CONTRAST_EFFECT: 0.8,
  /** Velocity 10th to 90th percentile narrower than this is "flat". [T] */
  FLAT_RANGE: 14,
  /** Upbeats louder or softer than downbeats by this much is a pattern. [T] */
  EVENNESS_DIFF: 8,
  /** Share of strong beats on a chord tone that counts as a strength. */
  GUIDE_STRENGTH: 0.75,
  /** Hand-sync gap in ms worth naming. [T] */
  HAND_SYNC_MS: 30,
  /** Tempo drift worth naming, in BPM. [T] */
  DRIFT_BPM: 3,
  /** Priority = severity x leverage x persistence x (0.5 + fixability). */
  EFFECT_FOR_FULL_SEVERITY: 2,
  /** Recent takes read for persistence. */
  PERSISTENCE_TAKES: 5,
  /** Low-interval limits [pitch at or below, smallest allowed interval in semitones]; the usual rule of thumb. Alex reviews. [T] */
  LOW_INTERVALS: [[40, 12], [48, 7], [55, 3]] as [number, number][],
} as const;

export type Confidence = 'low' | 'medium' | 'high';

/** The smallest timing offset the engine will report, given this phone's jitter floor (A3.3, A5.2). */
export const timingThreshold = (floorMs: number) => Math.max(T.TIMING_FLOORS * floorMs, T.TIMING_MIN_MS);
