// The whole score as one scrolling page (Part A): a touch picks a bar, a drag across picks a range, two handles
// adjust either end, a pinch zooms. It only ever changes the selection, never the piece.
import { dragSelect, moveHandle, single, type Sel } from '../core/selection.ts';
import type { Piece } from '../core/piece.ts';
import type { ScoreDraw } from './staff.ts';
import { h } from './dom.ts';

export interface ScoreView {
  el: HTMLElement;
  draw(): Promise<void>;
  isDrawn(): boolean;
  setSel(s: Sel | null): void;
  setPlaying(n: number | null): void;
  reveal(n: number): void;
  zoomBy(f: number): void;
  destroy(): void;
}

interface Opts {
  getSel(): Sel | null;
  onSel(s: Sel | null): void;
  /** Show the small amber dot on bars still marked "check". */
  flags(): boolean;
}

const MIN = 0.7, MAX = 2.4;

function scroller(el: HTMLElement): HTMLElement | Element {
  for (let n = el.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n; }
  return document.scrollingElement ?? document.documentElement;
}

export function scoreView(p: Piece, o: Opts): ScoreView {
  const inner = h('div', { class: 'score-inner' });
  const el = h('div', { class: 'score-host' }, inner);
  let scale = window.innerHeight < 500 ? 1.1 : 1.2;
  let d: ScoreDraw | null = null;
  let boxes = new Map<number, HTMLElement>();
  let startKnob: HTMLElement | null = null, endKnob: HTMLElement | null = null;
  let playing: number | null = null;
  let alive = true;
  const max = p.bars.length;

  const local = (e: { clientX: number; clientY: number }) => { const r = inner.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  /** The bar under a point, or the nearest one when the point falls between them. */
  const at = (x: number, y: number): number => {
    if (!d) return 1;
    let best = 1, bd = Infinity;
    for (const [n, r] of d.rects) {
      const dx = x < r.x ? r.x - x : x > r.x + r.w ? x - r.x - r.w : 0;
      const dy = y < r.y ? r.y - y : y > r.y + r.h ? y - r.y - r.h : 0;
      const dist = dx * dx + dy * dy * 4;
      if (dist < bd) { bd = dist; best = n; }
    }
    return best;
  };

  const paintSel = () => {
    const sel = o.getSel();
    boxes.forEach((b, n) => b.classList.toggle('sel', !!sel && n >= sel.from && n <= sel.to));
    if (!d || !startKnob || !endKnob) return;
    startKnob.hidden = endKnob.hidden = !sel;
    if (!sel) return;
    const a = d.rects.get(sel.from), z = d.rects.get(sel.to);
    if (!a || !z) return;
    startKnob.style.left = `${a.x}px`; startKnob.style.top = `${a.y}px`; startKnob.style.height = `${a.h}px`;
    endKnob.style.left = `${z.x + z.w}px`; endKnob.style.top = `${z.y}px`; endKnob.style.height = `${z.h}px`;
  };
  const paintPlaying = () => boxes.forEach((b, n) => b.classList.toggle('on', n === playing));

  const draw = async () => {
    const { drawScore } = await import('./staff.ts');
    if (!alive) return;
    const host = h('div', { class: 'score-svg' });
    inner.replaceChildren(host);
    d = await drawScore(host, p, { scale, width: Math.max(280, el.clientWidth) });
    inner.style.width = `${d.width}px`; inner.style.height = `${d.height}px`;
    boxes = new Map();
    const flags = o.flags();
    for (const [n, r] of d.rects) {
      const bar = p.bars[n - 1];
      const box = h('div', { class: 'scur', 'data-bar': String(n), style: `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px` });
      if (flags && bar.conf === 'check' && !bar.verified) box.append(h('i', { class: 'sflag', title: 'Claude was unsure of this bar', 'aria-hidden': 'true' }));
      boxes.set(n, box); inner.append(box);
    }
    startKnob = h('div', { class: 'shandle start', hidden: true }, h('i', { class: 'knob', 'data-end': 'start', 'aria-label': 'Drag to move the start of the selection' }));
    endKnob = h('div', { class: 'shandle end', hidden: true }, h('i', { class: 'knob', 'data-end': 'end', 'aria-label': 'Drag to move the end of the selection' }));
    inner.append(startKnob, endKnob);
    paintSel(); paintPlaying();
  };

  // ----- gestures -----
  const pts = new Map<number, { x: number; y: number }>();
  let gesture: { kind: 'bar' | 'handle'; id: number; anchor: number; end?: 'start' | 'end'; sx: number; sy: number; active: boolean } | null = null;
  let pinch: { d0: number; cx: number; cy: number; ratio: number } | null = null;
  let edge = 0, edgeY = 0;

  const autoscroll = () => {
    cancelAnimationFrame(edge); edge = 0;
    if (!gesture?.active) return;
    const vh = window.innerHeight;
    const dy = edgeY < 90 ? -12 : edgeY > vh - 260 ? 12 : 0;
    if (dy) scroller(el).scrollBy(0, dy);
    edge = requestAnimationFrame(autoscroll);
  };
  const update = (e: PointerEvent) => {
    if (!gesture || !d) return;
    const pt = local(e);
    const n = at(pt.x, pt.y);
    edgeY = e.clientY;
    const cur = o.getSel();
    if (gesture.kind === 'handle' && cur && gesture.end) o.onSel(moveHandle(cur, gesture.end, n, max));
    else o.onSel(dragSelect(gesture.anchor, n, max));
    paintSel();
  };
  const endGesture = () => { gesture = null; cancelAnimationFrame(edge); edge = 0; };

  const down = (e: PointerEvent) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ratio: 1 };
      endGesture();
      return;
    }
    if (pts.size > 2) return;
    const t = e.target as HTMLElement;
    const pt = local(e);
    if (t.classList.contains('knob')) {
      gesture = { kind: 'handle', id: e.pointerId, anchor: 0, end: t.dataset.end as 'start' | 'end', sx: e.clientX, sy: e.clientY, active: true };
      try { inner.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
      e.preventDefault(); autoscroll();
    } else if (d) {
      gesture = { kind: 'bar', id: e.pointerId, anchor: at(pt.x, pt.y), sx: e.clientX, sy: e.clientY, active: false };
    }
  };
  const move = (e: PointerEvent) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      pinch.ratio = Math.max(MIN / scale, Math.min(MAX / scale, (Math.hypot(a.x - b.x, a.y - b.y) || 1) / pinch.d0));
      const r = inner.getBoundingClientRect();
      inner.style.transformOrigin = `${pinch.cx - r.left}px ${pinch.cy - r.top}px`;
      inner.style.transform = `scale(${pinch.ratio})`;
      e.preventDefault();
      return;
    }
    if (!gesture || gesture.id !== e.pointerId) return;
    if (!gesture.active) {
      const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
      if (e.pointerType === 'mouse' ? Math.hypot(dx, dy) > 6 : Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        gesture.active = true;
        try { inner.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        autoscroll();
      } else return;
    }
    e.preventDefault();
    update(e);
  };
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pinch) {
      if (pts.size < 2) { const f = pinch.ratio, cy = pinch.cy; pinch = null; inner.style.transform = ''; inner.style.transformOrigin = ''; if (Math.abs(f - 1) > 0.03) void rezoom(scale * f, cy); }
      return;
    }
    if (gesture && gesture.id === e.pointerId) {
      if (!gesture.active && gesture.kind === 'bar' && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) < 10) { o.onSel(single(gesture.anchor, max)); paintSel(); }
      endGesture();
    }
  };
  const cancel = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size < 2 && pinch) { pinch = null; inner.style.transform = ''; } if (gesture?.id === e.pointerId) endGesture(); };

  inner.addEventListener('pointerdown', down);
  inner.addEventListener('pointermove', move);
  inner.addEventListener('pointerup', up);
  inner.addEventListener('pointercancel', cancel);

  /** Redraw at a new size and keep whatever was at the pinch point where it was. */
  const rezoom = async (next: number, focusY?: number) => {
    const sc = scroller(el);
    const vy = focusY ?? window.innerHeight / 2;
    const before = d ? at(0, vy - inner.getBoundingClientRect().top) : 1;
    const r0 = d?.rects.get(before);
    const off = r0 ? inner.getBoundingClientRect().top + r0.y - vy : 0;
    scale = Math.max(MIN, Math.min(MAX, next));
    await draw();
    const r1 = d?.rects.get(before);
    if (r1) sc.scrollBy(0, inner.getBoundingClientRect().top + r1.y - vy - off);
  };
  let rt = 0;
  const onResize = () => { clearTimeout(rt); rt = window.setTimeout(() => { if (d) void rezoom(scale); }, 250); };
  window.addEventListener('resize', onResize);

  return {
    el,
    draw,
    isDrawn: () => !!d,
    setSel: () => paintSel(),
    setPlaying: (n) => { playing = n; paintPlaying(); },
    reveal: (n) => { boxes.get(n)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
    zoomBy: (f) => { void rezoom(scale * f); },
    destroy: () => { alive = false; window.removeEventListener('resize', onResize); clearTimeout(rt); cancelAnimationFrame(edge); },
  };
}
