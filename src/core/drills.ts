// Drill checks: is this the chord that was asked for, and if not, the one
// thing to change. Plus loop scoring for the "Over the loop" drills.
// Pure functions; the screen feeds them held notes and timed line notes.
import type { Requirement, LoopGoal } from './course.ts';
import { pcName, pitchClass, type Accidentals } from './notes.ts';
import { summarise, TIMING_THRESHOLD_MS, type Placement, type TimingSummary } from './timing.ts';
import { degreeName, degreeOfPc, pcOf, symbolOf, tones, type ChordSpec, type Degree, type ShellShape } from './theory.ts';

export type ErrorTag =
  | 'wrong_quality' | 'wrong_inversion' | 'root_in_rootless' | 'seventh_not_resolving' | 'fifth_crowding'
  | 'rushing' | 'dragging' | 'swing_too_straight' | 'weak_on_strong_beats' | 'scale_runs_only'
  | 'no_space_between_phrases' | 'range_too_narrow';

export const ERROR_WHY: Record<ErrorTag, { why: string; do: string }> = {
  wrong_quality: { why: 'One wrong note changes the chord’s colour, and the ear hears a different chord.', do: 'Say the four degrees out loud before you play them.' },
  wrong_inversion: { why: 'With the root at the bottom the ear knows where it is; anything else is a different sound.', do: 'Find the root with the little finger first, then build up.' },
  root_in_rootless: { why: 'In a rootless voicing the bass owns the root; doubling it muddies the low end.', do: 'Leave the root to the bass and keep 3-5-7-9.' },
  seventh_not_resolving: { why: 'The 7th falling a step to the next 3rd is what makes a ii-V-I pull.', do: 'Hold the 7th, then move it down one key into the next chord.' },
  fifth_crowding: { why: 'The 5th adds weight but no information; in a shell it crowds the 3rd and 7th.', do: 'Leave the 5th out: root, 3rd, 7th.' },
  rushing: { why: 'Landing ahead of the beat makes the band sound late behind you.', do: 'Breathe on beat 4 and land with the ride, not before it.' },
  dragging: { why: 'Behind the beat by more than a touch sounds hesitant rather than laid back.', do: 'Pick the note before the bar line, then play it on the 1.' },
  swing_too_straight: { why: 'Even 8ths over a swing feel sound stiff.', do: 'Lean on the off-beats: long-short, like a triplet with the middle left out.' },
  weak_on_strong_beats: { why: 'Chord tones on the strong beats are what make a line sound like the changes.', do: 'Aim for the 3rd or 7th on beat 1; anything can lead to it.' },
  scale_runs_only: { why: 'Running scales up and down hides the changes.', do: 'Change direction on a chord tone.' },
  no_space_between_phrases: { why: 'Phrases need air; the space is part of the line.', do: 'Play two bars, rest two bars.' },
  range_too_narrow: { why: 'Staying in one small range flattens the shape of a solo.', do: 'Let each phrase start somewhere new.' },
};

export interface Check {
  /** Enough notes to judge. */
  ready: boolean;
  ok: boolean;
  tag: ErrorTag | null;
  /** One line: the single change that fixes it. */
  fix: string;
  missing: number[];   // target pitch classes not played
  extra: number[];     // pitch classes played that do not belong
  shape: ShellShape | null;
}

const NEED: Record<Requirement, Degree[]> = {
  'all-tones': ['root', 'third', 'fifth', 'seventh'],
  'root-position': ['root', 'third', 'fifth', 'seventh'],
  shell: ['root', 'third', 'seventh'],
  'guide-tones': ['third', 'seventh'],
};

export function targetPcs(c: ChordSpec, req: Requirement): number[] {
  return NEED[req].map((d) => pcOf(c, d));
}

