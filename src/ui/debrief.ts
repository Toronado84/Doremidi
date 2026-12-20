// The debrief card (spec A6.1): Headline, Win, Fix, Try, bars strip, Compare, one question, actions.
// All text comes from core/teacher/debrief.ts; this file only lays it out.
import { app } from '../app.ts';
import type { Take } from '../core/capture/recorder.ts';
import { buildDebrief, perceptionCheck, type Debrief } from '../core/teacher/debrief.ts';
import { takePacket } from '../core/teacher/takeblock.ts';
import { PROBLEM_SYMBOL, PROBLEM_WORD, type Analysis } from '../core/teacher/types.ts';
import { gridRefFor, chordAt } from '../core/teacher/reference.ts';
import { symbolOf, keyAcc } from '../core/theory.ts';
import { allSelfReportPairs, saveSelfReport } from '../store/analysis.ts';
import { h, toast } from './dom.ts';
import { button, chip } from './kit/controls.ts';
import { EXERCISE_TO_TYPE } from '../core/teacher/ledger.ts';
import { baseMetric, tendencyId } from '../core/teacher/tendencies.ts';
import { logIntervention } from '../store/student.ts';
import { sendToClaude } from './sendclaude.ts';

export interface DebriefView {
  el: HTMLElement;
  debrief: Debrief;
  redraw: () => void;
}

