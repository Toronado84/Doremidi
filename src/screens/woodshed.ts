// Woodshed: the course map, a timed session (warm-up, new, play), and the
// close (Win, Fix, Try next, worst bar at half speed).
import { app, type NoteRaw } from '../app.ts';
import { COURSE, chapterRef, skillById, type Unit } from '../core/course.ts';
import { checkVoicing, resolveFix, scoreLoop, seventhFalls, worstBar, type BarResult, type Check, type ErrorTag, type LoopNote, type LoopResult } from '../core/drills.ts';
import { dayOf, gate, get, median, record, type Change, type MasteryItem, type MasteryMap } from '../core/mastery.ts';
import { pcName, pitchClass } from '../core/notes.ts';
import { buildSession, closeSession, SEGMENT_TITLE, type Close, type ItemResult, type PlanItem, type SessionPlan } from '../core/session.ts';
import { place, metronomeGrid, fmtOffset, type GridState } from '../core/timing.ts';
import { degreeLabel, guidePair, iiVI, keyAcc, keyPc, KEY_ORDER, rootPosition, shell, symbolOf, QUALITIES, type ChordSpec, type Key, type ShellShape, degreeOfPc, pcOf } from '../core/theory.ts';
import { band, type ReplayNote } from '../io/band.ts';
import { chordAtBeat, chunkById, realise } from '../core/chunks.ts';
import { addErrors, loadMastery, saveMastery, saveSession } from '../store/woodshed.ts';
import { openAsk } from '../ui/ask.ts';
import { recorder } from '../io/recorder.ts';
import { AIMS } from '../core/teacher/debrief.ts';
import { h, rafThrottle, toast } from '../ui/dom.ts';
import { Piano, type LitKey } from '../ui/piano.ts';
import { TimingField } from '../ui/timingfield.ts';
import { symbolEl } from './live.ts';
import { logIntervention } from '../store/student.ts';

export const keyLabel = (k: Key) => k.replace(/b$/, '♭');
const mmss = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const today = () => dayOf(new Date());
const itemTitle = (i: { skill: string; key: Key; chunk?: string; drill?: { title: string } }) => {
  const name = skillById(i.skill)?.title ?? i.drill?.title ?? i.skill;
  const over = i.chunk ? chunkById(i.chunk)?.name : null;
  return over ? `${name} · ${over} in ${keyLabel(i.key)}` : `${name} in ${keyLabel(i.key)}`;
};

export function mountWoodshed(root: HTMLElement): () => void {
  let stop: (() => void) | null = null;
  const show = (fn: () => () => void) => { stop?.(); root.replaceChildren(); stop = fn(); };
  const course = () => show(() => mountCourse(root, (plan, m) => show(() => runSession(root, plan, m, course))));
  course();
  return () => { stop?.(); band.stop(); };
}

// =====================================================================
// Course map
// =====================================================================
function mountCourse(root: HTMLElement, start: (plan: SessionPlan, m: MasteryMap) => void): () => void {
  const body = h('div', { class: 'course' });
  root.append(
    h('header', { class: 'page-head' }, h('div', { class: 'eyebrow' }, 'Woodshed'), h('h1', {}, 'Practise the changes')),
    body);
  let alive = true;
  void loadMastery().then((m) => { if (alive) draw(m); });

  const draw = (m: MasteryMap) => {
    const s = app.settings;
    const auto = COURSE.find((u) => !gate(u, m).passed) ?? COURSE[COURSE.length - 1];
    const unitN = s.woodshedUnit ?? auto.n;
    const plan = buildSession(m, unitN, s.sessionMinutes);
    const startBtn = h('button', { class: 'primary big-start', onclick: () => start(buildSession(m, unitN, app.settings.sessionMinutes), m) },
      `Start · ${s.sessionMinutes} min`);
    const minutes = h('div', { class: 'seg', role: 'group', 'aria-label': 'Session length' },
      ([10, 20, 30] as const).map((v) => h('button', { 'aria-pressed': String(v === s.sessionMinutes), onclick: async () => { await app.updateSettings({ sessionMinutes: v }); draw(m); } }, `${v}`)));
    const unitSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Unit' },
      h('button', { 'aria-pressed': String(s.woodshedUnit === null), onclick: async () => { await app.updateSettings({ woodshedUnit: null }); draw(m); } }, 'Auto'),
      COURSE.map((u) => h('button', { 'aria-pressed': String(s.woodshedUnit === u.n), onclick: async () => { await app.updateSettings({ woodshedUnit: u.n }); draw(m); } }, `Unit ${u.n}`)));
    body.replaceChildren(
      h('section', { class: 'card next rise' },
        h('span', { class: 'lbl' }, `Today · Unit ${plan.unit}`),
        h('ol', { class: 'plan' }, plan.segments.map((seg) =>
          h('li', {}, h('span', { class: 'plan-min' }, `${seg.minutes}′`), h('b', {}, SEGMENT_TITLE[seg.kind]), h('span', {}, seg.items.map(itemTitle).join(' · '))))),
        h('div', { class: 'row' }, startBtn, h('span', { class: 'spacer' }), minutes),
        h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Unit'), unitSeg),
        unitN > auto.n ? h('p', { class: 'hint' }, `Unit ${unitN} is ahead of the gate (every skill in box 4 in all 12 keys). Fine to look ahead.`) : ''),
      ...COURSE.map((u) => unitCard(u, m)),
    );
  };
  return () => { alive = false; };
}

