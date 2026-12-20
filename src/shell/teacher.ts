// The Teacher panel (B3.4): never a destination, always over the current screen.
// Three detents: peek 96 px, half 55%, full 92%. On landscape and wide screens it slides in
// from the right at 360 px and the same three levels are chosen with a segmented control.
// Stage 4 builds the panel empty: the debrief arrives with Stage 5.
import type { Layout } from '../core/routes.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { button, emptyState, segmented } from '../ui/kit/controls.ts';
import { openAsk } from '../ui/ask.ts';
import { overlays } from './overlays.ts';

export type PanelLevel = 'peek' | 'half' | 'full';
export const PEEK_PX = 96;
const HEIGHTS: Record<PanelLevel, (vh: number) => number> = { peek: () => PEEK_PX, half: (vh) => Math.round(vh * 0.55), full: (vh) => Math.round(vh * 0.92) };

export interface TeacherPanel {
  el: HTMLElement;
  scrim: HTMLElement;
  isOpen(): boolean;
  open(level: PanelLevel): void;
  close(silent?: boolean): void;
  relayout(): void;
  dragSide(dx: number): void;
  dragSideEnd(dx: number, fast: boolean): void;
  onClosed(fn: () => void): void;
}

export function mountTeacherPanel(o: { layout: () => Layout }): TeacherPanel {
  let level: PanelLevel = 'half';
  let open = false;
  let entry: ReturnType<typeof overlays.push> | null = null;
  const closedFns: (() => void)[] = [];

  const grab = h('div', { class: 'tp-grab', role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Drag to resize the teacher panel', tabindex: 0 }, h('i'));
  const closeBtn = h('button', { type: 'button', class: 'btn icon quiet', 'aria-label': 'Close teacher panel', onclick: () => close() }, icon('close'));
  const peekLine = h('p', { class: 'tp-peek' }, 'Nothing to say yet. Play a take and I will listen.');
  const seg = segmented<PanelLevel>([{ value: 'peek', label: 'Line' }, { value: 'half', label: 'Debrief' }, { value: 'full', label: 'Notebook' }], level, (v) => setLevel(v), 'Teacher panel view');
  seg.classList.add('tp-seg');
  const debrief = h('section', { class: 'tp-section tp-debrief' },
    h('div', { class: 'eyebrow' }, 'Debrief'),
    emptyState('No takes analysed yet. After a take, the Win, the one Fix and a Try will sit here.'));
  const notebook = h('section', { class: 'tp-section tp-full' },
    h('div', { class: 'eyebrow' }, 'Notebook'), h('p', { class: 'hint' }, 'Dated notes from the teacher will collect here.'),
    h('div', { class: 'eyebrow' }, 'History'), h('p', { class: 'hint' }, 'Earlier debriefs will be listed here.'),
    h('div', { class: 'eyebrow' }, 'Ask'),
    h('div', { class: 'row' }, button('Ask Second Ears', { kind: 'secondary', icon: 'share', onclick: () => openAsk() })));
  const body = h('div', { class: 'tp-body' }, peekLine, debrief, notebook);
  const el = h('aside', { class: 'tpanel', role: 'complementary', 'aria-label': 'Teacher', 'data-level': 'half', 'data-open': '0', inert: true },
    grab, h('header', { class: 'tp-head' }, h('b', {}, 'Teacher'), seg, closeBtn), body);
  const scrim = h('div', { class: 'scrim tp-scrim', 'aria-hidden': 'true' });
  scrim.addEventListener('click', () => close());

  const vh = () => innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0);

  function paint() {
    el.dataset.level = level;
    el.dataset.open = open ? '1' : '0';
    el.toggleAttribute('inert', !open);
    if (o.layout() === 'compact-portrait') el.style.height = open ? `${HEIGHTS[level](vh())}px` : '0px';
    else el.style.height = '';
    scrim.dataset.on = open && o.layout() !== 'medium' && level !== 'peek' ? '1' : '0';
    seg.querySelector(`[data-v="${level}"]`)?.dispatchEvent(new Event('noop'));
    seg.style.setProperty('--i', String(['peek', 'half', 'full'].indexOf(level)));
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === level)));
  }
  function setLevel(l: PanelLevel) { level = l; paint(); }
  function doOpen(l: PanelLevel) {
    level = l;
    if (!open) {
      open = true;
      entry = overlays.push(() => { open = false; entry = null; paint(); closedFns.forEach((f) => f()); });
    }
    paint();
  }
  function close(silent = false) {
    if (!open) return;
    const e = entry; entry = null;
    open = false;
    if (e) e.release();
    paint();
    if (!silent) closedFns.forEach((f) => f());
  }

  // Drag the grab handle between detents, or down to close.
  let y0 = 0, h0 = 0, dragging = false;
  grab.addEventListener('pointerdown', (e) => {
    if (o.layout() !== 'compact-portrait') return;
    dragging = true; y0 = e.clientY; h0 = el.getBoundingClientRect().height;
    grab.setPointerCapture(e.pointerId); el.style.transition = 'none';
  });
  grab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    el.style.height = `${Math.max(0, Math.min(vh() * 0.92, h0 + (y0 - e.clientY)))}px`;
  });
  const endDrag = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false; el.style.transition = '';
    const cur = el.getBoundingClientRect().height;
    const flick = (y0 - e.clientY) / 4; // a small bias toward the direction of travel
    const target = cur + flick;
    const stops: [PanelLevel | 'closed', number][] = [['closed', 0], ['peek', PEEK_PX], ['half', HEIGHTS.half(vh())], ['full', HEIGHTS.full(vh())]];
    const best = stops.reduce((a, b) => (Math.abs(b[1] - target) < Math.abs(a[1] - target) ? b : a));
    if (best[0] === 'closed') close(); else { level = best[0]; paint(); }
  };
  grab.addEventListener('pointerup', endDrag);
  grab.addEventListener('pointercancel', endDrag);
  grab.addEventListener('keydown', (e) => {
    const order: PanelLevel[] = ['peek', 'half', 'full'];
    const i = order.indexOf(level);
    if (e.key === 'ArrowUp' && i < 2) { level = order[i + 1]; paint(); }
    if (e.key === 'ArrowDown') { if (i > 0) { level = order[i - 1]; paint(); } else close(); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); close(); } });

  // Swipe in from the right edge (landscape and wide): the panel follows the finger.
  const PW = 360;
  return {
    el, scrim,
    isOpen: () => open,
    open: doOpen,
    close,
    relayout: paint,
    dragSide(dx) {
      if (!open) {
        el.style.transition = 'none';
        el.style.transform = `translateX(${PW - Math.min(PW, Math.max(0, dx))}px)`;
        el.dataset.open = '1';
      }
    },
    dragSideEnd(dx, fast) {
      el.style.transition = ''; el.style.transform = '';
      if (dx / PW > 0.4 || fast) doOpen('half'); else { el.dataset.open = open ? '1' : '0'; }
    },
    onClosed(fn) { closedFns.push(fn); },
  };
}
