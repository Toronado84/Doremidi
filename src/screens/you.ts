// You (B6.6): what the teacher knows about you. Stage 4 builds the skeleton: the bento,
// Skills (the existing progress screens), and Takes. The rest say what will fill them.
import { trendArrow } from '../core/teacher/tendencies.ts';
import { dayOf } from '../core/mastery.ts';
import type { Route } from '../core/routes.ts';
import { listSessions } from '../store/woodshed.ts';
import { listTakes } from '../store/takes.ts';
import { h } from '../ui/dom.ts';
import { card } from '../ui/kit/controls.ts';
import { mountProgress } from './progress.ts';
import { mountTakes } from './takes.ts';
import { mountCalendar, mountCompare, mountGoals, mountLearning, mountNotebook, mountNotes, mountTendencies } from './student.ts';
import { activeGoal, listNotebook, listTendencies } from '../store/student.ts';
import { currentMilestone } from '../core/student.ts';

export function mountYou(root: HTMLElement, r: Route): () => void {
  if (r.sub === 'skills') {
    const body = h('div', {});
    root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/you' }, '← You'), body));
    return mountProgress(body);
  }
  if (r.sub === 'takes') return mountTakes(root);
  switch (r.sub) {
    case 'tendencies': return mountTendencies(root);
    case 'goals': return mountGoals(root);
    case 'notebook': return mountNotebook(root);
    case 'learning': return mountLearning(root);
    case 'calendar': return mountCalendar(root);
    case 'notes': return mountNotes(root);
    case 'compare': return mountCompare(root, r.arg);
  }
  const grid = h('div', { class: 'bento' });
  root.append(h('div', { class: 'page' }, h('header', {}, h('div', { class: 'eyebrow' }, 'You'), h('h1', {}, 'What the teacher knows')), grid));
  let alive = true;
  void Promise.all([listTakes(), listSessions(), listTendencies(), activeGoal(), listNotebook()]).then(([takes, sessions, tendencies, goal, notes]) => {
    if (!alive) return;
    const today = dayOf(new Date());
    const month = today.slice(0, 7);
    const days = new Set(sessions.map((s) => s.date).filter((d) => d.startsWith(month)));
    const last = takes[0];
    const open = tendencies.filter((t) => t.status !== 'resolved').sort((a, b) => b.n - a.n).slice(0, 3);
    grid.replaceChildren(
      card([h('span', { class: 'lbl' }, 'Now'), ...(open.length ? open.map((t) => h('p', {}, `${trendArrow(t)} ${t.text} · ${t.n} takes · ${t.confidence}`)) : [h('p', {}, 'No tendencies yet. Nothing is claimed from fewer than three takes.')])], { span: 2, href: '#/you/tendencies', label: 'Tendencies' }),
      card([h('span', { class: 'lbl' }, 'Skills'), h('p', {}, 'Key rings, the heat map and the unit ladder.')], { href: '#/you/skills', label: 'Skills' }),
      card([h('span', { class: 'lbl' }, 'Takes'), h('div', { class: 'big' }, String(takes.length), h('small', {}, takes.length === 1 ? ' take' : ' takes')),
        h('p', {}, last ? `Last: ${new Date(last.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'None yet.')], { href: '#/you/takes', label: 'Takes' }),
      card([h('span', { class: 'lbl' }, 'Goals'), h('p', {}, goal ? `${goal.text}${currentMilestone(goal) ? ` · now: ${currentMilestone(goal)!.text}` : ''}` : 'None set.')], { href: '#/you/goals', label: 'Goals' }),
      card([h('span', { class: 'lbl' }, 'Notebook'), h('p', {}, notes[0] ? notes[0].title : 'Empty.')], { href: '#/you/notebook', label: 'Notebook' }),
      card([h('span', { class: 'lbl' }, 'Learning'), h('p', {}, 'What works for you, hedged.')], { href: '#/you/learning', label: 'Learning' }),
      card([h('span', { class: 'lbl' }, 'Every note'), h('p', {}, 'Where you play, how hard, where you slip.')], { href: '#/you/notes', label: 'Every note' }),
      card([h('span', { class: 'lbl' }, 'This month'), h('div', { class: 'big' }, String(days.size), h('small', {}, days.size === 1 ? ' day' : ' days')),
        h('p', {}, 'Days you played. No streaks.')], { span: 2, href: '#/you/calendar', label: 'Calendar' }),
    );
  });
  return () => { alive = false; };
}
