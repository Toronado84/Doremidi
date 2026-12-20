// The slider (B5.4): a real <input type="range"> for semantics, keyboard and screen readers,
// styled in kit.css. Snap detents with an optional haptic, steppers, number entry,
// double-tap to reset, and track taps that never jump.
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { fromDrag, keyValue, parseEntry, quantise, stepBy, valueText, tapTempo, loopRange, type SliderSpec } from '../../core/slider.ts';
import { haptic } from './haptics.ts';

export interface SliderOpts {
  label: string;
  value?: number;
  steppers?: boolean;
  /** Show the value above the label (default) or hide it (volume sliders keep it in the chip only). */
  showValue?: boolean;
  onInput?: (v: number) => void;
  onChange?: (v: number) => void;
  /** Extra text after the value, e.g. the BPM a speed makes. */
  suffix?: (v: number) => string;
  /** Marks under the track: amber, each with a shape. */
  marks?: { at: number; glyph: string; word: string }[];
  /** Extra tick positions (bar lines on a scrubber). */
  ticks?: number[];
}

export interface SliderApi { el: HTMLElement; input: HTMLInputElement; get(): number; set(v: number, fire?: boolean): void }

const THUMB = 28;
const pct = (spec: SliderSpec, v: number) => ((v - spec.min) / (spec.max - spec.min)) * 100;
const along = (spec: SliderSpec, v: number) => `calc(${pct(spec, v) / 100} * (100% - ${THUMB}px) + ${THUMB / 2}px)`;

export function slider(spec: SliderSpec, o: SliderOpts): SliderApi {
  let value = quantise(spec, o.value ?? spec.def);
  const id = `sl-${Math.random().toString(36).slice(2, 7)}`;
  const input = h('input', { type: 'range', id, min: spec.min, max: spec.max, step: spec.step, value, 'aria-label': o.label, class: 'sl-input' });
  const chipEl = h('span', { class: 'sl-chip', 'aria-hidden': 'true' });
  const valBtn = h('button', { type: 'button', class: 'sl-val', 'aria-label': `${o.label}: type a value` });
  const track = h('div', { class: 'sl-track' }, input, chipEl);
  const ticks = [...(spec.detents ?? []), ...(o.ticks ?? [])];
  ticks.forEach((t) => track.append(h('i', { class: 'sl-tick', style: `left:${along(spec, t)}`, 'aria-hidden': 'true' })));
  o.marks?.forEach((m) => track.append(h('i', { class: 'sl-mark', style: `left:${along(spec, m.at)}`, title: m.word, 'aria-hidden': 'true' }, m.glyph)));

  const minus = h('button', { type: 'button', class: 'sl-step', 'aria-label': `${o.label}: less` }, icon('minus'));
  const plus = h('button', { type: 'button', class: 'sl-step', 'aria-label': `${o.label}: more` }, icon('plus'));
  const el = h('div', { class: `slider${o.steppers === false ? ' nosteps' : ''}` },
    h('div', { class: 'sl-head' }, h('label', { class: 'lbl', for: id }, o.label), o.showValue === false ? null : valBtn),
    h('div', { class: 'sl-row' }, o.steppers === false ? null : minus, track, o.steppers === false ? null : plus));

  const paint = (v: number) => {
    input.value = String(v);
    input.style.setProperty('--p', `${pct(spec, v)}%`);
    input.setAttribute('aria-valuetext', valueText(spec, v));
    const txt = valueText(spec, v);
    valBtn.textContent = o.suffix ? `${txt} · ${o.suffix(v)}` : txt;
    chipEl.textContent = txt;
    chipEl.style.left = along(spec, v);
  };
  const set = (v: number, fire = false) => {
    value = quantise(spec, v);
    paint(value);
    if (fire) { o.onInput?.(value); o.onChange?.(value); }
  };
  paint(value);

  // --- drag: snap to detents, tick the haptic on arrival ---
  input.addEventListener('input', () => {
    const r = fromDrag(spec, Number(input.value));
    if (r.snapped && r.value !== value) haptic(5);
    value = r.value;
    paint(value);
    o.onInput?.(value);
  });
  input.addEventListener('change', () => o.onChange?.(value));

  // --- track taps never jump: a press must start on the thumb (56 px hit area) ---
  const offThumb = (clientX: number) => {
    const r = input.getBoundingClientRect();
    const cx = r.left + THUMB / 2 + ((value - spec.min) / (spec.max - spec.min)) * (r.width - THUMB);
    return Math.abs(clientX - cx) > 28;
  };
  const guard = (e: Event) => {
    const x = e instanceof TouchEvent ? e.touches[0]?.clientX : (e as MouseEvent).clientX;
    if (x !== undefined && offThumb(x)) e.preventDefault();
  };
  input.addEventListener('mousedown', guard);
  input.addEventListener('touchstart', guard, { passive: false });
  input.addEventListener('pointerdown', (e) => {
    if (offThumb(e.clientX)) { e.preventDefault(); return; }
    track.classList.add('dragging');
  });
  const end = () => track.classList.remove('dragging');
  input.addEventListener('pointerup', end);
  input.addEventListener('pointercancel', end);
  input.addEventListener('blur', end);

  // --- double-tap the thumb to reset ---
  let lastTap = 0;
  input.addEventListener('pointerup', (e) => {
    if (offThumb(e.clientX)) return;
    const now = performance.now();
    if (now - lastTap < 320) { set(spec.def, true); lastTap = 0; } else lastTap = now;
  });

  // --- keyboard: arrows, page keys, Home, End ---
  input.addEventListener('keydown', (e) => {
    const v = keyValue(spec, value, e.key);
    if (v === null) return;
    e.preventDefault();
    set(v, true);
  });

  // --- steppers: one step a tap, hold repeats ---
  const hold = (btn: HTMLElement, dir: 1 | -1) => {
    let t = 0, iv = 0;
    const stop = () => { clearTimeout(t); clearInterval(iv); };
    const go = () => { const n = stepBy(spec, value, dir); if (n !== value) set(n, true); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); go(); t = window.setTimeout(() => { iv = window.setInterval(go, 80); }, 420); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel'] as const) btn.addEventListener(ev, stop);
    btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  };
  hold(minus, -1);
  hold(plus, 1);

  // --- number entry: tap the value to type it ---
  valBtn.addEventListener('click', () => {
    const field = h('input', { type: 'text', inputmode: 'numeric', class: 'sl-entry', 'aria-label': `${o.label}, type a value`, value: String(value) });
    valBtn.replaceWith(field);
    field.focus(); field.select();
    let done = false;
    const commit = (apply: boolean) => {
      if (done) return;
      done = true;
      const v = apply ? parseEntry(spec, field.value) : null;
      field.replaceWith(valBtn);
      if (v !== null) set(v, true);
    };
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(true); if (e.key === 'Escape') commit(false); });
    field.addEventListener('blur', () => commit(true));
  });

  return { el, input, get: () => value, set };
}

