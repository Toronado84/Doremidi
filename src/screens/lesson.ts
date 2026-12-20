// Lessons (Amendment 2): pushed in from the Coach Project as LESSON blocks and
// played here step by step. The block names chords and degrees only; the app
// works out every note itself. Feedback reports only what was measured.
import { app } from '../app.ts';
import type { Step } from '../core/blocks.ts';
import { ALL_SKILLS, drillById } from '../core/course.ts';
import { pcName, pitchClass } from '../core/notes.ts';
import { ladderTempo, type ItemResult, type PlanItem } from '../core/session.ts';
import { chordPcs, degreeOf, fitVoicing, parseSymbol, pcOfDegree, voiceDegrees, type ParsedChord } from '../core/symbols.ts';
import { keyAcc, type ChordSpec, type Key, type Quality } from '../core/theory.ts';
import { metronomeGrid, place } from '../core/timing.ts';
import { band } from '../io/band.ts';
import { getLesson, listLessons, setLessonStep, type LessonRecord } from '../store/library.ts';
import { openAsk } from '../ui/ask.ts';
import { Circle } from '../ui/circle.ts';
import { h } from '../ui/dom.ts';
import { Piano, type LitKey } from '../ui/piano.ts';
import { drillSet, keyLabel, type SetApi } from './woodshed.ts';

/** A ParsedChord set like a lead sheet: root, then the rest superscript. */
export function parsedSymbolEl(c: ParsedChord): HTMLElement {
  const slash = c.display.includes('/') ? c.display.slice(c.display.indexOf('/')) : '';
  const rootTxt = c.display.slice(0, c.display.length - c.body.length - slash.length) || c.display;
  let body = c.body;
  let mid = '';
  if (body.startsWith('m')) { mid = 'm'; body = body.slice(1); }
  return h('span', { class: 'sym' },
    h('span', { class: 'sym-root' }, rootTxt),
    mid ? h('span', { class: 'sym-mid' }, mid) : '',
    body ? h('sup', { class: 'sym-ext' }, body) : '',
    slash ? h('span', { class: 'sym-slash' }, slash) : '');
}

/** The four band qualities nearest a parsed chord, for backing only. */
function bandSpec(c: ParsedChord): ChordSpec {
  const has = (d: string) => c.degrees.includes(d);
  const quality: Quality = has('7') ? 'maj7' : has('b3') && has('b5') ? 'm7b5' : has('b3') ? 'm7' : '7';
  return { root: c.root, quality };
}

/** What to aim for when the block gives no voicing: the 3rd and 7th (or 6th). */
function guideDegrees(c: ParsedChord): string[] {
  const third = c.degrees.find((d) => d === '3' || d === 'b3');
  const seventh = c.degrees.find((d) => d === '7' || d === 'b7' || d === '13');
  const out = [third, seventh].filter(Boolean) as string[];
  return out.length === 2 ? out : c.degrees.slice(0, 3);
}

const NOTE_LO = 48, NOTE_HI = 76;

/** The degrees as written, bottom to top, from the octave below middle C. */
export function stackUp(c: ParsedChord, degrees: string[]): number[] {
  const out: number[] = [];
  for (const d of degrees) {
    const pc = pcOfDegree(c, d);
    let n = out.length ? out[out.length - 1] + 1 : NOTE_LO;
    while (((n % 12) + 12) % 12 !== pc) n++;
    out.push(n);
  }
  return out;
}

export interface PlayerOptions {
  embedded?: boolean;
  onExit: () => void;
  /** In a session: where drill results go, so they count toward boxes. */
  track?: (item: PlanItem) => ItemResult;
}

