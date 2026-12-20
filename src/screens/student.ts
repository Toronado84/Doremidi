// You, the sub-screens of the student model (B6.6): Now, Learning, Goals, Notebook, Calendar, Every note, Compare.
import { dayOf } from '../core/mastery.ts';
import { currentMilestone, type NoteEntry } from '../core/student.ts';
import { INTERVENTION_WORD } from '../core/teacher/ledger.ts';
import { cells, noteName, registerFindings } from '../core/teacher/heat.ts';
import { trendArrow, trendWord, type Tendency } from '../core/teacher/tendencies.ts';
import type { Analysis } from '../core/teacher/types.ts';
import { loadLedger } from '../store/takes.ts';
import { getTake } from '../store/takes.ts';
import { getAnalysis } from '../store/analysis.ts';
import { endGoal, listGoals, listNotebook, listTendencies, loadProfile, markDone, saveGoal, setMilestone, listInterventions } from '../store/student.ts';
import { listSessions } from '../store/woodshed.ts';
import { app } from '../app.ts';
import { h, toast } from '../ui/dom.ts';
import { button, card, chip, emptyState, sparkline, barsStrip, type Trouble } from '../ui/kit/controls.ts';
import { openSheet } from '../ui/kit/sheet.ts';
import { fmtWhen } from './takes.ts';

const shell = (root: HTMLElement, eyebrow: string, title: string, ...body: (Node | null)[]) => {
  root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/you' }, '← You'), h('header', {}, h('div', { class: 'eyebrow' }, eyebrow), h('h1', {}, title)), ...body.filter((x): x is Node => !!x)));
};
const when = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// ---------- Now: tendencies ----------
export const tendencyCard = (t: Tendency): HTMLElement =>
  card([
    h('span', { class: 'lbl' }, `${t.status === 'resolved' ? 'Resolved' : t.status === 'improving' ? 'Improving' : 'Open'} · ${t.confidence} confidence`),
    h('p', { class: 'paper' }, `${trendArrow(t)} ${t.text}`),
    h('p', { class: 'hint' }, `${trendWord(t)}, seen in ${t.n} takes since ${when(t.firstSeen)}; typically ${t.stat} ${t.unit}.${t.regressed ? ' It came back after a gap.' : ''}`),
  ]);

export function mountTendencies(root: HTMLElement): () => void {
  const list = h('div', { class: 'stack' });
  shell(root, 'Now', 'What keeps showing up', list);
  let alive = true;
  void listTendencies().then((ts) => {
    if (!alive) return;
    const open = ts.filter((t) => t.status !== 'resolved').sort((a, b) => b.n - a.n);
    const done = ts.filter((t) => t.status === 'resolved');
    if (!ts.length) { list.replaceWith(emptyState('Play a few takes of the same loop and the teacher will start noticing patterns. Nothing is claimed from fewer than three.')); return; }
    list.replaceChildren(...open.map(tendencyCard), done.length ? h('span', { class: 'lbl' }, 'Resolved') : '', ...done.map(tendencyCard));
  });
  return () => { alive = false; };
}

// ---------- Learning ----------
export function mountLearning(root: HTMLElement): () => void {
  const body = h('div', { class: 'stack' });
  shell(root, 'Learning', 'What works for you', body);
  let alive = true;
  void Promise.all([loadProfile(), listInterventions()]).then(([p]) => {
    if (!alive) return;
    const drills = p.drills.length ? h('table', { class: 'compare' },
      h('thead', {}, h('tr', {}, ['Try', 'Trials', 'Helped', 'Effect'].map((x) => h('th', {}, x)))),
      h('tbody', {}, p.drills.map((d) => h('tr', {}, h('th', { scope: 'row' }, `${INTERVENTION_WORD[d.type]}${d.works ? ' ✓' : ''}`), h('td', {}, String(d.trials)), h('td', {}, String(d.good)), h('td', {}, d.mean.toFixed(1)))))) : null;
    body.replaceChildren(
      card([h('span', { class: 'lbl' }, 'The numbers so far'), ...p.lines.map((l) => h('p', {}, l))]),
      ...(drills ? [card([h('span', { class: 'lbl' }, 'Tries, measured'), drills, h('p', { class: 'hint' }, '✓ means effect of 0.5 or more in at least three trials. Effect is how far the number moved, against how much it normally wobbles.')])] : []),
      h('p', { class: 'hint' }, `Based on ${p.takes} analysed ${p.takes === 1 ? 'take' : 'takes'} over ${p.sessions} ${p.sessions === 1 ? 'day' : 'days'}. Time of day and session length need 8 sessions; nothing here is a verdict.`),
    );
  });
  return () => { alive = false; };
}

