// Library (B6.4): Pieces, Tunes, Lessons, Chunks, and the course map. Pieces and the scan
// button arrive with Stage 7; the screen says so plainly rather than showing a dead button.
import { CHUNKS, numerals } from '../core/chunks.ts';
import type { Route } from '../core/routes.ts';
import { h } from '../ui/dom.ts';
import { segmented } from '../ui/kit/controls.ts';
import { mountPieceSheet, mountPieces, mountScan, mountVerify } from './pieces.ts';
import { mountLessons } from './lesson.ts';
import { currentSet } from './today.ts';
import { mountWoodshed } from './woodshed.ts';

type Sub = 'pieces' | 'tunes' | 'lessons' | 'chunks' | 'decks';
const SEGS: { value: Sub; label: string }[] = [
  { value: 'pieces', label: 'Pieces' }, { value: 'tunes', label: 'Tunes' }, { value: 'lessons', label: 'Lessons' }, { value: 'chunks', label: 'Chunks' }, { value: 'decks', label: 'Decks' },
];

export function mountLibrary(root: HTMLElement, r: Route): () => void {
  // A lesson in progress, or the course map: full screens of their own.
  if (r.sub === 'lessons' && r.arg) return mountLessons(root, r.arg);
  if (r.sub === 'course') {
    const body = h('div', { class: 'course-body' });
    root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/library' }, '← Library'), body));
    return mountWoodshed(body);
  }
  if (r.sub === 'pieces' && r.arg === 'scan') return mountScan(root);
  if (r.sub === 'pieces' && r.arg === 'verify') return mountVerify(root);
  if (r.sub === 'pieces' && r.arg) return mountPieceSheet(root, r.arg);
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
    stop = mountPieces(body);
  } else if (sub === 'tunes') {
    void currentSet().then((s) => {
      if (!alive) return;
      body.replaceChildren(h('ul', { class: 'list' },
        h('li', {}, h('a', { class: 'row-card', href: '#/today' }, h('span', { class: 'grow' }, h('b', {}, s.tune?.title ?? 'No tune this week'), h('span', { class: 'tag' }, 'This week’s tune')))),
      ), h('p', { class: 'hint' }, 'More tunes join the shelf as you add them. Titles only: the app never stores a chart it did not read from your own score.'));
    });
  } else if (sub === 'decks') {
    body.append(h('ul', { class: 'list' },
      h('li', {}, h('a', { class: 'row-card', href: '#/play/deck' }, h('span', { class: 'grow' }, h('b', {}, 'Voicing deck'), h('span', { class: 'tag' }, 'Guide tones, shells and rootless voicings, with where each one lives')))),
      h('li', {}, h('a', { class: 'row-card', href: '#/play/hear' }, h('span', { class: 'grow' }, h('b', {}, 'Hear the function'), h('span', { class: 'tag' }, 'Name what a chord is doing in a key, by ear'))))));
  } else {
    body.append(
      h('a', { class: 'row-card', href: '#/library/course' }, h('span', { class: 'grow' }, h('b', {}, 'Course map'), h('span', { class: 'tag' }, 'Units, skills and drills'))),
      h('ul', { class: 'list' }, CHUNKS.map((c) => h('li', { class: 'row-card' },
        h('span', { class: 'grow' }, h('b', {}, c.name), h('span', { class: 'tag' }, numerals(c).join(' | ')))))));
  }
  return () => { alive = false; stop?.(); };
}
