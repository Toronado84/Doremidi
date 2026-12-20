// The shell (Master Spec B3): four destinations, one drawer, one Teacher panel, Focus mode.
// Bottom bar in compact portrait, a rail that is hidden by default in compact landscape,
// and a collapsed rail with a docked panel from 600 px up.
import { app } from '../app.ts';
import { DESTINATIONS, layoutOf, type Destination, type Layout } from '../core/routes.ts';
import { h } from '../ui/dom.ts';
import { icon, type IconName } from '../ui/icons.ts';
import { haptic } from '../ui/kit/haptics.ts';
import { overlays } from './overlays.ts';
import { mountTeacherPanel, type PanelLevel } from './teacher.ts';

export const DEST_META: Record<Destination, { label: string; icon: IconName; href: string }> = {
  today: { label: 'Today', icon: 'today', href: '#/today' },
  play: { label: 'Play', icon: 'play', href: '#/play' },
  library: { label: 'Library', icon: 'library', href: '#/library' },
  you: { label: 'You', icon: 'you', href: '#/you' },
};

export type RailState = 'hidden' | 'collapsed' | 'expanded';
export interface DrawerLink { id: string; label: string; icon: IconName; href?: string; run?: () => void }

export interface Shell {
  main: HTMLElement;
  setRoute(dest: Destination, title: string): void;
  layout(): Layout;
  /** Keep chrome visible while something needs it (a count-in). Returns the release. */
  holdChrome(reason: string): () => void;
  /** A take is recording: chrome may hide, the dock stays. */
  setRecording(on: boolean): void;
  openDrawer(): void;
  closeDrawer(): void;
  openPanel(level?: PanelLevel): void;
}

const KEY = (l: Layout) => `se.rail.${l}`;
const RAIL_W = 280;
const FOCUS_MS = 3000;