export function debriefCard(take: Take, a: Analysis, history: Analysis[], io: { hearFrom: (ms: number) => void; hear: (rate: number) => void; hearing: () => boolean }): DebriefView {
  const ref = gridRefFor(take);
  const symbolAt = (bar: number) => {
    const c = ref ? chordAt(ref, bar, 0) : null;
    return c && take.key ? symbolOf(c, keyAcc(take.key as never)) : null;
  };
  let answered = take.selfReport ?? [];
  const build = () => buildDebrief(a, { symbolAt, history, answered });
  let d = build();
  const el = h('div', { class: 'debrief' });
  const detail = h('p', { class: 'hint', 'aria-live': 'polite' });

  const sentence = (cls: string, s: { text: string; findingId: string }) => h('p', { class: cls, 'data-finding': s.findingId }, s.text);

  const draw = () => {
    d = build();
    const short = app.settings.feedback === 'short';
    const strip = a.bars.length ? h('ol', { class: 'barstrip', 'aria-label': 'Bars' }, a.bars.map((b, i) => {
      const sym = b.level > 0 && b.type ? PROBLEM_SYMBOL[b.type] : b.level > 0 ? '•' : '·';
      const word = b.type ? PROBLEM_WORD[b.type] : 'some trouble';
      const say = b.level === 0 ? 'clean' : [b.offMs !== null && Math.abs(b.offMs) >= 1 ? `${Math.round(Math.abs(b.offMs))} ms ${b.offMs > 0 ? 'late' : 'early'}` : '', b.wrong ? `${b.wrong} off the chord` : '', word].filter(Boolean).join(', ');
      const cell = h('button', { type: 'button', class: `bar-cell l${b.level}`, 'aria-label': `Bar ${b.bar}, ${say}`, onclick: () => {
        detail.textContent = `Bar ${b.bar}${symbolAt(b.bar) ? ` · ${symbolAt(b.bar)}` : ''}: ${say}${b.vel !== null ? `, velocity about ${b.vel}` : ''}. Playing from here.`;
        if (ref) io.hearFrom(Math.max(0, ref.startMs + (ref.countInBars + b.bar - 1) * 4 * ref.beatMs - 150));
      } }, h('i', {}, String(b.bar)), h('b', { 'aria-hidden': 'true' }, sym));
      return h('li', { class: i > 0 && i % 4 === 0 ? 'gap' : '' }, cell);
    })) : null;

    const ex = d.exercise;
    const startBtn = ex.launch
      ? button('Start', { kind: 'primary', onclick: () => {
        const type = EXERCISE_TO_TYPE[ex.type];
        if (type && take.refId) void logIntervention(tendencyId(take.refId, ex.findingId), type, take.refId, baseMetric(ex.findingId));
        location.hash = `#/play/loop/${ex.launch!.chunkId}/${ex.launch!.key}/${ex.launch!.tempo}/${Math.round(ex.speedPct)}`;
      } })
      : null;

    const cmp = d.compare.length && !short ? h('table', { class: 'compare' },
      h('thead', {}, h('tr', {}, ['', 'This take', 'Last', '4 weeks ago'].map((x) => h('th', {}, x)))),
      h('tbody', {}, d.compare.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.label), h('td', {}, r.now), h('td', {}, r.last), h('td', {}, r.month))))) : null;

    const askBlock = d.ask && app.settings.askAfterTake ? h('section', { class: 'card ask-card' },
      h('span', { class: 'lbl' }, 'The teacher asks'), h('p', {}, d.ask.q),
      h('div', { class: 'chips' }, d.ask.answers.map((ans) => chip(ans, { onclick: async () => {
        const entry = { q: d.ask!.id, a: ans };
        await saveSelfReport(take.id, entry);
        answered = [...answered.filter((x) => x.q !== entry.q), entry];
        take.selfReport = answered;
        toast('Noted, in your words');
        draw();
      } }))),
      h('p', { class: 'hint' }, 'Saved as what you felt. It is never treated as a measurement.')) : null;

    const answeredLine = answered.length ? h('p', { class: 'hint' }, `You said: ${answered.map((x) => `${x.q.startsWith('felt') ? 'felt ' : ''}${x.a.toLowerCase()}`).join(', ')}.`) : null;

    const perc = h('p', { class: 'hint perception' });
    void allSelfReportPairs().then((pairs) => {
      const r = perceptionCheck(pairs, a.floorMs);
      if (r.pairs >= 5) perc.textContent = `Your sense of time matched the numbers in ${r.matched} of ${r.pairs} takes where you were asked.`;
    });

    const more = d.more.length && !short ? h('details', { class: 'card more', open: app.settings.feedback === 'full' }, h('summary', {}, h('span', { class: 'lbl' }, `More · ${d.more.length}`)), ...d.more.map((s) => sentence('', s))) : null;

    el.replaceChildren(...[
      h('header', { class: 'debrief-head' }, h('div', { class: 'eyebrow' }, 'Debrief'), h('h2', { 'data-finding': d.headline.findingId }, d.headline.text)),
      d.aim ? sentence('aim', d.aim) : null,
      h('section', { class: 'card win' }, h('span', { class: 'lbl' }, 'Win'), ...d.win.map((s) => sentence('', s))),
      d.hasFix ? h('section', { class: 'card fixcard' }, h('span', { class: 'lbl' }, 'Fix'), ...d.fix.map((s) => sentence('', s))) : null,
      h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Try'), sentence('', d.try), startBtn ? h('div', { class: 'row' }, startBtn) : null),
      strip ? h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Bars'), strip, detail, h('p', { class: 'hint' }, 'Amber is trouble. The symbol says what kind: ♪ knowledge, ⇄ coordination, ◔ reading, ≈ attention, ∿ feel.')) : null,
      cmp ? h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Compare'), cmp) : null,
      askBlock, answeredLine, perc,
      more,
      d.flags.length ? h('p', { class: 'hint' }, d.flags.join(' ')) : null,
      h('div', { class: 'row actions' },
        button(io.hearing() ? 'Stop' : 'Hear it back', { kind: 'secondary', icon: 'hear', onclick: () => { io.hear(1); draw(); } }),
        io.hearing() ? null : button('Half speed', { kind: 'secondary', onclick: () => { io.hear(0.5); draw(); } }),
        take.refId && take.key && take.tempo ? button('Try again', { kind: 'secondary', onclick: () => { location.hash = `#/play/loop/${take.refId!.replace('chunk:', '')}/${take.key}/${take.tempo}/${take.speedPct ? Math.round(take.speedPct) : 100}`; } }) : null,
        button('Send to Second Ears', { kind: 'secondary', onclick: () => void sendToClaude(takePacket(take, a, d, { history })) }),
        button('Done', { kind: 'quiet', onclick: () => { location.hash = '#/you/takes'; } })),
    ].filter((x): x is HTMLElement => !!x));
  };
  draw();
  return { el, debrief: d, redraw: draw };
}