export function lessonPlayer(rec: LessonRecord, opts: PlayerOptions): SetApi {
  const L = rec.lesson;
  const acc = keyAcc(L.key);
  // A finished lesson opens from the top; one in progress opens where it was left.
  let i = rec.finishedAt ? 0 : Math.min(rec.step, L.steps.length - 1);
  let stopStep: (() => void) | null = null;

  const counter = h('span', { class: 'chip clock' });
  // Each dot is a step: tap one to jump straight to it.
  const dots = h('div', { class: 'stepdots jump', role: 'group', 'aria-label': 'Steps' },
    L.steps.map((_, j) => h('button', { class: 'dotbtn', 'aria-label': `Go to step ${j + 1}`, onclick: () => go(j) }, h('i'))));
  const body = h('div', { class: 'lstep' });
  let atEnd = false;
  const back = h('button', { class: 'back-btn', onclick: () => go(atEnd ? L.steps.length - 1 : i - 1) }, '← Back');
  const nextBtn = h('button', { class: 'primary', onclick: () => go(i + 1) }, 'Next');
  const restart = h('button', { class: 'chip', onclick: () => go(0), 'aria-label': 'Restart the lesson from step 1' }, '↺ Restart');
  const el = h('div', { class: 'lesson-player' },
    h('header', { class: 'lp-head' },
      h('div', {}, h('div', { class: 'eyebrow' }, `Lesson · ${L.chapter}`), h('h1', {}, L.title)),
      h('span', { class: 'spacer' }), restart, counter),
    dots, body,
    h('footer', { class: 'row lp-nav' }, back, h('span', { class: 'spacer' }), nextBtn));

  const go = (n: number) => {
    stopStep?.();
    stopStep = null;
    band.stop();
    if (n >= L.steps.length) { void setLessonStep(L.id, L.steps.length); finished(); return; }
    i = Math.max(0, n);
    atEnd = false;
    void setLessonStep(L.id, i);
    counter.textContent = `${i + 1} / ${L.steps.length}`;
    [...dots.children].forEach((d, j) => { d.className = `dotbtn ${j < i ? 'done' : j === i ? 'now' : ''}`; d.setAttribute('aria-current', String(j === i)); });
    back.disabled = i === 0;
    back.hidden = false;
    nextBtn.hidden = false;
    restart.disabled = i === 0;
    nextBtn.textContent = i === L.steps.length - 1 ? 'Finish' : 'Next';
    const s = L.steps[i];
    const v = renderStep(s);
    body.replaceChildren(v.el);
    body.classList.remove('rise');
    void body.offsetWidth;
    body.classList.add('rise');
    stopStep = v.stop ?? null;
  };

  const finished = () => {
    atEnd = true;
    [...dots.children].forEach((d) => { d.className = 'dotbtn done'; d.setAttribute('aria-current', 'false'); });
    restart.disabled = false;
    counter.textContent = `${L.steps.length} / ${L.steps.length}`;
    body.replaceChildren(h('section', { class: 'card' },
      h('span', { class: 'lbl' }, 'Lesson done'),
      h('p', { class: 'paper' }, `${L.steps.length} steps of “${L.title}”. Play it again any time from Lessons.`),
      h('div', { class: 'row' },
        h('button', { onclick: () => go(0) }, '↺ Restart lesson'),
        h('button', { onclick: openAsk }, 'Ask Claude'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'primary', onclick: opts.onExit }, opts.embedded ? 'Next block' : 'Done'))));
    back.disabled = false;
    nextBtn.hidden = true;
  };

  // ---------- step views ----------
  const renderStep = (s: Step): { el: HTMLElement; stop?: () => void } => {
    switch (s.t) {
      case 'say': return { el: h('section', { class: 'card say' }, h('p', { class: 'say-text' }, s.text)) };
      case 'think': return { el: h('section', { class: 'card say' }, h('span', { class: 'lbl' }, 'Think'), h('p', { class: 'say-text' }, s.text)) };
      case 'listen': return {
        el: h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Listen'),
          h('ul', { class: 'listen' }, s.items.map((x) => h('li', {}, h('b', {}, x.title), h('span', { class: 'dim' }, ` · ${x.artist}`), h('p', {}, x.why))))),
      };
      case 'circle': {
        const c = new Circle('large');
        c.show(s.show, { arrows: s.arrows, now: s.show[0] });
        return { el: h('section', { class: 'card circle-step' }, c.svg, h('p', { class: 'say-text' }, s.say)) };
      }
      case 'chord': return chordView(s.symbol, s.build, s.say, null);
      case 'play':
        if (s.kind === 'chord') return chordView(s.chord, s.degrees, s.say, s.goal);
        if (s.kind === 'progression') return progressionView(s.chords, s.voicing, s.say, s.goal, s.warn, true);
        return improvView(s.chords, s.say, s.goal);
      case 'progression': return progressionView(s.chords, s.voicing, s.say, null, s.warn, false, s.bars);
      case 'drill': return drillView(s.id, s.keys, s.tempo);
    }
  };

  /** One chord: target keys dashed, Listen, then lights and Resolve when Alex plays it. */
  function chordView(symbol: string, degrees: string[], say: string, goal: string | null): { el: HTMLElement; stop: () => void } {
    const c = parseSymbol(symbol, acc)!;
    const voiced = stackUp(c, degrees);
    const want = new Set(degrees.map((d) => pcOfDegree(c, d)));
    const piano = new Piano(NOTE_LO, NOTE_HI + 8);
    piano.fit(voiced);
    const status = h('p', { class: 'hint lp-status' }, `Play ${degrees.join(' · ')} of ${c.display}.`);
    const t0 = performance.now();
    let got = false;
    const draw = () => {
      const held = app.sounding().map((x) => x.note);
      const lit: LitKey[] = voiced.filter((n) => !held.some((x) => pitchClass(x) === pitchClass(n))).map((n) => ({ note: n, state: 'target', degree: degreeOf(c, pitchClass(n)) }));
      for (const n of held) {
        const d = degreeOf(c, pitchClass(n));
        lit.push({ note: n, state: !d ? 'avoid' : want.has(pitchClass(n)) ? 'chord' : 'tension', degree: d ?? pcName(pitchClass(n), acc) });
      }
      piano.fit(held);
      piano.render(lit, null);
      const pcs = new Set(held.map(pitchClass));
      if (!got && [...want].every((p) => pcs.has(p))) {
        got = true;
        piano.resolve(held.filter((n) => want.has(pitchClass(n))));
        const extra = [...pcs].filter((p) => !want.has(p));
        const secs = ((performance.now() - t0) / 1000).toFixed(1);
        status.textContent = extra.length
          ? `All of ${degrees.join(' ')} sounded, after ${secs} s. Also held: ${extra.map((p) => degreeOf(c, p) ?? pcName(p, acc)).join(', ')}.`
          : `${degrees.join(' ')} of ${c.display}, in ${secs} s.`;
        status.classList.add('teal');
      }
    };
    const off = app.onNote(draw);
    draw();
    const el = h('section', { class: 'lp-chord' },
      h('div', { class: 'symbol' }, parsedSymbolEl(c)),
      h('div', { class: 'voicing degline' }, degrees.map((d) => `${d} ${pcName(pcOfDegree(c, d), acc)}`).join(' · ')),
      h('p', { class: 'say-text' }, say),
      goal ? h('p', { class: 'goal' }, goal) : '',
      h('div', { class: 'row' }, h('button', { onclick: () => band.chord(voiced) }, 'Listen'), status),
      piano.svg);
    return { el, stop: off };
  }

  /** A progression: chords in a strip; Listen plays them voiced smoothly; play mode steps through them. */
  function progressionView(chords: string[], voicing: string[] | null, say: string, goal: string | null, warn: string | null, play: boolean, bars?: number[]): { el: HTMLElement; stop: () => void } {
    const parsed = chords.map((s) => parseSymbol(s, acc)!);
    let prev: number[] | null = null;
    const voiced = parsed.map((c) => {
      const deg = (voicing && fitVoicing(c, voicing)) ?? guideDegrees(c);
      const v = voiceDegrees(c, deg, prev, [NOTE_LO, NOTE_HI]);
      prev = v.notes;
      return { c, deg, notes: v.notes };
    });
    const piano = new Piano(NOTE_LO, NOTE_HI + 8);
    piano.fit(voiced.flatMap((v) => v.notes));
    const strip = h('ol', { class: 'prog lp-prog' }, voiced.map((v, j) => h('li', {}, v.c.display, bars && bars[j] > 1 ? h('small', {}, ` ×${bars[j]}`) : '')));
    const status = h('p', { class: 'hint lp-status' }, play ? `Play each chord in turn: ${voiced[0].deg.join(' ')} first.` : '');
    let at = 0;
    const times: number[] = [];
    let tStart = performance.now();
    const mark = () => strip.querySelectorAll('li').forEach((li, j) => { li.classList.toggle('now', j === at); li.classList.toggle('done', j < at); });
    const draw = () => {
      const held = app.sounding().map((x) => x.note);
      const cur = voiced[Math.min(at, voiced.length - 1)];
      const want = new Set(cur.deg.map((d) => pcOfDegree(cur.c, d)));
      const lit: LitKey[] = play && at < voiced.length
        ? cur.notes.filter((n) => !held.some((x) => pitchClass(x) === pitchClass(n))).map((n) => ({ note: n, state: 'target', degree: degreeOf(cur.c, pitchClass(n)) }))
        : [];
      for (const n of held) {
        const d = degreeOf(cur.c, pitchClass(n));
        lit.push({ note: n, state: !d ? 'avoid' : want.has(pitchClass(n)) ? 'chord' : 'tension', degree: d ?? pcName(pitchClass(n), acc) });
      }
      piano.fit(held);
      piano.render(lit, null);
      if (!play || at >= voiced.length) return;
      const pcs = new Set(held.map(pitchClass));
      if ([...want].every((p) => pcs.has(p))) {
        piano.resolve(held.filter((n) => want.has(pitchClass(n))));
        times.push(performance.now() - tStart);
        tStart = performance.now();
        at++;
        mark();
        if (at >= voiced.length) {
          const med = [...times].sort((a, b) => a - b)[times.length >> 1];
          status.textContent = `All ${voiced.length} chords, median ${(med / 1000).toFixed(1)} s each.`;
          status.classList.add('teal');
        } else status.textContent = `${at} of ${voiced.length}. Next: ${voiced[at].c.display}, ${voiced[at].deg.join(' ')}.`;
      }
    };
    const listen = () => {
      const beatMs = 60000 / L.tempo;
      let t = 0;
      const notes = voiced.flatMap((v, j) => {
        const len = (bars?.[j] ?? 1) * 4 * beatMs;
        const out = v.notes.map((n) => ({ note: n, at: t, dur: len * 0.9, vel: 70 }));
        t += len;
        return out;
      });
      band.replay(notes, { rate: 1, bpm: L.tempo, bars: Math.ceil(t / (4 * beatMs)) });
    };
    const off = app.onNote(draw);
    mark();
    draw();
    const el = h('section', { class: 'lp-chord' },
      strip,
      h('p', { class: 'say-text' }, say),
      goal ? h('p', { class: 'goal' }, goal) : '',
      warn ? h('p', { class: 'hint' }, warn) : '',
      h('div', { class: 'row' }, h('button', { onclick: listen }, `Listen · ${L.tempo} BPM`),
        play ? h('button', { class: 'ghost', onclick: () => { at = 0; times.length = 0; tStart = performance.now(); mark(); status.classList.remove('teal'); status.textContent = 'From the top.'; draw(); } }, 'Again') : '',
        status),
      piano.svg);
    return { el, stop: off };
  }

  /** Free play over the band. Reports the share of notes that were chord tones: nothing more. */
  function improvView(chords: string[], say: string, goal: string | null): { el: HTMLElement; stop: () => void } {
    const parsed = chords.map((s) => parseSymbol(s, acc)!);
    const bars = parsed.map(bandSpec);
    const piano = new Piano(NOTE_LO, NOTE_HI + 8);
    const strip = h('ol', { class: 'prog lp-prog' }, parsed.map((c) => h('li', {}, c.display)));
    const status = h('p', { class: 'hint lp-status' }, `${Math.max(8, parsed.length * 2)} bars after a one-bar count-in.`);
    const BARS = Math.max(8, parsed.length * 2);
    let grid: ReturnType<typeof metronomeGrid> | null = null;
    let timer = 0;
    let total = 0, tones = 0;
    const chordAt = (bar: number) => (bar < 2 ? null : parsed[(bar - 2) % parsed.length]);
    const off = app.onNote((n) => {
      const held = app.sounding().map((x) => x.note);
      const bar = grid ? place(n.t, grid, '8th-triplet').bar : 0;
      const c = chordAt(bar);
      piano.fit(held);
      piano.render(held.map((k) => {
        const d = c ? degreeOf(c, pitchClass(k)) : null;
        return { note: k, state: !c ? 'plain' : d ? 'chord' : 'tension', degree: d };
      }), null);
      if (!n.on || !grid || !c || bar - 1 > BARS) return;
      total++;
      if (chordPcs(c).includes(pitchClass(n.note))) tones++;
      strip.querySelectorAll('li').forEach((li, j) => li.classList.toggle('now', (bar - 2) % parsed.length === j));
    });
    const start = () => {
      total = tones = 0;
      band.volume = app.settings.bandVolume;
      const t0 = band.start(bars, L.tempo);
      grid = metronomeGrid(t0, L.tempo);
      status.textContent = 'Playing…';
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        band.stop();
        status.textContent = total
          ? `${total} notes; ${Math.round((tones / total) * 100)}% were chord tones of the chord sounding.`
          : 'No notes heard.';
      }, t0 - performance.now() + (BARS + 1) * 4 * (60000 / L.tempo));
    };
    const el = h('section', { class: 'lp-chord' },
      strip,
      h('p', { class: 'say-text' }, say),
      goal ? h('p', { class: 'goal' }, goal) : '',
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: start }, `Start the band · ${L.tempo} BPM`), status),
      piano.svg);
    return { el, stop: () => { off(); clearTimeout(timer); band.stop(); } };
  }

  /** A course drill, run in place; in a session its result counts toward boxes. */
  function drillView(id: string, keys: Key[], tempo: number): { el: HTMLElement; stop: () => void } {
    const d = drillById(id)!;
    const skill = ALL_SKILLS.find((s) => s.id === d.skill)!;
    const wrap = h('section', { class: 'lp-drill' });
    let running: SetApi | null = null;
    let k = 0;
    const intro = () => {
      running?.stop();
      running = null;
      wrap.replaceChildren(h('section', { class: 'card' },
        h('span', { class: 'lbl' }, `Drill · ${d.title}`),
        h('h2', {}, skill.title),
        h('p', {}, d.how),
        h('p', { class: 'dim' }, `Keys: ${keys.map(keyLabel).join(' · ')}${d.kind === 'loop' ? ` · ${tempo} BPM` : ''}`),
        h('div', { class: 'row' }, h('button', { class: 'primary', onclick: run }, k ? `Run it in ${keyLabel(keys[k % keys.length])}` : 'Run the drill'))));
    };
    const run = () => {
      const key = keys[k % keys.length];
      k++;
      const item: PlanItem = { skill: skill.id, key, drill: d, tempo: d.kind === 'loop' ? tempo || ladderTempo(1) : tempo };
      const res: ItemResult = opts.track?.(item) ?? { skill: skill.id, key, title: skill.title, reps: 0, correct: 0, times: [], errors: {}, fixes: [], box: 1, record: false };
      running = drillSet(item, res, intro);
      wrap.replaceChildren(running.el);
    };
    intro();
    return { el: wrap, stop: () => running?.stop() };
  }

  go(i);
  return { el, stop: () => { stopStep?.(); band.stop(); } };
}