export function buildShell(links: DrawerLink[]): Shell {
  const main = h('main', { id: 'main', tabindex: -1 });
  let layout: Layout = layoutOf(innerWidth, innerHeight);
  let railState: RailState = 'hidden';
  let railHandle: ReturnType<typeof overlays.push> | null = null;

  // ---------- top bar ----------
  const menuBtn = h('button', { type: 'button', class: 'btn icon quiet menu-btn', 'aria-label': 'Menu', 'aria-expanded': 'false', onclick: () => toggleRail() }, icon('menu'));
  const title = h('span', { class: 'top-title' }, 'Today');
  const teacherBtn = h('button', { type: 'button', class: 'btn icon quiet teacher-btn', 'aria-label': 'Teacher', onclick: () => api.openPanel('half') }, icon('teacher'));
  const topbar = h('header', { class: 'topbar-shell' }, menuBtn, title, h('span', { class: 'spacer' }), teacherBtn);

  // ---------- bottom bar ----------
  const bottom = h('nav', { class: 'bottombar', 'aria-label': 'Screens' },
    DESTINATIONS.map((d) => h('a', { href: DEST_META[d].href, 'data-dest': d, class: 'bb-item' },
      h('span', { class: 'bb-pill' }, icon(DEST_META[d].icon)), h('span', { class: 'bb-label' }, DEST_META[d].label))));
  bottom.addEventListener('click', () => haptic(8));

  // ---------- rail / drawer (one component, three states) ----------
  const destItems = DESTINATIONS.map((d) => h('a', { href: DEST_META[d].href, 'data-dest': d, class: 'rail-item rail-dest', title: DEST_META[d].label },
    icon(DEST_META[d].icon), h('span', {}, DEST_META[d].label)));
  const linkItems = links.map((l) => {
    const el = h(l.href ? 'a' : 'button', { class: 'rail-item rail-link', title: l.label, 'data-link': l.id, ...(l.href ? { href: l.href } : { type: 'button' }) },
      icon(l.icon), h('span', {}, l.label)) as HTMLElement;
    el.addEventListener('click', (e) => {
      // Close the drawer first, then go, so the history stays tidy (B3.6).
      e.preventDefault();
      const go = () => { if (l.href) location.hash = l.href; l.run?.(); };
      if (layout === 'medium' && railState === 'collapsed') go();
      else overlays.closeAllThen(() => { setRail(layout === 'medium' ? 'collapsed' : 'hidden', false); go(); });
    });
    return el;
  });
  const version = h('div', { class: 'rail-version' }, h('span', { class: 'mono' }, `Second Ear · ${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`));
  const rail = h('aside', { class: 'rail', id: 'rail', 'aria-label': 'Menu', 'data-state': 'hidden' },
    h('div', { class: 'brand' }, h('b', {}, '2nd'), h('span', {}, 'Ear')),
    h('div', { class: 'rail-group dests' }, destItems),
    h('div', { class: 'rail-group links' }, linkItems),
    h('span', { class: 'spacer' }), version);
  const railScrim = h('div', { class: 'scrim rail-scrim', 'aria-hidden': 'true' });
  railScrim.addEventListener('click', () => { if (railState === 'expanded') overlays.closeTop(); });
  const leftHandle = h('div', { class: 'edge-handle left', 'aria-hidden': 'true' }, h('i'));
  const rightHandle = h('div', { class: 'edge-handle right', 'aria-hidden': 'true' }, h('i'));

  const panel = mountTeacherPanel({ layout: () => layout });

  const shellCol = h('div', { class: 'shell-col' }, topbar, main, bottom);
  const root = h('div', { id: 'shell' }, rail, railScrim, shellCol, panel.scrim, panel.el, leftHandle, rightHandle);
  document.body.append(root);

  // ---------- layout ----------
  const defaultRail = (l: Layout): RailState => (l === 'medium' ? 'collapsed' : 'hidden');
  function applyLayout() {
    const next = layoutOf(innerWidth, innerHeight);
    const changed = next !== layout;
    layout = next;
    document.documentElement.dataset.layout = layout;
    if (changed || !rail.dataset.state || rail.dataset.state === 'hidden') {
      let s = defaultRail(layout);
      if (layout === 'medium') { const saved = localStorage.getItem(KEY(layout)); if (saved === 'collapsed' || saved === 'expanded') s = saved; }
      if (changed) { railHandle?.release(); railHandle = null; panel.close(true); }
      setRail(s === 'expanded' ? 'collapsed' : s, false);
    }
    document.body.classList.toggle('panel-docked', layout === 'medium' && panel.isOpen());
    panel.relayout();
  }

  function setRail(state: RailState, remember = true) {
    railState = state;
    rail.dataset.state = state;
    rail.style.transform = '';
    railScrim.style.opacity = '';
    document.documentElement.dataset.rail = state;
    menuBtn.setAttribute('aria-expanded', String(state === 'expanded'));
    rail.toggleAttribute('inert', state === 'hidden');
    if (remember && layout === 'medium') localStorage.setItem(KEY(layout), state);
  }

  function openDrawer() {
    if (railState === 'expanded') return;
    setRail('expanded', false);
    railHandle = overlays.push(() => { setRail(defaultRail(layout), false); railHandle = null; menuBtn.focus(); });
    (rail.querySelector('a, button') as HTMLElement | null)?.focus();
  }
  function closeDrawer() {
    if (railState !== 'expanded') return;
    if (railHandle) { const hnd = railHandle; railHandle = null; hnd.release(); }
    setRail(defaultRail(layout), false);
    menuBtn.focus();
  }
  function toggleRail() {
    if (railState === 'expanded') closeDrawer();
    else openDrawer();
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && railState === 'expanded') { e.preventDefault(); closeDrawer(); } });

  // ---------- swipe in from the edge: the 28 px handle, or 24-48 px in ----------
  // Android's back gesture owns the true edge, so a swipe starts a little way in.
  let drag: { side: 'left' | 'right'; x0: number; y0: number; t0: number; on: boolean; last: number } | null = null;
  const EDGE_MIN = 24, EDGE_MAX = 48;
  const canDrag = (side: 'left' | 'right') => (side === 'left' ? layout !== 'medium' : layout !== 'compact-portrait' ? true : false) && !document.body.classList.contains('has-sheet');
  function dragMove(x: number) {
    if (!drag) return;
    const dx = drag.side === 'left' ? x - drag.x0 : drag.x0 - x;
    drag.last = dx;
    if (drag.side === 'left') {
      const p = Math.min(1, Math.max(0, dx / RAIL_W));
      rail.dataset.dragging = '1';
      rail.style.transform = `translateX(${-RAIL_W * (1 - p)}px)`;
      railScrim.style.opacity = String(p);
      railScrim.style.pointerEvents = 'none';
      railScrim.hidden = false;
    } else {
      panel.dragSide(dx);
    }
  }
  function dragEnd(x: number) {
    if (!drag?.on) { drag = null; return; }
    const d = drag; drag = null;
    const dt = Math.max(1, performance.now() - d.t0);
    const dx = d.side === 'left' ? x - d.x0 : d.x0 - x;
    const fast = dx / dt > 0.5;
    delete rail.dataset.dragging;
    railScrim.style.pointerEvents = '';
    if (d.side === 'left') {
      rail.style.transform = ''; railScrim.style.opacity = '';
      if (dx / RAIL_W > 0.4 || fast) openDrawer(); else setRail(defaultRail(layout), false);
    } else panel.dragSideEnd(dx, fast);
  }
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1 || !canDrag('left') && !canDrag('right')) return;
    const t = e.touches[0];
    const fromLeft = t.clientX >= EDGE_MIN && t.clientX <= EDGE_MAX;
    const fromRight = innerWidth - t.clientX >= EDGE_MIN && innerWidth - t.clientX <= EDGE_MAX;
    const side = fromLeft && canDrag('left') && railState !== 'expanded' ? 'left' : fromRight && canDrag('right') && !panel.isOpen() ? 'right' : null;
    drag = side ? { side, x0: t.clientX, y0: t.clientY, t0: performance.now(), on: false, last: 0 } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (!drag) return;
    const t = e.touches[0];
    const dx = drag.side === 'left' ? t.clientX - drag.x0 : drag.x0 - t.clientX;
    if (!drag.on) {
      if (Math.abs(t.clientY - drag.y0) > Math.abs(dx) * 0.7 && Math.abs(t.clientY - drag.y0) > 8) { drag = null; return; }
      if (dx > 10) drag.on = true; else return;
    }
    e.preventDefault();
    dragMove(t.clientX);
  };
  const onTouchEnd = (e: TouchEvent) => dragEnd(e.changedTouches[0]?.clientX ?? 0);
  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd);
  document.addEventListener('touchcancel', () => { if (drag?.on) dragEnd(drag.side === 'left' ? drag.x0 : drag.x0); drag = null; });
  // The handle: pointer events, so a mouse works too.
  const handleDrag = (el: HTMLElement, side: 'left' | 'right') => {
    el.addEventListener('pointerdown', (e) => {
      if (!canDrag(side)) return;
      el.setPointerCapture(e.pointerId);
      drag = { side, x0: e.clientX, y0: e.clientY, t0: performance.now(), on: false, last: 0 };
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || drag.side !== side) return;
      const dx = side === 'left' ? e.clientX - drag.x0 : drag.x0 - e.clientX;
      if (!drag.on && Math.abs(dx) > 6) drag.on = true;
      if (drag.on) dragMove(e.clientX);
    });
    el.addEventListener('pointerup', (e) => {
      if (drag && !drag.on) { drag = null; side === 'left' ? openDrawer() : api.openPanel('half'); return; } // a tap opens it too
      dragEnd(e.clientX);
    });
    el.addEventListener('pointercancel', () => { drag = null; });
  };
  handleDrag(leftHandle, 'left');
  handleDrag(rightHandle, 'right');

  // ---------- Focus mode (B3.5) ----------
  const holds = new Set<string>();
  let recording = false;
  let focusTimer = 0;
  const focusApplies = () => {
    const s = app.settings;
    if (!s || !s.focusMode || s.lowStimulation) return false;
    return document.body.dataset.route === 'play' || !!document.body.dataset.session || recording;
  };
  function reveal() {
    document.body.classList.remove('focus');
    clearTimeout(focusTimer);
    if (focusApplies()) focusTimer = window.setTimeout(hide, FOCUS_MS);
  }
  function hide() {
    // Never during a count-in; and never while a sheet, the drawer or the panel is open.
    if (holds.size || !focusApplies() || railState === 'expanded' || panel.isOpen() || document.body.classList.contains('has-sheet')) { reveal(); return; }
    document.body.classList.add('focus');
  }
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'touchstart'] as const) document.addEventListener(ev, () => { if (document.body.classList.contains('focus') || focusTimer) reveal(); else if (focusApplies()) reveal(); }, { capture: true, passive: true });
  // Edge handles at the top and bottom bring the chrome back.
  for (const side of ['top', 'bottom'] as const) {
    const eh = h('button', { type: 'button', class: `edge-handle ${side}`, 'aria-label': 'Show controls', tabindex: -1, onclick: reveal }, h('i'));
    root.append(eh);
  }

  const api: Shell = {
    main,
    setRoute(dest, t) {
      title.textContent = t;
      bottom.querySelectorAll('a').forEach((a) => (a.dataset.dest === dest ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
      rail.querySelectorAll('.rail-dest').forEach((a) => ((a as HTMLElement).dataset.dest === dest ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
      document.body.dataset.dest = dest;
      reveal();
    },
    layout: () => layout,
    holdChrome(reason) {
      holds.add(reason);
      document.body.classList.remove('focus');
      return () => { holds.delete(reason); reveal(); };
    },
    setRecording(on) { recording = on; document.body.classList.toggle('recording', on); reveal(); },
    openDrawer, closeDrawer,
    openPanel: (level = 'half') => { panel.open(level); document.body.classList.toggle('panel-docked', layout === 'medium'); },
  };

  panel.onClosed(() => document.body.classList.remove('panel-docked'));
  addEventListener('resize', applyLayout);
  addEventListener('orientationchange', applyLayout);
  applyLayout();
  app.onSettings(() => { document.documentElement.classList.toggle('lowstim', app.settings.lowStimulation); reveal(); });
  document.documentElement.classList.toggle('lowstim', app.settings.lowStimulation);
  return api;
}