function unitCard(u: Unit, m: MasteryMap): HTMLElement {
  const g = gate(u, m);
  return h('section', { class: 'card unit rise' },
    h('div', { class: 'unit-head' },
      h('span', { class: 'unit-n' }, String(u.n)),
      h('div', {}, h('h2', {}, u.title), h('span', { class: 'lbl' }, `Bridge · ${u.bridge}`)),
      h('span', { class: 'spacer' }),
      h('span', { class: 'lbl' }, `${g.done}/${g.total} at box 4`)),
    h('div', { class: 'gatebar' }, h('i', { style: `width:${(g.done / g.total) * 100}%` })),
    h('ul', { class: 'chapters' }, u.chapters.map((c) => {
      const page = h('input', { type: 'text', inputmode: 'numeric', class: 'page', value: app.settings.levinePages[String(c.n)] ?? '', placeholder: 'p.', 'aria-label': `Your page for chapter ${c.n}` });
      page.addEventListener('change', () => void app.updateSettings({ levinePages: { ...app.settings.levinePages, [String(c.n)]: page.value.trim() } }));
      return h('li', {}, h('span', {}, chapterRef(c)), page);
    })),
    h('ul', { class: 'skills' }, u.skills.map((s) =>
      h('li', {},
        h('div', {}, h('b', {}, s.title), h('span', { class: 'dim' }, s.why)),
        keyStrip(s.id, m)))),
  );
}

/** Twelve small cells, one per key round the cycle, filled by box. */
function keyStrip(skill: string, m: MasteryMap): HTMLElement {
  return h('div', { class: 'keystrip', 'aria-label': 'Boxes by key' }, KEY_ORDER.map((k) => {
    const it = get(m, skill, k);
    return h('span', { class: `kc b${it.seen ? it.box : 0}`, title: `${keyLabel(k)} · box ${it.box}` }, keyLabel(k));
  }));
}

// =====================================================================
// Session runner
// =====================================================================
export interface SetApi {
  el: HTMLElement;
  stop(): void;
}

export interface RunOptions {
  /** Plays a lesson inside the Learn block; calls done when the block should move on. */
  lesson?: (ref: { id: string; title: string; step: number }, done: () => void, track: (item: PlanItem) => ItemResult) => SetApi;
  /** The Try line for the close. */
  nextHint?: (m: MasteryMap) => string;
  /** Header label, e.g. the Set's chunk and keys. */
  label?: string;
  /** A loop run on its own (a Try): its result offers the Debrief instead of Next. */
  standalone?: boolean;
}