/** Tap-tempo: a button that sets a tempo slider from the pace of the taps. */
export function tapTempoButton(onTempo: (bpm: number) => void): HTMLButtonElement {
  const taps: number[] = [];
  return h('button', { type: 'button', class: 'btn secondary tap-tempo', onclick: () => {
    taps.push(performance.now());
    const bpm = tapTempo(taps);
    if (bpm) onTempo(bpm);
  } }, icon('metronome'), h('span', {}, 'Tap'));
}

/** Two thumbs over a bar strip: snaps to bars, at least one bar, thumbs show their bar numbers. */
export function loopSlider(totalBars: number, start: number, end: number, onChange: (a: number, b: number) => void, marks: { bar: number; glyph: string; word: string }[] = []): HTMLElement {
  const spec: SliderSpec = { min: 1, max: totalBars, step: 1, def: 1 };
  let a = start, b = end;
  const lo = h('input', { type: 'range', min: 1, max: totalBars, step: 1, value: a, class: 'sl-input sl-lo', 'aria-label': 'Loop start bar' });
  const hi = h('input', { type: 'range', min: 1, max: totalBars, step: 1, value: b, class: 'sl-input sl-hi', 'aria-label': 'Loop end bar' });
  const cLo = h('span', { class: 'sl-chip on' }), cHi = h('span', { class: 'sl-chip on' });
  const track = h('div', { class: 'sl-track range' }, lo, hi, cLo, cHi);
  for (let i = 1; i <= totalBars; i++) track.append(h('i', { class: 'sl-tick', style: `left:${along(spec, i)}`, 'aria-hidden': 'true' }));
  marks.forEach((m) => track.append(h('i', { class: 'sl-mark', style: `left:${along(spec, m.bar)}`, title: m.word, 'aria-hidden': 'true' }, m.glyph)));
  const text = h('b', { class: 'sl-val' });
  const paint = () => {
    track.style.setProperty('--a', `${pct(spec, a)}%`); track.style.setProperty('--b', `${pct(spec, b)}%`);
    lo.value = String(a); hi.value = String(b);
    cLo.textContent = String(a); cHi.textContent = String(b);
    cLo.style.left = along(spec, a); cHi.style.left = along(spec, b);
    lo.setAttribute('aria-valuetext', `bar ${a}`); hi.setAttribute('aria-valuetext', `bar ${b}`);
    text.textContent = a === b ? `Bar ${a}` : `Bars ${a}–${b}`;
  };
  const upd = (moved: 'a' | 'b') => {
    [a, b] = loopRange(totalBars, Number(lo.value), Number(hi.value), moved);
    paint(); onChange(a, b);
  };
  lo.addEventListener('input', () => upd('a'));
  hi.addEventListener('input', () => upd('b'));
  paint();
  return h('div', { class: 'slider loop' }, h('div', { class: 'sl-head' }, h('span', { class: 'lbl' }, 'Loop'), text), h('div', { class: 'sl-row' }, track));
}
