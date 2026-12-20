// You (B6.6): what the teacher knows about you. Stage 4 builds the skeleton: the bento,
// Skills (the existing progress screens), and Takes. The rest say what will fill them.
import { dayOf } from '../core/mastery.ts';
import type { Route } from '../core/routes.ts';
import { listSessions } from '../store/woodshed.ts';
import { listTakes } from '../store/takes.ts';
import { h } from '../ui/dom.ts';
import { card, emptyState } from '../ui/kit/controls.ts';
import { mountProgress } from './progress.ts';
import { mountTakes } from './takes.ts';

const EMPTY: Record<string, { title: string; line: string }> = {
  tendencies: { title: 'Tendencies', line: 'Play a few takes and the teacher will start noticing patterns. Nothing is claimed from fewer than three.' },
  goals: { title: 'Goals', line: 'One or two goals, with milestones. They arrive with the student model.' },
  notebook: { title: 'Notebook', line: 'Play a take and the teacher will start a notebook.' },
};

export function mountYou(root: HTMLElement, r: Route): () => void {
  if (r.sub === 'skills') {
    const body = h('div', {});
    root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/you' }, '← You'), body));
    return mountProgress(body);
  }
  if (r.sub === 'takes') return mountTakes(root);
  if (r.sub && EMPTY[r.sub]) {
    const e = EMPTY[r.sub];
    root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/you' }, '← You'), h('h1', {}, e.title), emptyState(e.line)));
    return () => {};
  }
  const grid = h('div', { class: 'bento' });
  root.append(h('div', { class: 'page' }, h('header', {}, h('div', { class: 'eyebrow' }, 'You'), h('h1', {}, 'What the teacher knows')), grid));
  let alive = true;
  void Promise.all([listTakes(), listSessions()]).then(([takes, sessions]) => {
    if (!alive) return;
    const today = dayOf(new Date());
    const month = today.slice(0, 7);
    const days = new Set(sessions.map((s) => s.date).filter((d) => d.startsWith(month)));
    const last = takes[0];
    grid.replaceChildren(
      card([h('span', { class: 'lbl' }, 'Now'), h('p', {}, 'No tendencies yet. Nothing is claimed from fewer than three takes.')], { span: 2, href: '#/you/tendencies', label: 'Tendencies' }),
      card([h('span', { class: 'lbl' }, 'Skills'), h('p', {}, 'Key rings, the heat map and the unit ladder.')], { href: '#/you/skills', label: 'Skills' }),
      card([h('span', { class: 'lbl' }, 'Takes'), h('div', { class: 'big' }, String(takes.length), h('small', {}, takes.length === 1 ? ' take' : ' takes')),
        h('p', {}, last ? `Last: ${new Date(last.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'None yet.')], { href: '#/you/takes', label: 'Takes' }),
      card([h('span', { class: 'lbl' }, 'Goals'), h('p', {}, 'None set.')], { href: '#/you/goals', label: 'Goals' }),
      card([h('span', { class: 'lbl' }, 'Notebook'), h('p', {}, 'Empty.')], { href: '#/you/notebook', label: 'Notebook' }),
      card([h('span', { class: 'lbl' }, 'This month'), h('div', { class: 'big' }, String(days.size), h('small', {}, days.size === 1 ? ' day' : ' days')),
        h('p', {}, 'Days you played. No streaks.')], { span: 2 }),
    );
  });
  return () => { alive = false; };
}