export function runSession(root: HTMLElement, plan: SessionPlan, mastery: MasteryMap, exit: () => void, opts: RunOptions = {}): () => void {
  const startedAt = new Date();
  const results = new Map<string, ItemResult>();
  const resultFor = (i: PlanItem): ItemResult => {
    const k = `${i.skill}|${i.key}|${i.chunk ?? ''}`;
    let r = results.get(k);
    if (!r) {
      r = { skill: i.skill, key: i.key, title: itemTitle(i), reps: 0, correct: 0, times: [], errors: {}, fixes: [], box: get(mastery, i.skill, i.key).box, chunk: i.chunk, record: i.record };
      results.set(k, r);
    }
    return r;
  };
  plan = { ...plan, segments: plan.segments.filter((x) => x.items.length || x.lesson) };
  let lastWorst: Worst | null = null;

  const segTitle = h('span', { class: 'eyebrow' });
  const itemEl = h('span', { class: 'item-title' });
  const clock = h('span', { class: 'chip clock' });
  const progress = h('div', { class: 'progress' }, h('i'));
  const stage = h('div', { class: 'stage' });
  const endBtn = h('button', { class: 'ghost', onclick: () => void finish(false) }, 'End');
  root.append(h('div', { class: 'session' },
    h('header', { class: 'topbar' }, segTitle, itemEl, h('span', { class: 'spacer' }), clock, endBtn),
    progress, stage));

  let seg = 0;
  let cursor = 0;
  let segStart = performance.now();
  let current: SetApi | null = null;
  const total = plan.segments.reduce((s, x) => s + x.minutes, 0) * 60000;
  const before = () => plan.segments.slice(0, seg).reduce((s, x) => s + x.minutes, 0) * 60000;
  const tick = () => {
    const segMs = plan.segments[seg].minutes * 60000;
    const inSeg = performance.now() - segStart;
    clock.textContent = `${mmss(segMs - inSeg)} · ${mmss(total - before() - inSeg)} left`;
    (progress.firstChild as HTMLElement).style.width = `${Math.min(100, ((before() + Math.min(inSeg, segMs)) / total) * 100)}%`;
  };
  const timer = window.setInterval(tick, 500);

  const next = () => {
    current?.stop();
    const s = plan.segments[seg];
    // A lesson block moves on when the lesson says so, whatever the clock.
    if (s.lesson && current || performance.now() - segStart >= s.minutes * 60000) {
      seg++;
      cursor = 0;
      segStart = performance.now();
      if (seg >= plan.segments.length) { void finish(true); return; }
    }
    const segNow = plan.segments[seg];
    segTitle.textContent = opts.label ? `${SEGMENT_TITLE[segNow.kind]} · ${opts.label}` : `${SEGMENT_TITLE[segNow.kind]} · Unit ${plan.unit}`;
    if (segNow.lesson) {
      itemEl.textContent = segNow.lesson.title;
      tick();
      if (opts.lesson) {
        current = opts.lesson(segNow.lesson, next, resultFor);
        stage.replaceChildren(current.el);
        return;
      }
      seg++; segStart = performance.now(); current = null; next(); return;
    }
    const item = segNow.items[cursor % segNow.items.length];
    cursor++;
    itemEl.textContent = itemTitle(item);
    tick();
    const res = resultFor(item);
    current = item.drill.kind === 'loop'
      ? loopSet(item, res, (w) => { lastWorst = w; }, next, !!opts.standalone)
      : chordSet(item, res, next);
    stage.replaceChildren(current.el);
  };

  let finished = false;
  const finish = async (complete: boolean) => {
    if (finished) return;
    finished = true;
    current?.stop();
    band.stop();
    clearInterval(timer);
    const day = today();
    const changed: MasteryItem[] = [];
    const changes: (Change & { title: string })[] = [];
    const errs: Partial<Record<ErrorTag, number>> = {};
    for (const r of results.values()) {
      for (const [t, n] of Object.entries(r.errors) as [ErrorTag, number][]) errs[t] = (errs[t] ?? 0) + n;
      if (r.reps < 3 || r.record === false) continue; // too little to judge, or Daily Play
      const attempt = { date: day, accuracy: r.correct / r.reps, medianMs: median(r.times), reps: r.reps };
      const ids: [string, string][] = [[r.skill, r.title]];
      if (r.chunk) ids.push([`chunk:${r.chunk}`, `${chunkById(r.chunk)?.name ?? r.chunk} in ${keyLabel(r.key)}`]);
      for (const [id, title] of ids) {
        const { item, change } = record(get(mastery, id, r.key), attempt);
        mastery.set(item.id, item);
        changed.push(item);
        if (change) changes.push({ ...change, title });
      }
    }
    let tryNext: string;
    if (opts.nextHint) tryNext = opts.nextHint(mastery);
    else {
      const nextPlan = buildSession(mastery, plan.unit, plan.minutes);
      const n = nextPlan.segments.find((x) => x.kind === 'new')?.items[0];
      tryNext = n ? `Next session: ${itemTitle(n)}${n.drill.kind === 'loop' ? ` at ${n.tempo} BPM` : ''}.` : 'Next session: the same, a little faster.';
    }
    const close = closeSession([...results.values()], changes, tryNext);
    const playedMs = Date.now() - startedAt.getTime();
    try {
      await saveMastery(changed);
      await addErrors(errs, day);
      await saveSession({
        id: `s${day.replaceAll('-', '')}-${String(startedAt.getHours()).padStart(2, '0')}${String(startedAt.getMinutes()).padStart(2, '0')}`,
        date: day, startedAt: startedAt.toISOString(), unit: plan.unit, plannedMinutes: plan.minutes, playedMs,
        plan, results: [...results.values()], changes, close, finished: complete,
      });
    } catch (err) {
      toast(`Could not save the session: ${(err as Error).message}`);
    }
    showClose(stage, close, changes, lastWorst, complete, exit);
    segTitle.textContent = complete ? 'Session done' : 'Session ended early';
    itemEl.textContent = '';
    clock.textContent = mmss(playedMs);
    endBtn.remove();
  };

  next();
  return () => { current?.stop(); band.stop(); clearInterval(timer); };
}