/** Check the notes being held against the chord and requirement. */
export function checkVoicing(notes: number[], c: ChordSpec, req: Requirement, acc: Accidentals): Check {
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  const pcs = [...new Set(sorted.map(pitchClass))];
  const want = targetPcs(c, req);
  const missing = want.filter((p) => !pcs.includes(p));
  const extra = pcs.filter((p) => !want.includes(p));
  const name = (pc: number) => pcName(pc, acc);
  const sym = symbolOf(c, acc);
  const base = { missing, extra, shape: null as ShellShape | null };
  const ready = pcs.length >= want.length || extra.length > 0;
  if (!ready) return { ...base, ready, ok: false, tag: null, fix: '' };

  if (extra.length) {
    const e = extra[0];
    const d = degreeOfPc(c, e);
    // A chord tone that does not belong in this voicing type.
    if (d === 'fifth' && req === 'shell') return { ...base, ready, ok: false, tag: 'fifth_crowding', fix: `Leave out the 5th (${name(e)}): a shell is root, 3rd and 7th.` };
    if (d === 'root' && req === 'guide-tones') return { ...base, ready, ok: false, tag: 'root_in_rootless', fix: `Leave out the root (${name(e)}): just the 3rd and 7th.` };
    if (d === 'fifth') return { ...base, ready, ok: false, tag: 'fifth_crowding', fix: `Leave out the 5th (${name(e)}).` };
    // A note one key away from a missing degree: the wrong version of it.
    for (const m of missing) {
      if ((e - m + 12) % 12 === 1 || (m - e + 12) % 12 === 1) {
        const deg = degreeName(c, degreeOfPc(c, m)!);
        return { ...base, ready, ok: false, tag: 'wrong_quality', fix: `The ${deg} of ${sym} is ${name(m)}, not ${name(e)}.` };
      }
    }
    return { ...base, ready, ok: false, tag: 'wrong_quality', fix: `${name(e)} is not in ${sym}${req === 'shell' || req === 'guide-tones' ? ' voiced like this' : ''}. Leave it out.` };
  }
  if (missing.length) {
    const m = missing[0];
    return { ...base, ready, ok: false, tag: 'wrong_quality', fix: `Add the ${degreeName(c, degreeOfPc(c, m)!)} (${name(m)}).` };
  }
  if ((req === 'root-position' || req === 'shell') && pitchClass(sorted[0]) !== c.root) {
    return { ...base, ready, ok: false, tag: 'wrong_inversion', fix: `Put ${name(c.root)} at the bottom.` };
  }
  let shape: ShellShape | null = null;
  if (req === 'shell') {
    if (sorted.length > 3 && sorted.filter((n) => pitchClass(n) === c.root).length > 1) {
      return { ...base, ready, ok: false, tag: 'wrong_quality', fix: 'Three notes only: one root, the 3rd and the 7th.' };
    }
    shape = pitchClass(sorted[1]) === pcOf(c, 'third') ? '137' : '173';
  }
  return { ...base, ready, ok: true, tag: null, fix: '', shape };
}

/** Did a 7th in the last voicing fall by a half or whole step to the 3rd of this one? */
export function seventhFalls(prev: ChordSpec, prevNotes: number[], next: ChordSpec, nextNotes: number[]): boolean {
  const sevenths = prevNotes.filter((n) => pitchClass(n) === pcOf(prev, 'seventh'));
  const thirds = nextNotes.filter((n) => pitchClass(n) === pcOf(next, 'third'));
  return sevenths.some((s) => thirds.some((t) => s - t === 1 || s - t === 2));
}

export function resolveFix(prev: ChordSpec, next: ChordSpec, acc: Accidentals): string {
  return `Let the 7th of ${symbolOf(prev, acc)} (${pcName(pcOf(prev, 'seventh'), acc)}) fall to ${pcName(pcOf(next, 'third'), acc)}, the 3rd of ${symbolOf(next, acc)}.`;
}

// ---------- Over the loop ----------

export interface LoopNote { note: number; place: Placement; hand: 'lh' | 'rh' }
export interface BarResult { bar: number; chord: ChordSpec; ok: boolean; played: number[]; landing: number | null; why: string }
export interface LoopResult {
  goal: LoopGoal;
  bars: BarResult[];
  accuracy: number;          // 0-1
  timing: TimingSummary | null;
  tag: ErrorTag | null;
}

