// Library (B6.4): Pieces, Tunes, Lessons, Chunks, and the course map. Pieces and the scan
// button arrive with Stage 7; the screen says so plainly rather than showing a dead button.
import { CHUNKS, numerals } from '../core/chunks.ts';
import type { Route } from '../core/routes.ts';
import { h } from '../ui/dom.ts';
import { emptyState, segmented } from '../ui/kit/controls.ts';
import { mountLessons } from './lesson.ts';
import { currentSet } from './today.ts';
import { mountWoodshed } from './woodshed.ts';

type Sub = 'pieces' | 'tunes' | 'lessons' | 'chunks';
const SEGS: { value: Sub; label: string }[] = [
  { value: 'pieces', label: 'Pieces' }, { value: 'tunes', label: 'Tunes' }, { value: 'lessons', label: 'Lessons' }, { value: 'chunks', label: 'Chunks' },
];

export function mountLibrary(root: HTMLElement, r: Route): () => void {
  // A lesson in progress, or the course map: full screens of their own.
  if (r.sub === 'lessons' && r.arg) return mountLessons(root, r.arg);
  if (r.sub === 'course') {
    const body = h('div', { class: 'course-body' });
    root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/library' }, '← Library'), body));
    return mountWoodshed(body);
  }
  const sub = (r.sub as Sub | null) ?? 'chunks';
  const body = h('div', { class: 'lib-body' });
  root.append(h('div', { class: 'page' },
    h('header', {}, h('div', { class: 'eyebrow' }, 'Library'), h('h1', {}, 'Everything you can play')),
    segmented(SEGS, sub, (v) => { location.hash = `#/library/${v}`; }, 'Library section'),
    body));
  let alive = true;
  let stop: (() => void) | null = null;
  if (sub === 'lessons') stop = mountLessons(body, null);
  else if (sub === 'pieces') {
    body.append(emptyState('No pieces yet. Scanning a lead sheet and reading MusicXML arrive with Stage 7; pieces will live only on this phone.'));
  } else if (sub === 'tunes') {
    void currentSet().then((s) => {
      if (!alive) return;
      body.replaceChildren(h('ul', { class: 'list' },
        h('li', {}, h('a', { class: 'row-card', href: '#/today' }, h('span', { class: 'grow' }, h('b', {}, s.tune?.title ?? 'No tune this week'), h('span', { class: 'tag' }, 'This week’s tune')))),
      ), h('p', { class: 'hint' }, 'More tunes join the shelf as you add them. Titles only: the app never stores a chart it did not read from your own score.'));
    });
  } else {
    body.append(
      h('a', { class: 'row-card', href: '#/library/course' }, h('span', { class: 'grow' }, h('b', {}, 'Course map'), h('span', { class: 'tag' }, 'Units, skills and drills'))),
      h('ul', { class: 'list' }, CHUNKS.map((c) => h('li', { class: 'row-card' },
        h('span', { class: 'grow' }, h('b', {}, c.name), h('span', { class: 'tag' }, numerals(c).join(' | ')))))));
  }
  return () => { alive = false; stop?.(); };
}