// =====================================================================
// Chord drills: Build it, Move it
// =====================================================================
interface Prompt { chord: ChordSpec; step: number; of: number }

function promptsFor(item: PlanItem): Prompt[] {
  if (item.drill.kind === 'build') {
    const order = [...QUALITIES].sort(() => Math.random() - 0.5);
    return order.map((q, i) => ({ chord: { root: keyPc(item.key), quality: q }, step: i, of: 4 }));
  }
  const cyc = iiVI(item.key);
  return [...cyc, ...cyc].map((c, i) => ({ chord: c, step: i % 3, of: 3 }));
}

function chordSet(item: PlanItem, res: ItemResult, done: () => void): SetApi {
  const acc = keyAcc(item.key);
  const req = item.drill.req!;
  const prompts = promptsFor(item);
  const range: [number, number] = req === 'shell' ? [36, 67] : req === 'guide-tones' ? [48, 72] : [48, 72];
  const piano = new Piano(range[0], range[1]);
  const sym = h('div', { class: 'symbol drill-sym' });
  const reqEl = h('div', { class: 'voicing' });
  const steps = h('ol', { class: 'prog steps' });
  const fixEl = h('p', { class: 'fix' });
  const stat = h('div', { class: 'move-stats' });
  const how = h('p', { class: 'hint' }, item.drill.how);
  let i = 0;
  let t0 = performance.now();
  let missed = false;
  let showTarget = false;
  let prevNotes: number[] | null = null;
  let prevShape: ShellShape | null = null;
  let last: Check | null = null;
  let judging = 0;
  let advancing = false;

  const target = (): number[] => {
    const c = prompts[i].chord;
    if (req === 'shell') return shell(c, prevShape === '137' ? '173' : prevShape === '173' ? '137' : '137');
    if (req === 'guide-tones') {
      if (!prevNotes || prompts[i].step === 0) return guidePair(c, true);
      // Keep the hand still: the pair nearest the last one.
      const a = guidePair(c, true), b = guidePair(c, false);
      const d = (v: number[]) => v.reduce((s, n, j) => s + Math.abs(n - (prevNotes![j] ?? n)), 0);
      return d(a) <= d(b) ? a : b;
    }
    return rootPosition(c);
  };

  const drawPrompt = () => {
    const c = prompts[i].chord;
    sym.replaceChildren(symbolEl({ root: c.root, symbol: symbolOf(c, acc), body: symbolOf(c, acc).slice(pcName(c.root, acc).length), slash: null } as never, acc));
    reqEl.textContent = ({ 'all-tones': 'ALL FOUR NOTES · ANY ORDER', 'root-position': 'ROOT POSITION', shell: prevShape ? `SHELL · NOW ${prevShape === '137' ? '1-7-3' : '1-3-7'}` : 'SHELL · 1-3-7 OR 1-7-3', 'guide-tones': '3RD AND 7TH ONLY' })[req];
    steps.replaceChildren(...(item.drill.kind === 'move'
      ? iiVI(item.key).map((cc, j) => h('li', { class: j === prompts[i].step ? 'now' : '' }, symbolOf(cc, acc)))
      : prompts.map((p, j) => h('li', { class: j === i ? 'now' : j < i ? 'done' : '' }, symbolOf(p.chord, acc)))));
    fixEl.textContent = '';
    fixEl.classList.remove('on');
    drawKeys();
  };

  const drawKeys = () => {
    const c = prompts[i].chord;
    const held = [...app.held.keys()].sort((a, b) => a - b);
    const tgt = target();
    const lit: LitKey[] = held.map((n) => {
      const inChord = degreeOfPc(c, pitchClass(n)) !== null;
      const bad = last && last.ready && !last.ok && last.extra.includes(pitchClass(n));
      return { note: n, state: bad ? 'avoid' : inChord ? 'chord' : 'plain', degree: degreeLabel(c, pitchClass(n)) };
    });
    if (showTarget) for (const n of tgt) if (!held.includes(n)) lit.push({ note: n, state: 'target', degree: degreeLabel(c, pitchClass(n)) });
    piano.render(lit, null);
    stat.replaceChildren(
      h('span', {}, h('b', {}, `${res.correct}/${res.reps}`), ' right'),
      res.times.length ? h('span', {}, h('b', {}, `${(res.times.at(-1)! / 1000).toFixed(1)} s`), ' last') : '');
  };

  const judge = () => {
    if (advancing) return;
    const c = prompts[i].chord;
    const held = [...app.held.keys()];
    let chk = checkVoicing(held, c, req, acc);
    if (chk.ok && (req === 'shell' || req === 'guide-tones') && prevNotes && prompts[i].step > 0) {
      const prev = prompts[i - 1].chord;
      if (!seventhFalls(prev, prevNotes, c, held)) {
        chk = { ...chk, ok: false, tag: 'seventh_not_resolving', fix: resolveFix(prev, c, acc), extra: [] };
      }
    }
    last = chk;
    if (chk.ready && !chk.ok) {
      if (!missed && chk.tag) {
        missed = true;
        res.errors[chk.tag] = (res.errors[chk.tag] ?? 0) + 1;
        res.fixes.push(chk.fix);
        res.examples = { ...res.examples, [chk.tag]: chk.fix };
      }
      fixEl.textContent = chk.fix;
      fixEl.classList.add('on');
      showTarget = true;
    }
    if (chk.ok) {
      res.reps++;
      if (!missed) res.correct++;
      res.times.push(performance.now() - t0);
      prevNotes = [...held].sort((a, b) => a - b);
      prevShape = chk.shape;
      fixEl.textContent = missed ? 'That’s it.' : `${((performance.now() - t0) / 1000).toFixed(1)} s`;
      fixEl.classList.remove('on');
      sym.classList.add('good');
      advancing = true;
      setTimeout(() => {
        sym.classList.remove('good');
        advancing = false;
        i++;
        if (i >= prompts.length) { done(); return; }
        if (prompts[i].step === 0) { prevNotes = null; prevShape = null; }
        t0 = performance.now();
        missed = false;
        showTarget = false;
        last = null;
        drawPrompt();
      }, 450);
    }
    drawKeys();
  };

  const offNote = app.onNote((n: NoteRaw) => {
    clearTimeout(judging);
    if (n.on) judging = window.setTimeout(judge, 80);
    else rafDraw();
  });
  const rafDraw = rafThrottle(drawKeys);
  const el = h('div', { class: 'drill' },
    h('section', { class: 'chordbox' }, sym, reqEl, steps, how, fixEl),
    h('section', { class: 'keys' }, piano.svg),
    h('aside', { class: 'side' },
      h('div', { class: 'card' }, h('span', { class: 'lbl' }, item.drill.title), stat),
      h('div', { class: 'row tools' },
        h('button', { onclick: () => band.chord(target()) }, 'Listen'),
        h('button', { onclick: () => { showTarget = true; if (!missed) { missed = true; } drawKeys(); } }, 'Show me'),
        h('button', { class: 'ghost', onclick: () => {
          res.reps++;
          res.times.push(performance.now() - t0);
          i++;
          if (i >= prompts.length) { done(); return; }
          if (prompts[i].step === 0) { prevNotes = null; prevShape = null; }
          t0 = performance.now(); missed = false; showTarget = false; last = null; drawPrompt();
        } }, 'Skip')),
    ));
  drawPrompt();
  return { el, stop: () => { offNote(); clearTimeout(judging); } };
}

