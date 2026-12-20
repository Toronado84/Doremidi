// The debrief (spec A6): generated on the phone from templates. Every sentence carries the id of the
// finding it states, and a test checks that no sentence exists without one. Plain, short, calm,
// British spelling; honest first, then the way forward. No hype, no exclamation marks.
import type { Analysis, BarCell, Finding, ProblemType } from './types.ts';
import { PROBLEM_SYMBOL } from './types.ts';
import type { Confidence } from './thresholds.ts';
import { T } from './thresholds.ts';

export interface Sentence { text: string; findingId: string }

export interface Exercise {
  type: 'probe' | 'hands-separate' | 'decompose' | 'look-ahead' | 'break' | 'rhythm-first' | 'accent' | 'pedal' | 'block-chords' | 'faster' | 'change-method' | 'improv';
  text: string;
  bars: [number, number] | null;
  speedPct: number;
  hands: 'L' | 'R' | 'both';
  minutes: number;
  findingId: string;
  /** What Start launches: the same loop, the same key, at this tempo. Null when there is no loop to launch. */
  launch: { chunkId: string; key: string; tempo: number; bars: [number, number] | null; aim: string } | null;
}

export interface Ask { id: string; q: string; answers: string[]; findingId: string }
export interface CompareRow { label: string; now: string; last: string; month: string }

export interface Debrief {
  headline: Sentence;
  aim: Sentence | null;
  win: Sentence[];
  fix: Sentence[];
  try: Sentence;
  exercise: Exercise;
  bars: BarCell[];
  compare: CompareRow[];
  ask: Ask | null;
  more: Sentence[];
  hasFix: boolean;
  /** Words in headline, aim, win, fix and try: the part before "More". */
  words: number;
  flags: string[];
}

export interface DebriefOpts {
  /** The chord symbol at a bar (1-based after the count-in), for the Try. */
  symbolAt?: (bar: number) => string | null;
  /** Earlier analyses on the same reference, oldest first. */
  history?: Analysis[];
  /** Answers already given for this take. */
  answered?: { q: string; a: string }[];
  now?: number;
}