// =====================================================================
// Lessons library
// =====================================================================
export function mountLessons(root: HTMLElement, id: string | null): () => void {
  let stop: (() => void) | null = null;
  let alive = true;
  const list = async () => {
    const all = await listLessons();
    if (!alive) return;
    root.replaceChildren(
      h('header', { class: 'page-head' },
        h('a', { class: 'back', href: '#/today' }, '← Today'),
        h('div', { class: 'eyebrow' }, 'Lessons'),
        h('h1', {}, 'From Second Ears')),
      all.length
        ? h('ul', { class: 'lessons' }, all.map((r) => {
          const done = !!r.finishedAt;
          const started = done || r.step > 0;
          return h('li', { class: 'lesson-row' }, h('a', { class: 'card lesson-card', href: `#/library/lessons/${r.id}` },
            h('span', { class: 'lbl' }, `${r.lesson.chapter} · ${r.lesson.minutes} min · ${keyLabel(r.lesson.key)}`),
            h('b', {}, r.lesson.title),
            h('span', { class: done ? 'teal mono' : 'dim mono' }, done ? 'Done' : r.step ? `Step ${r.step + 1} of ${r.lesson.steps.length}` : `${r.lesson.steps.length} steps · new`)),
            started ? h('button', { class: 'chip', 'aria-label': `Restart ${r.lesson.title}`, onclick: async () => {
              await setLessonStep(r.id, 0);
              location.hash = `#/library/lessons/${r.id}`;
            } }, '↺ Restart') : '');
        }))
        : emptyState('No lessons yet. Ask Second Ears for one, then paste or share it here.'),
    );
  };
  const play = async (lid: string) => {
    const rec = await getLesson(lid);
    if (!alive) return;
    if (!rec) { location.hash = '#/library/lessons'; return; }
    root.replaceChildren();
    const p = lessonPlayer(rec, { onExit: () => { location.hash = '#/library/lessons'; } });
    root.append(p.el);
    stop = p.stop;
  };
  void (id ? play(id) : list());
  return () => { alive = false; stop?.(); band.stop(); };
}

/** Designed empty state: a sparse field of dots and one line. */
export function emptyState(line: string): HTMLElement {
  return h('div', { class: 'empty-state' }, h('div', { class: 'dotfield', 'aria-hidden': 'true' }), h('p', {}, line));
}