// =====================================================================
// Over the loop
// =====================================================================
interface Worst { bar: BarResult; you: ReplayNote[]; try: ReplayNote[]; bpm: number }

const LOOP_BARS = 8;

let currentAim = '';

function loopSet(item: PlanItem, res: ItemResult, setWorst: (w: Worst) => void, done: () => void, standalone = false): SetApi {
  let loggedTry = false;
  const acc = keyAcc(item.key);
  const goal = item.drill.goal!;
  const chunk = item.chunk ? chunkById(item.chunk) : null;
  const changes: ChordSpec[][] = chunk ? realise(chunk, item.key) : (() => { const [ii, V, I] = iiVI(item.key); return [[ii], [V], [I], [I]]; })();
  const chordAt = (bar: number, beat = 1) => chordAtBeat(changes, bar, beat);
  const n = changes.length;
  const bars = Array.from({ length: LOOP_BARS }, (_, j) => j + 2);
  const bpm = item.tempo;
  const piano = new Piano(goal === 'rh-chord-tones' ? 36 : 60, 84);
  const field = new TimingField();
  const strip = h('ol', { class: 'prog loopstrip' }, changes.map((bar) => h('li', {}, bar.map((c) => symbolOf(c, acc)).join('  '))));
  const dots = h('div', { class: 'bardots' }, bars.map(() => h('i')));
  const status = h('p', { class: 'hint' }, item.drill.how);
  const resultBox = h('div', { class: 'loop-result' });
  const startBtn = h('button', { class: 'primary big-start' }, `Start the band · ${bpm} BPM`);
  // The aim is set before the take, never after (A6.5). One tap; "No aim" is allowed.
  const aimRow = h('div', { class: 'aim-row', role: 'group', 'aria-label': 'Aim for this take' }, h('span', { class: 'lbl' }, 'Aim'),
    ...AIMS.map((a) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(currentAim === a.id), onclick: (e: Event) => {
      currentAim = a.id;
      aimRow.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    } }, a.label)));
  const refId = chunk ? `chunk:${chunk.id}` : item.skill && !item.chunk ? 'chunk:maj-251' : undefined;
  let takeId: string | null = null;
  const debriefBtn = h('button', { class: 'primary', hidden: true, onclick: () => { location.hash = `#/take/${encodeURIComponent(takeId!)}`; } }, 'Debrief');
  let grid: GridState | null = null;
  const notes: LoopNote[] = [];
  const raw: { note: number; on: number; off: number | null; vel: number }[] = [];
  let raf = 0;
  let endTimer = 0;
  let judgedBars = 0;
  let lastBeat = 0;
  let recording = false;

  const beatMs = 60000 / bpm;
  const barStart = (bar: number) => grid!.refTime + (bar - 1) * 4 * beatMs;

  const offNote = app.onNote((n) => {
    if (!grid) { piano.render([...app.held.keys()].map((k) => ({ note: k, state: 'plain', degree: null })), null); return; }
    if (n.on) {
      const p = place(n.t, grid, '8th-triplet');
      const hand = n.note >= app.settings.handSplit ? 'rh' : 'lh';
      notes.push({ note: n.note, place: p, hand });
      raw.push({ note: n.note, on: n.t, off: null, vel: n.vel });
      const c = chordAt(p.bar, p.beat);
      if (c && hand === 'rh' && p.strong) field.add(p.offsetMs);
    } else {
      const r = [...raw].reverse().find((x) => x.note === n.note && x.off === null);
      if (r) r.off = n.t;
    }
    const since = performance.now() - grid.refTime;
    const c = chordAt(Math.floor(since / (4 * beatMs)) + 1, Math.floor((since % (4 * beatMs)) / beatMs) + 1);
    piano.render([...app.held.keys()].map((k) => ({
      note: k,
      state: !c ? 'plain' : degreeOfPc(c, pitchClass(k)) ? 'chord' : 'tension',
      degree: c ? degreeLabel(c, pitchClass(k)) : null,
    })), null);
  });

  const frame = () => {
    if (!grid) return;
    const now = performance.now();
    const bar = Math.floor((now - grid.refTime) / (4 * beatMs)) + 1;
    const beat = Math.floor(((now - grid.refTime) % (4 * beatMs)) / beatMs) + 1;
    const c = chordAt(bar, beat);
    strip.querySelectorAll('li').forEach((li, j) => li.classList.toggle('now', !!c && (bar - 2) % n === j));
    // Breath: the first chord swells on each count-in beat, and only then.
    if (bar < 2 && beat !== lastBeat) {
      const first = strip.firstElementChild as HTMLElement | null;
      first?.classList.remove('breath'); void first?.offsetWidth; first?.classList.add('breath');
    }
    lastBeat = beat;
    status.textContent = bar < 2 ? `Count-in · ${beat}` : bar - 1 > LOOP_BARS ? 'Done' : `Bar ${bar - 1} of ${LOOP_BARS} · beat ${beat}`;
    // Score each bar once it is over (with a little grace for late notes).
    while (judgedBars < LOOP_BARS && now > barStart(bars[judgedBars] + 1) + 120) {
      const r = scoreLoop(goal, notes, [bars[judgedBars]], chordAt, acc).bars[0];
      const dot = dots.children[judgedBars] as HTMLElement;
      dot.className = r.ok ? 'ok' : 'miss';
      dot.title = r.why;
      judgedBars++;
    }
    raf = requestAnimationFrame(frame);
  };

  const finish = () => {
    cancelAnimationFrame(raf);
    band.stop();
    // The take ends with the loop. Saving it and listening to it happen after the screen is up.
    if (recording) {
      recording = false;
      void recorder.stop().then((t) => { takeId = t?.id ?? null; if (t && standalone) { debriefBtn.hidden = false; nextBtn.hidden = true; } });
    }
    const r = scoreLoop(goal, notes, bars, chordAt, acc);
    res.reps += r.bars.length;
    res.correct += r.bars.filter((b) => b.ok).length;
    if (r.tag) {
      res.errors[r.tag] = (res.errors[r.tag] ?? 0) + 1;
      const w = worstBar(r);
      if (w?.why) {
        const line = `Bar ${w.bar - 1}, ${symbolOf(w.chord, acc)}: ${w.why}`;
        res.fixes.push(line);
        res.examples = { ...res.examples, [r.tag]: line };
      }
    }
    const w = worstBar(r);
    let worst: Worst | null = null;
    if (w) {
      const t0 = barStart(w.bar);
      const you = raw.filter((x) => x.on >= t0 - 60 && x.on < t0 + 4 * beatMs - 60)
        .map((x) => ({ note: x.note, at: Math.max(0, x.on - t0), dur: Math.max(120, (x.off ?? x.on + beatMs) - x.on), vel: x.vel }));
      worst = { bar: w, you, try: tryBar(goal, w, beatMs, raw.length ? raw[raw.length - 1].note : 67), bpm };
      setWorst(worst);
    }
    showLoopResult(r, worst);
  };

  const nextBtn = h('button', { class: 'primary', onclick: () => done() }, 'Next');
  const showLoopResult = (r: LoopResult, worst: Worst | null) => {
    const landed = r.bars.filter((b) => b.ok).length;
    resultBox.replaceChildren(
      h('div', { class: 'big-num' }, `${landed}/${r.bars.length}`),
      h('p', {}, goalText(goal, landed, r.bars.length)),
      r.timing ? h('p', { class: 'dim' }, `Timing on the beats: ${fmtOffset(r.timing.meanMs)} on average, ${Math.round(r.timing.onTime * 100)}% within 15 ms.`) : '',
      worst ? h('div', { class: 'worst' },
        h('span', { class: 'lbl' }, `Bar ${worst.bar.bar - 1} · ${symbolOf(worst.bar.chord, acc)}`),
        h('p', {}, worst.bar.why || 'the weakest bar'),
        replayButtons(worst)) : h('p', { class: 'dim' }, 'Every bar landed.'),
      h('div', { class: 'row' },
        h('button', { onclick: () => restart() }, 'Again'),
        debriefBtn,
        nextBtn),
    );
    resultBox.hidden = false;
    aimRow.hidden = false;
    startBtn.hidden = true;
  };

  const restart = () => {
    notes.length = 0;
    raw.length = 0;
    judgedBars = 0;
    field.clear();
    [...dots.children].forEach((d) => (d.className = ''));
    resultBox.hidden = true;
    debriefBtn.hidden = true; nextBtn.hidden = false;
    begin();
  };

  const begin = () => {
    band.volume = app.settings.bandVolume;
    const start = band.start(changes, bpm);
    grid = metronomeGrid(start, bpm);
    aimRow.hidden = true;
    // Record the take with its context. If a take is already running (Play's Record), leave it alone.
    if (!recorder.active && refId) {
      recording = true;
      if (item.tendencyId && item.intervention && !item.retention && !loggedTry) { loggedTry = true; void logIntervention(item.tendencyId, item.intervention, refId, item.tendencyId.split('|')[1]); }
      void recorder.start({ kind: 'loop', refId, key: item.key, tempo: bpm, speedPct: item.speedPct, mode: 'click', aim: currentAim || undefined, gridAbs: start, loopBars: LOOP_BARS, settings: { latencyMs: app.settings.latencyMs, jitterFloorMs: app.settings.timing?.floorMs ?? 0, band: true } });
    }
    startBtn.hidden = true;
    raf = requestAnimationFrame(frame);
    clearTimeout(endTimer);
    endTimer = window.setTimeout(finish, start - performance.now() + (1 + LOOP_BARS) * 4 * beatMs + 250);
  };
  startBtn.addEventListener('click', begin);
  resultBox.hidden = true;

  const el = h('div', { class: 'drill loop' },
    h('section', { class: 'chordbox' }, strip, dots, status, aimRow, startBtn, resultBox),
    h('section', { class: 'keys' }, piano.svg),
    h('section', { class: 'timing' }, field.el),
  );
  return { el, stop: () => { offNote(); cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); if (recording) { recording = false; void recorder.stop(); } } };
}

