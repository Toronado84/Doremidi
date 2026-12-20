// The Teacher Engine's one entry point: a take in, an Analysis out. Deterministic, offline, pure.
import { deriveNotes } from './notes.ts';
import { assignHands } from './hands.ts';
import { placeOnsets, type Onset } from './align.ts';
import { gridRefFor, type GridRef } from './reference.ts';
import { timingMetrics } from './metrics/timing.ts';
import { pitchMetrics } from './metrics/pitch.ts';
import { dynamicsMetrics } from './metrics/dynamics.ts';
import { chordsMetrics } from './metrics/chords.ts';
import { pedalMetrics } from './metrics/pedal.ts';
import { improvMetrics, rutOf, gramText } from './metrics/improv.ts';
import { conditional, contrast } from './contrast.ts';
import { classify, isPlateau, persistence, priorityOf } from './diagnose.ts';
import { T, timingThreshold, type Confidence } from './thresholds.ts';
import { clip, stat } from './stats.ts';
import type { Take } from '../capture/recorder.ts';
import { pcName } from '../notes.ts';
import { keyAcc, isKey } from '../theory.ts';
import type { Analysis, BarCell, CompactMetrics, Finding } from './types.ts';

export interface AnalyseOpts {
  /** Jitter floor from the Timing test, ms. */
  floorMs?: number;
  handSplit?: number;
  /** Earlier analyses of takes on the same reference, oldest first. */
  history?: Analysis[];
  /** 0 to 1: how many later skills and tunes lean on this one (core/graph.ts). */
  leverage?: number;
  /** 0 to 1: how often fixes of this kind have worked for Alex (Stage 6 ledger); 0.5 when unknown. */
  /** A5.6: how well earlier tries on this metric worked; a number, or a lookup by metric. 0.5 when unknown. */
  fixability?: number | ((metric: string) => number);
}

const fix1 = (x: number) => Math.round(x * 10) / 10;

function timingConfidence(n: number, mean: number, sd: number): { c: Confidence; pm: number } {
  const se = n > 1 ? sd / Math.sqrt(n) : sd;
  const z = se > 0 ? Math.abs(mean) / se : Infinity;
  const c: Confidence = n >= 24 && z >= 4 ? 'high' : n >= T.MIN_ONSETS && z >= 2.5 ? 'medium' : 'low';
  return { c, pm: se };
}