const AIM_LABEL: Record<string, string> = { time: 'time', notes: 'notes', dynamics: 'dynamics', 'guide-tones': 'guide tones', improv: 'improvising' };
export const AIMS: { id: string; label: string }[] = [
  { id: 'time', label: 'Time' }, { id: 'notes', label: 'Notes' }, { id: 'dynamics', label: 'Dynamics' }, { id: 'guide-tones', label: 'Guide tones' }, { id: 'improv', label: 'Improvise' }, { id: '', label: 'No aim' },
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (x: number) => String(Math.round(Math.abs(x)));
const pm = (f: Finding) => (f.pm !== undefined && f.pm >= 1 ? ` (±${Math.round(f.pm)})` : '');
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** The wording is set by confidence (A5.3). Never "always" or "never" below n 12. */
const hedge = (c: Confidence, high: string, medium: string, low: string) => (c === 'high' ? high : c === 'medium' ? medium : low);

function barsText(f: Finding, total: number): { text: string; plural: boolean } {
  const b = f.scope.bars;
  if (!b || (b[0] === 1 && b[1] === total)) return { text: 'The loop', plural: false };
  if (b[0] === b[1]) return { text: `Bar ${b[0]}`, plural: false };
  return { text: `Bars ${b[0]}–${b[1]}`, plural: true };
}
const handText = (f: Finding) => (f.scope.hand === 'L' ? 'the left hand ' : f.scope.hand === 'R' ? 'the right hand ' : '');

/** One finding as one sentence. */
export function describe(f: Finding, _a: Analysis, totalBars: number): string {
  const sc = barsText(f, totalBars);
  const be = (c: Confidence) => hedge(c, sc.plural ? 'are' : 'is', sc.plural ? 'look' : 'looks', sc.plural ? 'might be' : 'might be');
  switch (f.metric) {
    case 'take.size': return `${f.value} ${plural(f.value, 'note', 'notes')} landed on the grid.`;
    case 'offset.mean': {
      if (f.when && f.id.startsWith('offset.mean@when:')) {
        const w = f.when;
        const lateWord = f.direction === 'late' ? 'late' : 'early';
        return `${cap(w.text)} ${hedge(f.confidence, 'is', 'looks', 'might be')} ${lateWord}, by about ${num(f.value)} ms${pm(f)}: ${w.hit.n} of ${w.hit.of} times, against ${w.rest.n} of ${w.rest.of} other beats.`;
      }
      const hand = handText(f);
      const lateWord = f.direction === 'late' ? 'late' : 'early';
      const how = f.confidence === 'high' ? `by ${num(f.value)} ms${pm(f)} on average` : `by about ${num(f.value)} ms${pm(f)}`;
      const subj = hand ? (sc.text === 'The loop' ? cap(hand.trim()) : `${cap(hand.trim())} in ${sc.text.toLowerCase()}`) : sc.text;
      return `${subj} ${be(f.confidence)} ${lateWord}, ${how}${f.confidence === 'low' ? '; worth a look' : ''}.`;
    }
    case 'offset.steady': return `Time sat close to the beat: ${num(f.value)} ms ${f.value >= 0 ? 'late' : 'early'} on average${pm(f)}, over ${f.n} notes.`;
    case 'offset.improved': return `Timing is ${num(f.value)} ms closer to the beat than last take.`;
    case 'drift': return `${cap(hedge(f.confidence, `over the take you ${f.direction === 'late' ? 'dragged' : 'rushed'}`, `over the take you seem to have ${f.direction === 'late' ? 'dragged' : 'rushed'}`, `you might have ${f.direction === 'late' ? 'dragged' : 'rushed'} a little`))} by about ${num(f.value)} BPM against the band.`;
    case 'hesitation': return `${cap(hedge(f.confidence, 'play stalled', 'play seems to have stalled', 'play might have stalled'))} ${f.value} times, around ${sc.text.toLowerCase()}.`;
    case 'pitch.wrong': {
      const where = sc.text;
      if (f.repeat && f.repeat >= 2) return `${where}: ${f.detail} again; the same note in ${f.repeat} takes.`;
      return `${where} ${hedge(f.confidence, 'has', 'looks to have', 'might have')} ${plural(f.value, 'a note', 'notes')} off the chord on a strong beat${f.detail ? ` (${f.detail})` : ''}.`;
    }
    case 'pitch.missed': return `There was nothing on beat 1 in ${f.value} ${plural(f.value, 'bar', 'bars')}.`;
    case 'guide.land': return f.kind === 'strength'
      ? `Guide tones landed on beat 1 in ${f.value} of ${f.n} bars (${Math.round((f.value / f.n) * 100)}%).`
      : `A 3rd or 7th landed on beat 1 in only ${f.value} of ${f.n} bars.`;
    case 'vel.range': return `${cap(hedge(f.confidence, 'touch', 'touch seems to have', 'touch might have'))} stayed in a narrow band: ${f.value} velocity steps from soft to loud.`;
    case 'vel.evenness': return `Upbeats were ${num(f.value)} ${f.value > 0 ? 'louder' : 'softer'} than downbeats on average.`;
    case 'chord.spread': return `Chord notes ${hedge(f.confidence, 'landed', 'seem to land', 'might land')} ${f.value} ms apart (median); together is under ${T.TOGETHER_MS}.`;
    case 'chord.handSync': return `The right hand ${hedge(f.confidence, 'lands', 'seems to land', 'might land')} ${num(f.value)} ms ${f.value > 0 ? 'after' : 'before'} the left${pm(f)}.`;
    case 'lowMud': return `${f.value} ${plural(f.value, 'chord', 'chords')} had notes crowded low down.`;
    case 'voiceLeading': return f.kind === 'strength'
      ? `The 7th fell to the next 3rd in ${f.value} of ${f.n} changes.`
      : `The 7th fell to the next 3rd in only ${f.value} of ${f.n} changes.`;
    case 'pedal.blur': return `The pedal stayed down through ${f.value} of ${f.n} chord changes, so chords ${hedge(f.confidence, 'blurred', 'seem to have blurred', 'might have blurred')} together.`;
    case 'pedal.clean': return `The pedal came up cleanly on ${f.value} of ${f.n} chord changes.`;
    case 'improv.ct': return f.kind === 'strength' ? `${f.value} of ${f.n} notes on beats 1 and 3 were chord tones.` : `Only ${f.value} of ${f.n} notes on beats 1 and 3 were chord tones.`;
    case 'improv.guide': return f.kind === 'strength' ? `${f.value} of ${f.n} chord changes started on a 3rd or 7th.` : `Only ${f.value} of ${f.n} chord changes started on a 3rd or 7th.`;
    case 'improv.form': return f.kind === 'strength' ? `You came back in on a chord tone at the top of all ${f.n} choruses.` : `Only ${f.value} of ${f.n} choruses came back in on a chord tone at the top, so the form may have slipped.`;
    case 'improv.start': return `All ${f.value} phrases started on beat 1.`;
    case 'improv.space': return `Only ${f.value}% of the take was silent: the line hardly stopped.`;
    case 'improv.outside': return `${f.value} notes were outside the chord scale, and ${f.unit.replace(/^.*, /, '')}.`;
    case 'improv.vocab': return `The rhythm barely changed (${f.value} bits of variety).`;
    case 'improv.rut': return `The same three-note shape turned up in ${f.value} takes (${f.unit.replace(/^.*shape /, '')}).`;
    default: return `${f.metric}: ${f.value} ${f.unit}.`;
  }
}

const whyText = (type: ProblemType, c: Confidence, a: Analysis): string => {
  const lead = hedge(c, 'This is', 'This looks like', 'This might be');
  switch (type) {
    case 'coordination': return `${lead} a preparation problem, not a note problem.`;
    case 'knowledge': return `${lead} a knowledge problem: the note, not the hands.`;
    case 'reading': return `${lead} a reading problem: the chord arrives late, then the hands move.`;
    case 'attention': return `${lead} tiredness or attention: it gets worse as the take goes on.`;
    case 'feel': return a.metrics.chordToneShare !== null && a.metrics.chordToneShare >= 0.85
      ? `${lead} a feel problem: the notes are right, the time or touch differs.`
      : `${lead} a feel problem: how it is played, not which notes.`;
  }
};

const METHODS: { type: Exercise['type']; text: string }[] = [
  { type: 'change-method', text: 'Play it backwards, last bar first, two minutes.' },
  { type: 'change-method', text: 'Sing the line as you play it, bars one at a time.' },
  { type: 'change-method', text: 'Shrink it: just two bars, until it is boring.' },
  { type: 'change-method', text: 'Clap or tap the rhythm alone first, then play it.' },
];

function exercise(f: Finding | null, win: Finding | null, a: Analysis, o: DebriefOpts, total: number): Exercise {
  const chunkId = a.refId?.startsWith('chunk:') ? a.refId.slice(6) : null;
  const target = a.speedPct ? a.tempo / (a.speedPct / 100) : a.tempo;
  const launch = (pct: number, bars: [number, number] | null, aim: string): Exercise['launch'] => (chunkId && a.key
    ? { chunkId, key: a.key, tempo: Math.max(40, Math.min(200, Math.round(target * pct / 100))), bars, aim } : null);
  if (!f) {
    const tempo = Math.min(200, Math.round(a.tempo + 10));
    return { type: 'faster', text: `Again at ${tempo} BPM, ten faster. Two minutes.`, bars: null, speedPct: Math.round(((a.speedPct ?? 100) * tempo) / a.tempo), hands: 'both', minutes: 2, findingId: win?.id ?? a.baseId,
      launch: chunkId && a.key ? { chunkId, key: a.key, tempo, bars: null, aim: a.aim ?? '' } : null };
  }
  const bars: [number, number] = f.scope.bars ?? [1, total];
  const range = !a.hasRef ? 'Any four bars' : bars[0] === bars[1] ? `Bar ${bars[0]}` : `Bars ${bars[0]}–${bars[1]}`;
  const base = { bars, minutes: 2, findingId: f.id };
  if (f.plateau) {
    const m = METHODS[(a.takeId.length + total) % METHODS.length];
    return { ...base, type: 'change-method', text: m.text, speedPct: 70, hands: 'both', launch: launch(70, bars, a.aim ?? '') };
  }
  if (f.probe) return { ...base, type: 'probe', text: `A 30-second probe: ${range.toLowerCase()} at 70%, hands together. Clean means coordination or tempo; not clean means knowledge.`, speedPct: 70, hands: 'both', minutes: 1, launch: launch(70, bars, a.aim ?? '') };
  switch (f.type) {
    case 'coordination': {
      const hand: Exercise['hands'] = f.when?.feature === 'leapR' || f.scope.hand === 'R' ? 'R' : 'L';
      return { ...base, type: 'hands-separate', text: `${range} at 70%, ${hand === 'L' ? 'left' : 'right'} hand alone, landing the second chord early on purpose. Then both hands. Two minutes.`, speedPct: 70, hands: hand, launch: launch(70, bars, a.aim ?? '') };
    }
    case 'knowledge': {
      const sym = o.symbolAt?.(bars[0]);
      return { ...base, type: 'decompose', text: `Name the chord tones of ${sym ?? 'the chord'}, play them one at a time, then ${range.toLowerCase()} at 60%. Two minutes.`, speedPct: 60, hands: 'both', launch: launch(60, bars, a.aim ?? '') };
    }
    case 'reading': return { ...base, type: 'look-ahead', text: `Say the chord names one bar ahead while you play ${range.toLowerCase()} at 70%. Two minutes.`, speedPct: 70, hands: 'both', launch: launch(70, bars, a.aim ?? '') };
    case 'attention': return { ...base, type: 'break', text: 'Take a short break now, then put this loop first next time.', speedPct: 100, hands: 'both', minutes: 2, launch: null };
    default: {
      if (f.metric === 'improv.form') return { ...base, type: 'improv', text: 'Count the bars out loud (1 2 3 4, 2 2 3 4…) for two choruses, then play with the chart faded one step. Two minutes.', speedPct: 70, hands: 'both', launch: null };
      if (f.metric === 'improv.start') return { ...base, type: 'improv', text: 'Play four choruses where every phrase starts on the "and" of 2, or beat 4. No phrase may start on beat 1. Two minutes.', speedPct: 80, hands: 'both', launch: launch(80, bars, 'improv') };
      if (f.metric === 'improv.space') return { ...base, type: 'improv', text: 'Play two bars, then rest two bars, over the loop. Rests are part of the line. Two minutes.', speedPct: 80, hands: 'both', launch: launch(80, bars, 'improv') };
      if (f.metric === 'improv.guide' || f.metric === 'improv.ct') return { ...base, type: 'improv', text: 'Start each chord on its 3rd or 7th, then move by step. Only those two notes to begin with. Two minutes.', speedPct: 70, hands: 'both', launch: launch(70, bars, 'improv') };
      if (f.metric === 'improv.outside') return { ...base, type: 'improv', text: 'Any note outside the scale must move by step within one beat. Play slowly and say the chord scale first. Two minutes.', speedPct: 70, hands: 'both', launch: launch(70, bars, 'improv') };
      if (f.metric === 'improv.vocab' || f.metric === 'improv.rut') return { ...base, type: 'improv', text: 'Pick a rhythm you have not used this week, say it out loud, then play it on one note over the loop. Then add notes. Two minutes.', speedPct: 80, hands: 'both', launch: launch(80, bars, 'improv') };
      if (f.metric === 'vel.range' || f.metric.startsWith('vel.')) return { ...base, type: 'accent', text: `${range} at 80%: shape one phrase loud, then soft, on purpose. Two minutes.`, speedPct: 80, hands: 'both', launch: launch(80, bars, 'dynamics') };
      if (f.metric.startsWith('pedal')) return { ...base, type: 'pedal', text: `${range} at 70%: lift the pedal as each chord changes. Two minutes.`, speedPct: 70, hands: 'both', launch: launch(70, bars, a.aim ?? '') };
      if (f.metric === 'chord.spread') return { ...base, type: 'block-chords', text: 'Play each chord as one block, five times, then in the loop at 70%. Two minutes.', speedPct: 70, hands: 'both', launch: launch(70, bars, a.aim ?? '') };
      return { ...base, type: 'rhythm-first', text: `Tap the beat on your knee, then ${range.toLowerCase()} with the band at 80%. Two minutes.`, speedPct: 80, hands: 'both', launch: launch(80, bars, 'time') };
    }
  }
}

function askFor(f: Finding | null, a: Analysis, o: DebriefOpts): Ask | null {
  if (o.answered?.length) return null;
  if (!f) return a.hasRef ? { id: 'hear', q: 'Could you hear the 7th resolve?', answers: ['Yes', 'Partly', 'No'], findingId: a.baseId } : null;
  const bar = f.scope.bars?.[0] ?? 1;
  if (f.metric === 'offset.mean') return { id: `felt:${bar}`, q: `Did bar ${bar} feel rushed?`, answers: ['Rushed', 'Steady', 'Dragging', 'Not sure'], findingId: f.id };
  if (f.metric === 'pitch.wrong') return { id: `finger:${bar}`, q: `Which finger took the note in bar ${bar}?`, answers: ['1', '2', '3', '4', '5', 'Not sure'], findingId: f.id };
  if (f.metric.startsWith('pedal') || f.metric.startsWith('vel.')) return { id: 'tension', q: 'Where did your shoulders go?', answers: ['Relaxed', 'Up a little', 'Tight'], findingId: f.id };
  return { id: `felt:${bar}`, q: `Did bar ${bar} feel steady?`, answers: ['Rushed', 'Steady', 'Dragging', 'Not sure'], findingId: f.id };
}

const fmtMs = (x: number | null) => (x === null ? 'not enough' : `${Math.round(x)} ms`);
const fmtPct = (x: number | null) => (x === null ? 'not enough' : `${Math.round(x * 100)}%`);

function compare(a: Analysis, history: Analysis[], now: number): CompareRow[] {
  const last = history[history.length - 1];
  const monthAgo = [...history].reverse().find((h) => now - h.startedAt >= 28 * 86400000);
  const rows: CompareRow[] = [];
  const add = (label: string, get: (m: Analysis['metrics']) => number | null, fmt: (x: number | null) => string) => {
    const now_ = get(a.metrics);
    if (now_ === null && !last && !monthAgo) return;
    rows.push({ label, now: fmt(now_), last: last ? fmt(get(last.metrics)) : '–', month: monthAgo ? fmt(get(monthAgo.metrics)) : '–' });
  };
  add('Off the beat', (m) => m.offAbs, fmtMs);
  add('Guide tones on beat 1', (m) => m.guideShare, fmtPct);
  add('Chord tones on strong beats', (m) => m.chordToneShare, fmtPct);
  return rows;
}

export function buildDebrief(a: Analysis, o: DebriefOpts = {}): Debrief {
  const byId = (id: string | null) => a.findings.find((f) => f.id === id) ?? null;
  const fix = byId(a.fixId), win = byId(a.winId), aim = byId(a.aimId), base = byId(a.baseId)!;
  const total = a.bars.length || 8;
  const S = (text: string, f: Finding): Sentence => ({ text, findingId: f.id });
  const history = o.history ?? [];

  // Headline: one sentence carrying one number.
  let headline: Sentence;
  if (fix) {
    const sc = barsText(fix, total);
    if (fix.when && fix.id.startsWith('offset.mean@when:')) headline = S(`${num(fix.value)} ms ${fix.direction === 'late' ? 'late' : 'early'} on ${fix.when.text}`, fix);
    else if (fix.metric === 'guide.land') headline = S(`Guide tones landed in ${fix.value} of ${fix.n} bars`, fix);
    else if (fix.metric === 'offset.mean') headline = S(`${sc.text} ${sc.plural ? 'land' : 'lands'} ${num(fix.value)} ms ${fix.direction === 'late' ? 'late' : 'early'}`, fix);
    else headline = S(`${sc.text}: ${fix.value} ${fix.unit}`.replace(/^The loop: /, ''), fix);
  } else if (win) headline = S(`A clean take. ${describe(win, a, total)}`, win);
  else headline = S(`Too early to say much: ${base.value} ${plural(base.value, 'note', 'notes')} on the grid`, base);

  const aimLine: Sentence | null = a.aim && AIM_LABEL[a.aim]
    ? (aim ? S(`Your aim was ${AIM_LABEL[a.aim]}. ${describe(aim, a, total)}`, aim) : S(`Your aim was ${AIM_LABEL[a.aim]}. Not enough yet to measure it.`, base))
    : null;

  const winLines: Sentence[] = win ? [S(describe(win, a, total), win)]
    : a.metrics.chordToneShare !== null ? [S('Nothing measurable to praise yet.', base), S(`Your baseline here is ${Math.round(a.metrics.chordToneShare * 100)}% chord tones on strong beats.`, base)]
    : [S('Nothing measurable to praise yet.', base)];

  const fixLines: Sentence[] = [];
  if (fix) {
    fixLines.push(S(describe(fix, a, total), fix));
    if (fix.when && !fix.id.startsWith('offset.mean@when:')) {
      const w = fix.when;
      const lead = fix.confidence === 'low' ? 'It may be tied to' : 'It happens on';
      fixLines.push(S(`${lead} ${w.text}: ${w.hit.n} of ${w.hit.of}, and ${w.rest.n} of ${w.rest.of} other beats.`, fix));
    }
    if (fix.plateau) fixLines.push(S('You have played this several times with no change. Stop repeating it; change how you practise it.', fix));
    else if (fix.type) fixLines.push(S(whyText(fix.type, fix.confidence, a), fix));
  }
  const ex = exercise(fix, win, a, o, total);
  const tryLine = S(ex.text, byId(ex.findingId) ?? base);
  const more = a.moreIds.map((id) => byId(id)).filter((f): f is Finding => !!f).map((f) => S(describe(f, a, total), f));

  const shown = [headline, ...(aimLine ? [aimLine] : []), ...winLines, ...fixLines, tryLine];
  return {
    headline, aim: aimLine, win: winLines, fix: fixLines, try: tryLine, exercise: ex, bars: a.bars,
    compare: compare(a, history, o.now ?? Date.now()), ask: askFor(fix, a, o), more, hasFix: !!fix,
    words: shown.reduce((s, x) => s + words(x.text), 0), flags: a.flags,
  };
}

export const symbolFor = (type: ProblemType | null) => (type ? PROBLEM_SYMBOL[type] : '');

/** A6.4 Perception check: how often "felt rushed or dragging" matched the measured bar offset. */
export function perceptionCheck(pairs: { felt: string; offMs: number | null }[], floorMs: number): { pairs: number; matched: number } {
  const thr = Math.max(T.TIMING_FLOORS * floorMs, T.TIMING_MIN_MS);
  let n = 0, m = 0;
  for (const p of pairs) {
    if (p.offMs === null || p.felt === 'Not sure') continue;
    n++;
    const measured = Math.abs(p.offMs) < thr ? 'Steady' : p.offMs > 0 ? 'Dragging' : 'Rushed';
    if (measured === p.felt) m++;
  }
  return { pairs: n, matched: m };
}