function goalText(goal: string, n: number, of: number): string {
  if (goal === 'rh-chord-tones') return `${n} of ${of} bars had chord tones on the beats.`;
  if (goal === 'land-3-7-twice') return `${n} of ${of} bars hit a 3rd or 7th on beats 1 and 3.`;
  if (goal === 'guide-tone-line') return `${n} of ${of} bars landed on a guide tone by step or hold.`;
  return `${n} of ${of} bars landed on a 3rd or 7th on beat 1.`;
}

/** The corrected bar to hear next to yours: computed, never stored melody. */
function tryBar(goal: string, w: BarResult, beatMs: number, near: number): ReplayNote[] {
  const c = w.chord;
  const from = w.landing ?? near;
  const nearest = (pcs: number[], to: number) => {
    let best = to, d = 99;
    for (let n = to - 6; n <= to + 6; n++) if (pcs.includes(pitchClass(n)) && Math.abs(n - to) < d) { best = n; d = Math.abs(n - to); }
    return best;
  };
  const guides = [pcOf(c, 'third'), pcOf(c, 'seventh')];
  if (goal === 'rh-chord-tones') {
    const r = nearest([c.root], 64);
    const line = [r, r + (pcOf(c, 'third') - c.root + 12) % 12, r + (pcOf(c, 'fifth') - c.root + 12) % 12, r + (pcOf(c, 'seventh') - c.root + 12) % 12];
    return [...line, line[3] + 1 + ((c.root - pitchClass(line[3] + 1) + 12) % 12), ...[...line].reverse().slice(0, 3)]
      .map((n, j) => ({ note: n, at: j * beatMs / 2, dur: beatMs / 2, vel: 80 }));
  }
  const a = nearest(guides, from);
  const out: ReplayNote[] = [{ note: a, at: 0, dur: beatMs * 1.8, vel: 85 }];
  if (goal === 'land-3-7-twice') out.push({ note: nearest(guides.filter((p) => p !== pitchClass(a)), a), at: beatMs * 2, dur: beatMs * 1.8, vel: 80 });
  return out;
}