// ---------- Goals ----------
export function mountGoals(root: HTMLElement): () => void {
  const body = h('div', { class: 'stack' });
  shell(root, 'Goals', 'Where this is going', body);
  let alive = true;
  const draw = async () => {
    const goals = (await listGoals()).filter((g) => g.active).sort((a, b) => b.createdAt - a.createdAt);
    if (!alive) return;
    body.replaceChildren(
      ...(goals.length ? goals.map((g) => {
        const cur = currentMilestone(g);
        return card([
          h('span', { class: 'lbl' }, `Goal · set ${when(g.createdAt)} · ${g.weeks} weeks`),
          h('p', { class: 'paper' }, g.text),
          h('ol', { class: 'milestones' }, g.milestones.map((m) => h('li', { class: m === cur ? 'now' : m.done ? 'done' : '' },
            h('button', { type: 'button', class: 'ms', 'aria-pressed': String(m.done), 'aria-label': `Week ${m.week}: ${m.text}. ${m.done ? 'Done' : 'Not done'}`, onclick: async () => { await setMilestone(g.id, m.week, !m.done); void draw(); } },
              h('i', {}, m.done ? '✓' : String(m.week)), h('span', {}, m.text))))),
          h('div', { class: 'row' }, button('Set this one down', { kind: 'quiet', onclick: async () => { await endGoal(g.id); void draw(); } })),
        ]);
      }) : [emptyState('No goal yet. Say it in your own words and the teacher will work backwards from it, one milestone a week.')]),
      goals.length < 2 ? button(goals.length ? 'Add a second goal' : 'Set a goal', { kind: 'primary', onclick: () => goalSheet(() => void draw()) }) : h('p', { class: 'hint' }, 'Two is the most at once.'),
    );
  };
  void draw();
  return () => { alive = false; };
}

export function goalSheet(done: () => void): void {
  const text = h('input', { type: 'text', maxlength: 140, placeholder: 'e.g. Play Autumn Leaves for my sister', 'aria-label': 'Your goal, in your own words', class: 'text-input' }) as HTMLInputElement;
  let weeks = 6;
  const wk = h('div', { class: 'chips' });
  const paint = () => wk.replaceChildren(...[4, 6, 8, 12].map((w) => chip(`${w} weeks`, { selected: w === weeks, onclick: () => { weeks = w; paint(); } })));
  paint();
  let sheet: { close(): void } | null = null;
  const go = button('Save goal', { kind: 'primary', onclick: async () => {
    if (!text.value.trim()) { toast('Write the goal first'); return; }
    await saveGoal(text.value, weeks); sheet?.close(); done();
  } });
  sheet = openSheet({ title: 'A goal', eyebrow: 'In your words', body: [text, h('span', { class: 'lbl' }, 'How long'), wk, h('div', { class: 'row' }, go)] });
}

