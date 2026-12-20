// Buttons, chips, the segmented control, the toggle and the small data components (B5).
// Class names match the CSS in styles/kit.css. Everything tappable is 56 px or more.
import { h } from '../dom.ts';
import { icon, type IconName } from '../icons.ts';

export type ButtonKind = 'primary' | 'secondary' | 'quiet' | 'focus' | 'icon' | 'record';

export interface ButtonOpts {
  kind?: ButtonKind;
  icon?: IconName;
  /** aria-label, needed for icon-only buttons. */
  label?: string;
  disabled?: boolean;
  /** 0-1 shows a thin progress bar inside the button and keeps its width. */
  loading?: number | null;
  onclick?: (e: MouseEvent) => void;
  class?: string;
  /** For a destructive action: Secondary with Amber text (never red). */
  destructive?: boolean;
}

export function button(text: string, o: ButtonOpts = {}): HTMLButtonElement {
  const kind = o.kind ?? 'secondary';
  const b = h('button', {
    type: 'button',
    class: `btn ${kind}${o.destructive ? ' destructive' : ''}${o.class ? ` ${o.class}` : ''}`,
    'aria-label': o.label ?? (kind === 'icon' || kind === 'record' ? text : undefined),
    disabled: o.disabled,
    onclick: o.onclick as EventListener | undefined,
  }, o.icon ? icon(o.icon) : null, kind === 'icon' || kind === 'record' ? null : h('span', {}, text));
  if (o.loading !== undefined && o.loading !== null) {
    b.classList.add('loading');
    b.append(h('i', { class: 'btn-bar', style: `width:${Math.round(o.loading * 100)}%` }));
  }
  return b;
}

export interface ChipOpts { selected?: boolean; onclick?: () => void; icon?: IconName }
/** A chip: 36 px tall, 56 px hit area. Selected = teal fill, Ink text and a check. */
export function chip(text: string, o: ChipOpts = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'chip-k', 'aria-pressed': String(!!o.selected), onclick: o.onclick as EventListener | undefined },
    h('span', { class: 'chip-face' }, o.selected ? icon('check') : o.icon ? icon(o.icon) : null, text));
  return b;
}

/** 2-4 options, 48 px tall, a thumb that slides between segments. */
export function segmented<T extends string>(opts: { value: T; label: string }[], value: T, onchange: (v: T) => void, aria = 'Choose'): HTMLElement {
  const thumb = h('i', { class: 'seg-thumb', 'aria-hidden': 'true' });
  const root = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': aria, style: `--n:${opts.length}` }, thumb);
  const btns = opts.map((o) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.value === value), 'data-v': o.value, onclick: () => set(o.value, true) }, o.label));
  root.append(...btns);
  const set = (v: T, fire: boolean) => {
    const i = Math.max(0, opts.findIndex((o) => o.value === v));
    root.style.setProperty('--i', String(i));
    btns.forEach((b, k) => b.setAttribute('aria-checked', String(k === i)));
    if (fire) onchange(opts[i].value);
  };
  set(value, false);
  return root;
}

/** 52×32, thumb 24 px. On = teal with a check, off = a dash. Label left, explanation under it. */
export function toggle(label: string, hint: string | null, checked: boolean, onchange: (v: boolean) => void): HTMLElement {
  const sw = h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(checked), 'aria-label': label },
    h('span', { class: 'switch-thumb' }, icon(checked ? 'check' : 'minus')));
  const flip = () => {
    const on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(on));
    sw.querySelector('.switch-thumb')!.replaceChildren(icon(on ? 'check' : 'minus'));
    onchange(on);
  };
  sw.addEventListener('click', flip);
  const row = h('div', { class: 'toggle-row' }, h('div', { class: 'toggle-text' }, h('b', {}, label), hint ? h('span', { class: 'hint' }, hint) : null), sw);
  row.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.switch')) flip(); });
  return row;
}