const isGuide = (c: ChordSpec, pc: number) => {
  const d = degreeOfPc(c, pc);
  return d === 'third' || d === 'seventh';
};

/**
 * Score loop bars. `chordAt(bar, beat)` gives the chord sounding at a bar
 * (1-based from the band's start) and beat, or null for the count-in.
 */
export function scoreLoop(goal: LoopGoal, notes: LoopNote[], bars: number[], chordAt: (bar: number, beat: number) => ChordSpec | null, acc: Accidentals): LoopResult {
  const rh = notes.filter((n) => n.hand === 'rh');
  const judged: Placement[] = [];
  const out: BarResult[] = [];
  let prevLanding: number | null = null;
  for (const bar of bars) {
    const chord = chordAt(bar, 1);
    if (!chord) continue;
    const at3 = chordAt(bar, 3) ?? chord;
    const inBar = rh.filter((n) => n.place.bar === bar);
    const played = inBar.map((n) => n.note);
    const onBeat = (beat: number) => inBar.find((n) => n.place.beat === beat && n.place.sub === 0) ?? null;
    let ok = false;
    let why = '';
    let landing: number | null = null;
    if (goal === 'land-3-7' || goal === 'guide-tone-line') {
      const n = onBeat(1);
      landing = n?.note ?? null;
      if (n) judged.push(n.place);
      if (!n) why = 'nothing on beat 1';
      else if (!isGuide(chord, pitchClass(n.note))) why = `${pcName(pitchClass(n.note), acc)} is not the 3rd or 7th of ${symbolOf(chord, acc)}`;
      else if (goal === 'guide-tone-line' && prevLanding !== null && Math.abs(n.note - prevLanding) > 2) why = `leapt ${Math.abs(n.note - prevLanding)} semitones; step or hold`;
      else ok = true;
      if (n) prevLanding = n.note;
    } else if (goal === 'land-3-7-twice') {
      const a = onBeat(1);
      const b = onBeat(3);
      for (const n of [a, b]) if (n) judged.push(n.place);
      landing = a?.note ?? null;
      ok = !!a && !!b && isGuide(chord, pitchClass(a.note)) && isGuide(at3, pitchClass(b.note));
      why = ok ? '' : !a || !b ? `missed beat ${!a ? 1 : 3}` : 'not a 3rd or 7th on every target beat';
    } else {
      const strong = inBar.filter((n) => n.place.strong);
      strong.forEach((n) => judged.push(n.place));
      const good = strong.filter((n) => degreeOfPc(chordAt(bar, n.place.beat) ?? chord, pitchClass(n.note)) !== null).length;
      ok = strong.length >= 2 && good / strong.length >= 0.75;
      landing = strong[0]?.note ?? null;
      why = ok ? '' : strong.length < 2 ? 'too few notes on the beats' : `${strong.length - good} of ${strong.length} beats off the chord`;
    }
    out.push({ bar, chord, ok, played, landing, why });
  }
  const accuracy = out.length ? out.filter((b) => b.ok).length / out.length : 0;
  const timing = judged.length >= 3 ? summarise(judged) : null;
  let tag: ErrorTag | null = null;
  if (accuracy < 0.7) tag = 'weak_on_strong_beats';
  else if (timing && Math.abs(timing.meanMs) >= TIMING_THRESHOLD_MS && timing.trend !== 'steady') tag = timing.trend === 'rushing' ? 'rushing' : 'dragging';
  return { goal, bars: out, accuracy, timing, tag };
}

/** The bar that most needs hearing again: a miss, else the worst timed. */
export function worstBar(r: LoopResult): BarResult | null {
  return r.bars.find((b) => !b.ok && b.played.length) ?? r.bars.find((b) => !b.ok) ?? null;
}

/** Notes for one item of practice, as text for the coach. */
export const tonesText = (c: ChordSpec, acc: Accidentals) => tones(c).map((p) => pcName(p, acc)).join(' ');