// ---------- Notebook ----------
export function noteCard(e: NoteEntry, onChange?: () => void): HTMLElement {
  const kind = e.kind === 'claude' ? 'Second Ears' : e.kind === 'homework' ? 'Homework' : e.kind === 'week' ? 'Week' : 'Teacher';
  return card([
    h('span', { class: 'lbl' }, `${kind} · ${when(e.at)}`),
    h('p', { class: 'paper' }, e.title),
    h('p', {}, e.body),
    e.assign?.length ? h('ul', { class: 'plainlist' }, e.assign.map((x) => h('li', {}, x))) : null,
    e.kind === 'homework' && e.launch ? h('div', { class: 'row' },
      e.done ? h('span', { class: 'hint' }, 'Done') : button('Start', { kind: 'primary', onclick: () => { location.hash = `#/play/loop/${e.launch!.chunkId}/${e.launch!.key}/${e.launch!.tempo}/${e.launch!.speedPct}`; } }),
      !e.done ? button('Done', { kind: 'quiet', onclick: async () => { await markDone(e.id); onChange?.(); } }) : null) : null,
  ]);
}

export function mountNotebook(root: HTMLElement): () => void {
  const list = h('div', { class: 'stack' });
  shell(root, 'Notebook', 'Dated notes, newest first', list);
  let alive = true;
  const draw = async () => {
    const es = await listNotebook();
    if (!alive) return;
    list.replaceChildren(...(es.length ? es.map((e) => noteCard(e, () => void draw())) : [emptyState('Play a take and the teacher will start a notebook.')]));
  };
  void draw();
  return () => { alive = false; };
}

// ---------- Calendar ----------
export function mountCalendar(root: HTMLElement): () => void {
  const body = h('div', {});
  shell(root, 'Calendar', 'Days you played', body);
  let alive = true;
  void listSessions().then((sessions) => {
    if (!alive) return;
    const played = new Set(sessions.map((s) => s.date));
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cellsEl: HTMLElement[] = [...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('span', { class: 'cal-h' }, d)), ...Array.from({ length: lead }, () => h('span', {}))];
    let n = 0;
    for (let d = 1; d <= last; d++) {
      const key = dayOf(new Date(now.getFullYear(), now.getMonth(), d, 12));
      const on = played.has(key);
      if (on) n++;
      cellsEl.push(h('span', { class: `cal-d${on ? ' on' : ''}${d === now.getDate() ? ' today' : ''}`, 'aria-label': `${d} ${first.toLocaleDateString('en-GB', { month: 'long' })}${on ? ', played' : ''}` }, String(d)));
    }
    body.replaceChildren(h('p', {}, `${n} ${n === 1 ? 'day' : 'days'} in ${first.toLocaleDateString('en-GB', { month: 'long' })}.`), h('div', { class: 'cal' }, cellsEl), h('p', { class: 'hint' }, 'Filled days are days you played. There is no streak to keep.'));
  });
  return () => { alive = false; };
}

// ---------- Every note: the keyboard heat map (M6) ----------
export function mountNotes(root: HTMLElement): () => void {
  const body = h('div', { class: 'stack' });
  shell(root, 'Every note', 'Where you play', body);
  let alive = true;
  void loadLedger().then((rows) => {
    if (!alive) return;
    const used = rows.filter((r) => r.onsets > 0);
    if (!used.length) { body.replaceChildren(emptyState('Play a take and every note lands here, with how hard and where it slipped.')); return; }
    const lo = Math.max(21, Math.min(...used.map((r) => r.pitch)) - 1), hi = Math.min(108, Math.max(...used.map((r) => r.pitch)) + 1);
    const cs = new Map(cells(rows).map((c) => [c.pitch, c]));
    const W = 4, H = 90, NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${(hi - lo + 1) * W} ${H + 18}`);
    svg.setAttribute('class', 'heat'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Notes played from ${noteName(lo)} to ${noteName(hi)}. Bar height is how often, brightness is how hard, an amber dot marks frequent slips.`);
    for (let p = lo; p <= hi; p++) {
      const c = cs.get(p);
      const x = (p - lo) * W;
      const black = [1, 3, 6, 8, 10].includes(p % 12);
      const key = document.createElementNS(NS, 'rect');
      key.setAttribute('x', String(x + 0.3)); key.setAttribute('y', String(H + 2)); key.setAttribute('width', String(W - 0.6)); key.setAttribute('height', black ? '8' : '14'); key.setAttribute('class', black ? 'hk black' : 'hk');
      svg.append(key);
      if (!c) continue;
      const bh = Math.max(2, c.share * (H - 8));
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', String(x + 0.3)); r.setAttribute('y', String(H - bh)); r.setAttribute('width', String(W - 0.6)); r.setAttribute('height', String(bh));
      r.setAttribute('fill', 'var(--teal)'); r.setAttribute('opacity', String(0.35 + 0.65 * Math.min(1, (c.vel ?? 64) / 110)));
      svg.append(r);
      if (c.errRate >= 0.15 && c.onsets >= 5) { const d = document.createElementNS(NS, 'circle'); d.setAttribute('cx', String(x + W / 2)); d.setAttribute('cy', String(H - bh - 4)); d.setAttribute('r', '1.6'); d.setAttribute('fill', 'var(--amber)'); svg.append(d); }
    }
    const find = registerFindings(rows, app.settings.handSplit);
    body.replaceChildren(
      card([h('span', { class: 'lbl' }, `${noteName(lo)} to ${noteName(hi)}`), svg, h('p', { class: 'hint' }, 'Bar height: how often. Brightness: how hard. Amber dot: where you slip.')]),
      card([h('span', { class: 'lbl' }, 'What the teacher sees'), ...find.map((l) => h('p', {}, l))]),
    );
  });
  return () => { alive = false; };
}