/** Bento card. A tappable card carries a chevron so shape is never the only cue. */
export function card(children: (Node | string | null)[], o: { span?: 1 | 2; onclick?: () => void; href?: string; label?: string; class?: string } = {}): HTMLElement {
  const cls = `kcard${o.span === 2 ? ' span2' : ''}${o.class ? ` ${o.class}` : ''}`;
  const inner = [...children, o.onclick || o.href ? h('span', { class: 'kcard-go', 'aria-hidden': 'true' }, icon('chevron')) : null];
  if (o.href) return h('a', { class: `${cls} tappable`, href: o.href, 'aria-label': o.label }, inner);
  if (o.onclick) return h('button', { type: 'button', class: `${cls} tappable`, onclick: o.onclick, 'aria-label': o.label }, inner);
  return h('section', { class: cls }, inner);
}

const NS = 'http://www.w3.org/2000/svg';
function svg(tag: string, attrs: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/** Progress ring: 3 px stroke, teal, the number in the middle in mono. */
export function progressRing(frac: number, centre: string, size = 56): HTMLElement {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const s = svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' });
  s.append(
    svg('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'var(--hairline)', 'stroke-width': 3 }),
    svg('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'var(--teal)', 'stroke-width': 3, 'stroke-linecap': 'round',
      'stroke-dasharray': `${(c * Math.min(1, Math.max(0, frac))).toFixed(1)} ${c.toFixed(1)}`, transform: `rotate(-90 ${size / 2} ${size / 2})` }),
  );
  return h('span', { class: 'pring', role: 'img', 'aria-label': `${Math.round(frac * 100)} per cent` }, s, h('b', {}, centre));
}

export type Trouble = 'time' | 'notes' | 'feel' | 'ok';
const TROUBLE_GLYPH: Record<Trouble, { sym: string; word: string }> = {
  time: { sym: '◔', word: 'timing' }, notes: { sym: '✕', word: 'notes' }, feel: { sym: '~', word: 'feel' }, ok: { sym: '·', word: 'clean' },
};
/** One cell per bar, groups of four. Trouble is amber intensity plus a symbol, so colour is never alone. */
export function barsStrip(bars: { n: number; trouble?: Trouble; level?: 0 | 1 | 2 | 3; say?: string }[], onTap?: (n: number) => void): HTMLElement {
  const list = h('ol', { class: 'barstrip', 'aria-label': 'Bars' });
  bars.forEach((b, i) => {
    const t = b.trouble ?? 'ok';
    const g = TROUBLE_GLYPH[t];
    const cell = h(onTap ? 'button' : 'span', {
      class: `bar-cell l${b.level ?? 0}`, 'aria-label': `Bar ${b.n}${t === 'ok' ? '' : `, ${g.word}${b.say ? `, ${b.say}` : ''}`}`,
      onclick: onTap ? () => onTap(b.n) : undefined,
    }, h('i', {}, String(b.n)), h('b', { 'aria-hidden': 'true' }, g.sym));
    list.append(h('li', { class: i > 0 && i % 4 === 0 ? 'gap' : '' }, cell));
  });
  return list;
}

/** 1.5 px teal line, the last point ringed, no axes. Use only with its number beside it. */
export function sparkline(values: number[], w = 96, hgt = 28): SVGElement {
  const s = svg('svg', { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, class: 'spark', 'aria-hidden': 'true' });
  if (values.length < 2) return s;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => [3 + (i / (values.length - 1)) * (w - 6), 3 + (1 - (v - lo) / span) * (hgt - 6)]);
  s.append(svg('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: 'var(--teal)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
  const [x, y] = pts[pts.length - 1];
  s.append(svg('circle', { cx: x, cy: y, r: 3, fill: 'var(--s0)', stroke: 'var(--teal-bright)', 'stroke-width': 1.5 }));
  return s;
}

/** The sparse dots field and one line, always with one action. */
export function emptyState(line: string, action?: { label: string; onclick: () => void }): HTMLElement {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-dots', 'aria-hidden': 'true' }, Array.from({ length: 5 }, () => h('i', {}))),
    h('p', {}, line), action ? button(action.label, { kind: 'secondary', onclick: action.onclick }) : null);
}

export function skeleton(lines = 3): HTMLElement {
  return h('div', { class: 'skeleton', 'aria-hidden': 'true' }, Array.from({ length: lines }, () => h('i', {})));
}
