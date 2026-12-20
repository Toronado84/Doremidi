// Progress: key rings round the circle of fifths, the skill × key heat map,
// the unit ladder, and the last fortnight of practice. Every number here is
// read from stored sessions and mastery; nothing is estimated.
import { app } from '../app.ts';
import { COURSE } from '../core/course.ts';
import { dayOf, gate, get, type MasteryMap } from '../core/mastery.ts';
import { KEY_ORDER, type Key } from '../core/theory.ts';
import { listSessions, loadMastery, type SessionRecord } from '../store/woodshed.ts';
import { h } from '../ui/dom.ts';
import { keyLabel } from './woodshed.ts';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, a: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  return e;
};

export function mountProgress(root: HTMLElement): () => void {
  const body = h('div', { class: 'progress-page' });
  root.append(h('header', { class: 'page-head' }, h('div', { class: 'eyebrow' }, 'Progress'), h('h1', {}, 'Where the keys stand')), body);
  let alive = true;
  void Promise.all([loadMastery(), listSessions()]).then(([m, s]) => { if (alive) draw(body, m, s); });
  return () => { alive = false; };
}

function draw(body: HTMLElement, m: MasteryMap, sessions: SessionRecord[]) {
  const today = dayOf(new Date());
  const days = [...new Set(sessions.map((s) => s.date))];
  const unit = COURSE.find((u) => u.n === (app.settings.woodshedUnit ?? (COURSE.find((x) => !gate(x, m).passed) ?? COURSE[0]).n)) ?? COURSE[0];
  const week = sessions.filter((s) => (Date.parse(today) - Date.parse(s.date)) / 86400000 < 7).reduce((t, s) => t + s.playedMs, 0);

  body.replaceChildren(
    h('section', { class: 'card stats rise' },
      stat(String(days.filter((d) => (Date.parse(today) - Date.parse(d)) / 86400000 < 30).length), 'days practised this month'),
      stat(String(Math.round(week / 60000)), 'minutes this week'),
      stat(String(sessions.length), 'sessions')),
    h('section', { class: 'card rise' }, h('span', { class: 'lbl' }, `Key rings · Unit ${unit.n}`), rings(m, unit.skills.map((s) => s.id)),
      h('p', { class: 'hint' }, 'Each ring is a skill, inside to outside. Brighter means a higher box.')),
    h('section', { class: 'card rise' }, h('span', { class: 'lbl' }, 'Heat map · box by key'), heat(m)),
    h('section', { class: 'card rise' }, h('span', { class: 'lbl' }, 'Last 14 days'), fortnight(sessions, today)),
    h('section', { class: 'card rise' }, h('span', { class: 'lbl' }, 'Unit ladder'), ladder(m)),
  );
}

const stat = (v: string, l: string) => h('div', { class: 'stat' }, h('span', { class: 'v' }, v), h('span', { class: 'lbl' }, l));

/** Twelve keys round the cycle of fifths; one ring per skill, each arc lit by box. */
function rings(m: MasteryMap, skills: string[]): SVGSVGElement {
  const s = svg('svg', { viewBox: '-150 -150 300 300', class: 'rings', role: 'img', 'aria-label': 'Key rings' }) as SVGSVGElement;
  const fifths: Key[] = ['C', 'G', 'D', 'A', 'E', 'B', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
  const r0 = 40;
  const w = Math.min(14, 64 / Math.max(1, skills.length));
  fifths.forEach((k, i) => {
    const a0 = ((i - 0.5) / 12) * Math.PI * 2 - Math.PI / 2 + 0.03;
    const a1 = ((i + 0.5) / 12) * Math.PI * 2 - Math.PI / 2 - 0.03;
    skills.forEach((sk, j) => {
      const it = get(m, sk, k);
      const r = r0 + j * (w + 2) + w / 2;
      const p = svg('path', {
        d: `M${Math.cos(a0) * r} ${Math.sin(a0) * r} A${r} ${r} 0 0 1 ${Math.cos(a1) * r} ${Math.sin(a1) * r}`,
        class: `arc b${it.seen ? it.box : 0}`, 'stroke-width': w,
      });
      const t = svg('title', {});
      t.textContent = `${keyLabel(k)} · box ${it.seen ? it.box : '–'}`;
      p.append(t);
      s.append(p);
    });
    const ra = r0 + skills.length * (w + 2) + 14;
    const am = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const label = svg('text', { x: Math.cos(am) * ra, y: Math.sin(am) * ra + 4, 'text-anchor': 'middle', class: 'ring-key' });
    label.textContent = keyLabel(k);
    s.append(label);
  });
  return s;
}

function heat(m: MasteryMap): HTMLElement {
  return h('div', { class: 'heat' },
    h('div', { class: 'heat-row head' }, h('span', {}), KEY_ORDER.map((k) => h('span', { class: 'hk' }, keyLabel(k)))),
    COURSE.flatMap((u) => u.skills.map((s) =>
      h('div', { class: 'heat-row' },
        h('span', { class: 'hs' }, h('b', {}, `U${u.n}`), ` ${s.title}`),
        KEY_ORDER.map((k) => {
          const it = get(m, s.id, k);
          return h('span', { class: `hc b${it.seen ? it.box : 0}`, title: `${s.title} · ${keyLabel(k)} · box ${it.box}` }, it.seen ? String(it.box) : '');
        })))));
}

function fortnight(sessions: SessionRecord[], today: string): HTMLElement {
  const per = new Map<string, number>();
  for (const s of sessions) per.set(s.date, (per.get(s.date) ?? 0) + s.playedMs / 60000);
  const d = new Date(`${today}T12:00:00`);
  const cols: { day: string; min: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const x = new Date(d);
    x.setDate(d.getDate() - i);
    const k = dayOf(x);
    cols.push({ day: k, min: per.get(k) ?? 0 });
  }
  const max = Math.max(30, ...cols.map((c) => c.min));
  return h('div', { class: 'days' }, cols.map((c) =>
    h('div', { class: `day${c.day === today ? ' today' : ''}`, title: `${c.day} · ${Math.round(c.min)} min` },
      h('i', { style: `height:${(c.min / max) * 100}%` }),
      h('span', {}, c.day.slice(8)))));
}

function ladder(m: MasteryMap): HTMLElement {
  const rows = [
    ...COURSE.map((u) => ({ n: u.n, title: u.title, g: gate(u, m) })),
    ...[3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ n, title: 'Coming in a later stage', g: null })),
  ];
  return h('ol', { class: 'ladder' }, rows.map((r) =>
    h('li', { class: r.g ? (r.g.passed ? 'passed' : 'open') : 'locked' },
      h('span', { class: 'unit-n' }, String(r.n)),
      h('span', {}, r.title),
      h('span', { class: 'lbl' }, r.g ? `${r.g.done}/${r.g.total}` : ''))));
}