// ---------- Compare any two takes ----------
const TROUBLE: Record<string, Trouble> = { knowledge: 'notes', coordination: 'time', reading: 'notes', attention: 'time', feel: 'feel' };
const metricRows = (a: Analysis) => [
  ['Timing', a.metrics.offAbs === null ? '—' : `${a.metrics.offAbs.toFixed(0)} ms off`],
  ['Average', a.metrics.offMean === null ? '—' : `${a.metrics.offMean > 0 ? '+' : ''}${a.metrics.offMean.toFixed(0)} ms`],
  ['Off the chord', String(a.metrics.wrongKeys.length)],
  ['Chord tones', a.metrics.chordToneShare === null ? '—' : `${Math.round(a.metrics.chordToneShare * 100)}%`],
  ['Loudness range', a.metrics.velRange === null ? '—' : String(Math.round(a.metrics.velRange))],
];
export function mountCompare(root: HTMLElement, arg: string | null): () => void {
  const body = h('div', { class: 'stack' });
  shell(root, 'Compare', 'Two takes, side by side', body);
  let alive = true;
  const [ida, idb] = (arg ?? '').split('/').map(decodeURIComponent);
  void (async () => {
    const load = async (id?: string) => { if (!id) return null; const t = await getTake(id); const a = await getAnalysis(id); return t && a ? { t, a } : null; };
    const [A, B] = await Promise.all([load(ida), load(idb)]);
    if (!alive) return;
    if (!A || !B) { body.replaceChildren(emptyState('Pick two analysed takes from the Takes list to compare them.', { label: 'Open Takes', onclick: () => { location.hash = '#/you/takes'; } })); return; }
    const col = ({ t, a }: typeof A) => h('div', { class: 'cmp-col' }, h('b', {}, fmtWhen(t.startedAt)), h('span', { class: 'hint' }, `${t.refId?.replace('chunk:', '') ?? 'free play'}${t.speedPct ? ` · ${Math.round(t.speedPct)}%` : ''}`),
      barsStrip(a.bars.map((b) => ({ n: b.bar, level: b.level, trouble: b.level === 0 ? 'ok' : (b.type ? TROUBLE[b.type] : 'feel') })))) ;
    const ra = metricRows(A.a), rb = metricRows(B.a);
    body.replaceChildren(
      h('div', { class: 'cmp' }, col(A), col(B)),
      card([h('table', { class: 'compare' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'First'), h('th', {}, 'Second'))),
        h('tbody', {}, ra.map((r, i) => h('tr', {}, h('th', { scope: 'row' }, r[0]), h('td', {}, r[1]), h('td', {}, rb[i][1])))))]),
    );
  })();
  return () => { alive = false; };
}

export { sparkline };