export function analyseTake(take: Take, opts: AnalyseOpts = {}): Analysis {
  const floor = opts.floorMs && opts.floorMs > 0 ? opts.floorMs : T.DEFAULT_FLOOR_MS;
  const thr = timingThreshold(floor);
  const history = (opts.history ?? []).filter((h) => h.takeId !== take.id && h.startedAt < take.startedAt && h.refId === take.refId && !!take.refId);
  const model = deriveNotes(take.events, take.durationMs);
  const notes = assignHands(model.notes, take.handSplit ?? opts.handSplit ?? 60);
  const ref: GridRef | null = gridRefFor(take);
  const onsets: Onset[] | null = ref ? placeOnsets(notes, ref).onsets : null;
  const findings: Finding[] = [];
  const ev = (bar: number) => ({ takeId: take.id, bar });
  const prev = history[history.length - 1];

  const base: Finding = {
    id: 'base', metric: 'take.size', scope: {}, value: onsets ? onsets.length : notes.length, unit: 'onsets', effect: 0, n: onsets ? onsets.length : notes.length,
    confidence: 'high', evidence: [], kind: 'info',
  };
  findings.push(base);

  const dyn = dynamicsMetrics(notes, onsets);
  const chords = chordsMetrics(notes, onsets, ref);
  const pedal = pedalMetrics(take.events, take.durationMs, notes, ref);
  const timing = ref && onsets ? timingMetrics(onsets, ref) : null;
  const pitch = ref && onsets ? pitchMetrics(onsets, ref) : null;

  // ---------- timing ----------
  let hesitationBars: number[] = [];
  if (timing && ref && onsets) {
    const on = onsets.filter((o) => o.onBeat);
    const mkOffset = (bars: [number, number], sel: Onset[]): Finding | null => {
      const xs = sel.map((o) => o.offsetMs);
      if (xs.length < T.MIN_ONSETS) return null;
      const s = stat(xs);
      if (Math.abs(s.mean) < thr) return null;
      const { c, pm } = timingConfidence(s.n, s.mean, s.sd);
      const dir = s.mean > 0 ? 1 : -1;
      const f: Finding = {
        id: bars[0] === 1 && bars[1] === ref.loopBars ? 'offset.mean' : `offset.mean@bars${bars[0]}-${bars[1]}`,
        metric: 'offset.mean', scope: { bars }, value: fix1(s.mean), unit: dir > 0 ? 'ms late' : 'ms early',
        effect: Math.abs(s.mean) / Math.max(s.sd, floor, 8), n: s.n, confidence: c, pm: fix1(pm), kind: 'issue', direction: dir > 0 ? 'late' : 'early',
        evidence: [...new Set(sel.map((o) => o.bar))].map(ev),
      };
      const w = contrast(sel, dir as 1 | -1, Math.max(thr, Math.abs(s.mean) * 0.5));
      if (w) { f.when = w; if (w.hand) f.scope.hand = w.hand; }
      return f;
    };
    // Late only under one condition ("after a left-hand leap"): it hides inside the mean, so look for it first.
    const cond = on.length >= T.MIN_ONSETS ? conditional(on, thr) : null;
    if (cond) {
      const pmv = cond.n > 1 ? cond.sd / Math.sqrt(cond.n) : cond.sd;
      findings.push({
        id: `offset.mean@when:${cond.feature}`, metric: 'offset.mean', scope: { bars: cond.bars, hand: cond.hand }, value: fix1(cond.mean), unit: cond.dir > 0 ? 'ms late' : 'ms early',
        effect: Math.abs(cond.mean) / Math.max(cond.sd, floor, 8), n: cond.n, confidence: cond.n >= 8 ? 'medium' : 'low', pm: fix1(pmv), kind: 'issue',
        direction: cond.dir > 0 ? 'late' : 'early', when: cond, evidence: [...new Set(on.filter((o) => o.bar >= cond.bars[0] && o.bar <= cond.bars[1]).map((o) => o.bar))].map(ev),
      });
    }
    const whole = cond ? null : mkOffset([1, ref.loopBars], on);
    if (whole) findings.push(whole);
    // The tightest run of bars that is worse than the whole take.
    let best: { f: Finding; score: number } | null = null;
    for (let len = 1; len <= 4; len++) for (let a = 1; a + len - 1 <= ref.loopBars; a++) {
      if (len === ref.loopBars) continue;
      if (cond) break;
      const f = mkOffset([a, a + len - 1], on.filter((o) => o.bar >= a && o.bar <= a + len - 1));
      if (!f) continue;
      const score = Math.abs(f.value) * Math.sqrt(f.n);
      if (whole && Math.abs(f.value) < Math.abs(whole.value) + thr / 2) continue;
      if (!best || score > best.score) best = { f, score };
    }
    if (best) findings.push(best.f);
    // Steady: a strength worth saying.
    if (!whole && !cond && on.length >= T.MIN_ONSETS) {
      const s = stat(on.map((o) => o.offsetMs));
      findings.push({
        id: 'offset.steady', metric: 'offset.steady', scope: { bars: [1, ref.loopBars] }, value: fix1(s.mean), unit: s.mean >= 0 ? 'ms late' : 'ms early', effect: 0,
        n: s.n, confidence: timingConfidence(s.n, s.mean, s.sd).c === 'low' ? 'medium' : 'high', pm: fix1(s.sd / Math.sqrt(s.n)), kind: 'strength', evidence: [],
      });
    }
    if (timing.drift && on.length >= T.MIN_ONSETS && Math.abs(timing.drift.bpm) >= T.DRIFT_BPM) {
      findings.push({
        id: 'drift', metric: 'drift', scope: {}, value: fix1(timing.drift.bpm), unit: 'BPM against the band', effect: Math.abs(timing.drift.bpm) / 6, n: on.length,
        confidence: on.length >= 24 ? 'medium' : 'low', kind: 'issue', direction: timing.drift.bpm < 0 ? 'late' : 'early', evidence: [],
      });
    }
    hesitationBars = timing.hesitations.map((h) => h.afterBar);
    if (timing.hesitations.length >= 2) {
      const bs = timing.hesitations.map((h) => h.afterBar);
      findings.push({
        id: 'hesitation', metric: 'hesitation', scope: { bars: [Math.min(...bs), Math.max(...bs) + 1] }, value: timing.hesitations.length, unit: 'stalls',
        effect: timing.hesitations.length / 3, n: timing.hesitations.length, confidence: timing.hesitations.length >= 3 ? 'medium' : 'low', kind: 'issue', evidence: bs.map(ev),
      });
    }
  }

  // ---------- pitch ----------
  let wrongShare: number | null = null;
  if (pitch && ref) {
    wrongShare = pitch.judged.length ? pitch.wrong.length / pitch.judged.length : null;
    const byBar = new Map<number, typeof pitch.wrong>();
    for (const w of pitch.wrong) byBar.set(w.bar, [...(byBar.get(w.bar) ?? []), w]);
    const ranked = [...byBar.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 2);
    for (const [bar, ws] of ranked) {
      const judgedHere = pitch.judged.filter((j) => j.bar === bar).length;
      const repeats = ws.map((w) => history.filter((h) => h.metrics.wrongKeys.includes(`${bar}:${w.pc}`)).length);
      const repeat = 1 + Math.max(0, ...repeats);
      const acc = take.key && isKey(take.key) ? keyAcc(take.key) : 'flat';
      const detail = [...new Set(ws.map((w) => `${pcName(w.pc, acc)} on beat ${w.beat + 1}`))].join(', ');
      findings.push({
        id: `pitch.wrong@bar${bar}`, metric: 'pitch.wrong', scope: { bars: [bar, bar] }, value: ws.length, unit: ws.length === 1 ? 'note off the chord' : 'notes off the chord',
        effect: clip(ws.length / Math.max(judgedHere, 1)) / 0.25, n: judgedHere,
        confidence: repeat >= 2 ? 'high' : judgedHere >= 4 ? 'medium' : 'low', repeat, detail, kind: 'issue',
        evidence: [ev(bar), ...history.filter((h) => ws.some((w) => h.metrics.wrongKeys.includes(`${bar}:${w.pc}`))).map((h) => ({ takeId: h.takeId, bar }))],
      });
    }
    if (pitch.missedBars.length >= 2) {
      findings.push({
        id: 'pitch.missed', metric: 'pitch.missed', scope: { bars: [Math.min(...pitch.missedBars), Math.max(...pitch.missedBars)] }, value: pitch.missedBars.length, unit: 'bars with nothing on beat 1',
        effect: pitch.missedBars.length / ref.loopBars / 0.25, n: ref.loopBars, confidence: 'medium', kind: 'issue', evidence: pitch.missedBars.map(ev),
      });
    }
    const played = Object.values(pitch.guide.perBar).filter((v) => v !== null).length;
    if (played >= 4) {
      const share = pitch.guide.landed / pitch.guide.bars;
      if (share >= T.GUIDE_STRENGTH) findings.push({ id: 'guide.land', metric: 'guide.land', scope: { bars: [1, ref.loopBars] }, value: pitch.guide.landed, unit: `of ${pitch.guide.bars} bars`, effect: share, n: pitch.guide.bars, confidence: 'high', kind: 'strength', evidence: [] });
      else if (share < 0.5) findings.push({ id: 'guide.land', metric: 'guide.land', scope: { bars: [1, ref.loopBars] }, value: pitch.guide.landed, unit: `of ${pitch.guide.bars} bars`, effect: (1 - share) / 0.4, n: pitch.guide.bars, confidence: 'medium', kind: 'issue', evidence: [] });
    }
  }

  // ---------- dynamics, chords, pedal (with or without a reference) ----------
  if (dyn.range.n >= T.MIN_ONSETS && dyn.range.p90 - dyn.range.p10 < T.FLAT_RANGE) {
    findings.push({ id: 'vel.range', metric: 'vel.range', scope: {}, value: Math.round(dyn.range.p90 - dyn.range.p10), unit: 'velocity steps between soft and loud', effect: (T.FLAT_RANGE - (dyn.range.p90 - dyn.range.p10)) / 6, n: dyn.range.n, confidence: dyn.range.n >= 24 ? 'high' : 'medium', kind: 'issue', evidence: [] });
  }
  if (dyn.evenness && Math.abs(dyn.evenness.diff) >= T.EVENNESS_DIFF) {
    findings.push({ id: 'vel.evenness', metric: 'vel.evenness', scope: {}, value: Math.round(dyn.evenness.diff), unit: dyn.evenness.diff > 0 ? 'upbeats louder' : 'upbeats softer', effect: 0, n: Math.min(dyn.evenness.nOn, dyn.evenness.nOff), confidence: 'medium', kind: 'info', direction: dyn.evenness.diff > 0 ? 'high' : 'low', evidence: [] });
  }
  if (chords.spread && chords.spread.n >= T.MIN_GROUP && chords.spread.together < 0.5) {
    findings.push({ id: 'chord.spread', metric: 'chord.spread', scope: {}, value: Math.round(chords.spread.medianMs), unit: 'ms between the first and last note of a chord', effect: chords.spread.medianMs / (T.TOGETHER_MS * 2), n: chords.spread.n, confidence: chords.spread.n >= 12 ? 'high' : 'medium', kind: 'issue', evidence: [] });
  }
  if (chords.handSync && Math.abs(chords.handSync.mean) >= T.HAND_SYNC_MS) {
    findings.push({ id: 'chord.handSync', metric: 'chord.handSync', scope: {}, value: Math.round(chords.handSync.mean), unit: chords.handSync.mean > 0 ? 'ms right hand after left' : 'ms right hand before left', effect: Math.abs(chords.handSync.mean) / (T.HAND_SYNC_MS * 2), n: chords.handSync.n, confidence: chords.handSync.n >= 12 ? 'high' : 'medium', pm: fix1(chords.handSync.sd / Math.sqrt(chords.handSync.n)), kind: 'issue', evidence: [] });
  }
  if (chords.lowMud.of >= T.MIN_GROUP && chords.lowMud.count >= 3) {
    findings.push({ id: 'lowMud', metric: 'lowMud', scope: {}, value: chords.lowMud.count, unit: 'chords with a crowded low interval', effect: chords.lowMud.count / chords.lowMud.of / 0.3, n: chords.lowMud.of, confidence: chords.lowMud.of >= 12 ? 'high' : 'medium', kind: 'issue', evidence: [] });
  }
  const vl = chords.voiceLeading;
  if (vl && vl.seventhToThird.of >= 3) {
    const r = vl.seventhToThird.yes / vl.seventhToThird.of;
    if (r >= 0.75) findings.push({ id: 'voiceLeading', metric: 'voiceLeading', scope: {}, value: vl.seventhToThird.yes, unit: `of ${vl.seventhToThird.of} changes, the 7th fell to the next 3rd`, effect: r, n: vl.seventhToThird.of, confidence: vl.seventhToThird.of >= 6 ? 'high' : 'medium', kind: 'strength', evidence: [] });
    else if (r <= 0.34) findings.push({ id: 'voiceLeading', metric: 'voiceLeading', scope: {}, value: vl.seventhToThird.yes, unit: `of ${vl.seventhToThird.of} changes, the 7th fell to the next 3rd`, effect: (1 - r) / 0.5, n: vl.seventhToThird.of, confidence: vl.seventhToThird.of >= 6 ? 'high' : 'medium', kind: 'issue', evidence: [] });
  }
  if (pedal.blur && pedal.blur.of >= 3 && pedal.blur.count / pedal.blur.of >= 0.5) {
    findings.push({ id: 'pedal.blur', metric: 'pedal.blur', scope: {}, value: pedal.blur.count, unit: `of ${pedal.blur.of} chord changes with the pedal held through`, effect: pedal.blur.count / pedal.blur.of / 0.4, n: pedal.blur.of, confidence: pedal.blur.of >= 6 ? 'high' : 'medium', kind: 'issue', evidence: [] });
  }
  if (pedal.cleanChanges && pedal.cleanChanges.of >= 4 && pedal.cleanChanges.clean / pedal.cleanChanges.of >= 0.8) {
    findings.push({ id: 'pedal.clean', metric: 'pedal.clean', scope: {}, value: pedal.cleanChanges.clean, unit: `of ${pedal.cleanChanges.of} chord changes with a clean pedal`, effect: 1, n: pedal.cleanChanges.of, confidence: 'high', kind: 'strength', evidence: [] });
  }

  // ---------- improvisation over the grid (A4.7): only when the take's aim is to improvise ----------
  const improv = ref && take.aim === 'improv' ? improvMetrics(notes, ref) : null;
  if (improv && improv.n >= 8) {
    const mk = (id: string, value: number, unit: string, n: number, kind: Finding['kind'], effect: number, conf: Finding['confidence'] = 'medium'): void => {
      findings.push({ id, metric: id, scope: {}, value, unit, effect, n, confidence: conf, kind, evidence: [] });
    };
    const c = improv.ctStrong;
    if (c.of >= 6) {
      const r = c.yes / c.of;
      if (r < 0.5) mk('improv.ct', c.yes, `of ${c.of} notes on beats 1 and 3 were chord tones`, c.of, 'issue', (0.6 - r) / 0.3, c.of >= 12 ? 'high' : 'medium');
      else if (r >= 0.8) mk('improv.ct', c.yes, `of ${c.of} notes on beats 1 and 3 were chord tones`, c.of, 'strength', r, 'high');
    }
    const g = improv.guide;
    if (g.of >= 3) {
      const r = g.yes / g.of;
      if (r < 0.4) mk('improv.guide', g.yes, `of ${g.of} chord changes started on a 3rd or 7th`, g.of, 'issue', (0.6 - r) / 0.3);
      else if (r >= 0.7) mk('improv.guide', g.yes, `of ${g.of} chord changes started on a 3rd or 7th`, g.of, 'strength', r);
    }
    if (improv.startBeat.allOnOne) mk('improv.start', improv.startBeat.phrases, 'phrases, every one starting on beat 1', improv.startBeat.phrases, 'issue', 1);
    if (improv.space.restShare < 0.12 && improv.n >= 20) mk('improv.space', Math.round(improv.space.restShare * 100), 'per cent of the take was silent', improv.n, 'issue', 0.9);
    if (improv.outside.count >= 4 && improv.outside.count / improv.n > 0.25 && improv.outside.resolved / improv.outside.count < 0.5) mk('improv.outside', improv.outside.count, `notes outside the chord scale, ${improv.outside.resolved} resolved by step`, improv.n, 'issue', 0.8);
    if (improv.n >= 20 && improv.rhythm.entropy < 0.9) mk('improv.vocab', improv.rhythm.entropy, 'bits of rhythm variety (low means the same rhythm over and over)', improv.n, 'issue', 0.7);
    if (ref!.chunkId === 'piece' && improv.form.choruses >= 2) {
      const fm = improv.form;
      if (fm.landed / fm.choruses < 0.5) mk('improv.form', fm.landed, `of ${fm.choruses} choruses came back in on a chord tone at the top`, fm.choruses, 'issue', 0.9);
      else if (fm.landed === fm.choruses) mk('improv.form', fm.landed, `of ${fm.choruses} choruses came back in on a chord tone at the top`, fm.choruses, 'strength', 1);
    }
    const rut = rutOf(improv.grams, history.map((h) => h.metrics.improv?.grams ?? []));
    if (rut) { const f: Finding = { id: 'improv.rut', metric: 'improv.rut', scope: {}, value: rut.takes, unit: `takes with the same shape ${gramText(rut.seq)}`, effect: 1, n: rut.takes, confidence: 'medium', kind: 'issue', evidence: [] }; findings.push(f); }
  }

  // ---------- against the last take (A6.1 Compare): an improvement is a strength ----------
  const offAbs = timing && timing.offset.n >= T.MIN_ONSETS ? Math.abs(timing.offset.mean) : null;
  if (prev && offAbs !== null && prev.metrics.offAbs !== null && prev.metrics.onsets >= T.MIN_ONSETS && prev.metrics.offAbs - offAbs >= Math.max(10, thr / 2)) {
    findings.push({ id: 'offset.improved', metric: 'offset.improved', scope: { bars: ref ? [1, ref.loopBars] : undefined }, value: fix1(prev.metrics.offAbs - offAbs), unit: 'ms closer to the beat than last take', effect: (prev.metrics.offAbs - offAbs) / 20, n: timing!.offset.n, confidence: 'medium', kind: 'strength', evidence: [] });
  }

  // ---------- classify, plateau, priority ----------
  const dctx = { onsets, hesitationBars, speedPct: take.speedPct, history, wrongShare };
  for (const f of findings) {
    if (f.kind !== 'issue') continue;
    f.type = classify(f, dctx);
    f.plateau = isPlateau(f, history);
    f.priority = priorityOf(f, { leverage: opts.leverage ?? 0.5, fixability: typeof opts.fixability === 'function' ? opts.fixability(f.id.split('@')[0]) : opts.fixability ?? 0.5, persistence: persistence(f, history) });
  }
  const issues = findings.filter((f) => f.kind === 'issue').sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const strengths = findings.filter((f) => f.kind === 'strength').sort((a, b) => b.effect - a.effect);

  // ---------- the aim's result (A6.5) ----------
  const AIM: Record<string, (f: Finding) => boolean> = {
    time: (f) => f.metric === 'offset.mean' || f.metric === 'offset.steady' || f.metric === 'drift' || f.metric === 'offset.improved',
    notes: (f) => f.metric === 'pitch.wrong' || f.metric === 'pitch.missed',
    dynamics: (f) => f.metric.startsWith('vel.'),
    'guide-tones': (f) => f.metric === 'guide.land' || f.metric === 'voiceLeading',
    improv: (f) => f.metric.startsWith('improv.'),
  };
  const aimPick = take.aim && AIM[take.aim] ? (issues.find(AIM[take.aim]) ?? strengths.find(AIM[take.aim])) : undefined;

  // ---------- bars ----------
  const bars: BarCell[] = [];
  if (ref && timing && pitch && onsets) {
    for (let bar = 1; bar <= ref.loopBars; bar++) {
      const st = timing.byBar[bar];
      const wrong = pitch.wrong.filter((w) => w.bar === bar).length;
      const vs = notes.filter((n) => { const b = Math.floor((n.tOn - ref.startMs) / ref.beatMs / 4) - ref.countInBars + 1; return b === bar; }).map((n) => n.onVel);
      const off = st && st.n >= 2 ? st.mean : null;
      const score = (off === null ? 0 : Math.abs(off) / thr) + wrong * 1.2;
      const level = (score < 0.6 ? 0 : score < 1.2 ? 1 : score < 2.4 ? 2 : 3) as 0 | 1 | 2 | 3;
      const owner = issues.find((f) => f.scope.bars && f.scope.bars[0] <= bar && bar <= f.scope.bars[1] && f.type);
      bars.push({ bar, offMs: off === null ? null : fix1(off), wrong, vel: vs.length ? Math.round(stat(vs).mean) : null, n: st?.n ?? 0, level, type: level > 0 ? owner?.type ?? null : null });
    }
  }

  const metrics: CompactMetrics = {
    offMean: timing && timing.offset.n ? fix1(timing.offset.mean) : null,
    offAbs: offAbs === null ? null : fix1(offAbs),
    offSd: timing && timing.offset.n > 1 ? fix1(timing.offset.sd) : null,
    onsets: timing ? timing.offset.n : 0,
    guideShare: pitch && Object.values(pitch.guide.perBar).some((v) => v !== null) ? pitch.guide.landed / pitch.guide.bars : null,
    chordToneShare: pitch?.chordToneShare ?? null,
    wrongKeys: pitch ? [...new Set(pitch.wrong.map((w) => `${w.bar}:${w.pc}`))] : [],
    velMean: dyn.vel.all.n ? Math.round(dyn.vel.all.mean) : null,
    velRange: dyn.range.n ? Math.round(dyn.range.p90 - dyn.range.p10) : null,
    spreadMedian: chords.spread ? Math.round(chords.spread.medianMs) : null,
    pedalClean: pedal.cleanChanges ? pedal.cleanChanges.clean / pedal.cleanChanges.of : null,
    pedalShare: pedal.share,
    ...(improv ? { improv } : {}),
    pedal: { mode: pedal.mode, presses: pedal.presses, share: Math.round(pedal.share * 100) / 100, clean: pedal.cleanChanges ? [pedal.cleanChanges.clean, pedal.cleanChanges.of] : null, blur: pedal.blur ? [pedal.blur.count, pedal.blur.of] : null, sostenuto: pedal.sostenuto, soft: pedal.una, range: pedal.sustainRange },
  };
  const flags: string[] = [];
  if (model.flagged) flags.push('A channel-mode message closed all notes during this take.');
  if (notes.some((n) => n.stuck)) flags.push('Some notes were never released.');
  if (model.orphanOffs) flags.push(`${model.orphanOffs} key release${model.orphanOffs === 1 ? '' : 's'} with no key press.`);

  return {
    v: 1, takeId: take.id, startedAt: take.startedAt, refId: take.refId, key: take.key, speedPct: take.speedPct, tempo: take.tempo, aim: take.aim,
    hasRef: !!ref, durationMs: take.durationMs, floorMs: floor, findings,
    fixId: issues[0]?.id ?? null, moreIds: issues.slice(1, 4).map((f) => f.id), winId: strengths[0]?.id ?? null,
    aimId: aimPick?.id ?? null, baseId: 'base', bars, metrics, flags,
  };
}