function replayButtons(w: Worst): HTMLElement {
  const meta = { rate: 0.5, bpm: w.bpm, bars: 1, root: w.bar.chord.root };
  return h('div', { class: 'row' },
    h('button', { onclick: () => band.replay(w.you, meta) }, 'You played ½×'),
    h('button', { onclick: () => band.replay(w.try, meta) }, 'Try ½×'));
}

// =====================================================================
// Close
// =====================================================================
function showClose(stage: HTMLElement, c: Close, changes: (Change & { title: string })[], worst: Worst | null, complete: boolean, exit: () => void) {
  stage.replaceChildren(h('div', { class: 'close' },
    h('section', { class: 'card win' }, h('span', { class: 'lbl' }, 'Win'), h('p', {}, c.win)),
    h('section', { class: 'card fixcard' }, h('span', { class: 'lbl' }, 'Fix'), h('p', {}, c.fix), c.why ? h('p', { class: 'dim' }, c.why) : ''),
    h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Try next'), h('p', {}, c.try)),
    changes.length ? h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Boxes'),
      h('ul', { class: 'changes' }, changes.map((ch) => h('li', {}, ch.title, h('b', {}, ` ${ch.from} → ${ch.to}`))))) : '',
    worst ? h('section', { class: 'card' }, h('span', { class: 'lbl' }, `Worst bar · ${symbolOf(worst.bar.chord, 'flat')}`), h('p', {}, worst.bar.why), replayButtons(worst)) : '',
    !complete ? h('p', { class: 'hint' }, 'Ended early: items with fewer than three reps did not count toward boxes.') : '',
    h('div', { class: 'row' },
      h('button', { onclick: openAsk }, 'Ask Claude'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'primary', onclick: exit }, 'Done')),
  ));
}

/** One drill set (chord or loop), for lessons and other screens. */
export function drillSet(item: PlanItem, res: ItemResult, done: () => void): SetApi {
  return item.drill.kind === 'loop' ? loopSet(item, res, () => {}, done) : chordSet(item, res, done);
}
