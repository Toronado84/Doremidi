// The kit page: every component in every state. Hidden: open it with #/drawer/kit?kit=1 style
// access (the route only mounts when the address has ?kit or it is a dev build).
import { h } from '../dom.ts';
import { LEVEL, SPEED, SWING, TEMPO } from '../../core/slider.ts';
import { barsStrip, button, card, chip, emptyState, progressRing, segmented, skeleton, sparkline, toggle } from './controls.ts';
import { loopSlider, slider, tapTempoButton } from './slider.ts';
import { confirmSheet, openSheet } from './sheet.ts';
import { toast } from '../dom.ts';
import { icon, type IconName } from '../icons.ts';

const ICONS: IconName[] = ['today', 'play', 'library', 'you', 'menu', 'close', 'back', 'chevron', 'record', 'stop', 'resume', 'pause', 'loop', 'hear', 'teacher', 'scan', 'camera', 'check', 'dot', 'clock', 'metronome', 'settings', 'import', 'share', 'plus', 'minus'];

export function mountKit(root: HTMLElement): () => void {
  const sec = (title: string, ...kids: (Node | null)[]) => h('section', {}, h('h2', {}, title), ...kids);
  let tempoOut: HTMLElement;
  const tempo = slider(TEMPO, { label: 'Tempo', value: 92, onInput: (v) => { tempoOut.textContent = `${v} BPM`; } });
  tempoOut = h('span', { class: 'num' }, '92 BPM');
  root.append(h('div', { class: 'kit page' },
    h('header', {}, h('div', { class: 'eyebrow' }, 'Kit'), h('h1', {}, 'Every component, every state')),
    sec('Buttons',
      h('div', { class: 'kit-row' }, button('Start', { kind: 'primary' }), button('Hear it back', { kind: 'secondary' }), button('See more', { kind: 'quiet' }), button('Try the 7ths', { kind: 'focus' })),
      h('div', { class: 'kit-row' }, button('Loading', { kind: 'primary', loading: 0.6 }), button('Disabled', { kind: 'secondary', disabled: true }),
        button('Delete take', { kind: 'secondary', destructive: true }), button('Menu', { kind: 'icon', icon: 'menu' }), button('Record', { kind: 'record', icon: 'record', label: 'Record' }),
        (() => { const b = button('Stop', { kind: 'record', icon: 'stop', label: 'Stop' }); b.setAttribute('aria-pressed', 'true'); return b; })())),
    sec('Chips and segmented control',
      h('div', { class: 'kit-row' }, chip('Low'), chip('Steady', { selected: true }), chip('High')),
      segmented([{ value: 'free', label: 'Free time' }, { value: 'click', label: 'Click' }], 'click', () => {}, 'Tempo mode'),
      segmented([{ value: 'chart', label: 'Chart' }, { value: 'roll', label: 'Roll' }, { value: 'staff', label: 'Staff' }], 'roll', () => {}, 'View')),
    sec('Toggle', toggle('Haptics', 'A short tick on detents.', false, () => {}), toggle('Focus mode', 'Bars slide away after three seconds.', true, () => {})),
    sec('Sliders',
      h('div', { class: 'kit-row' }, tapTempoButton((v) => tempo.set(v, true)), tempoOut),
      tempo.el,
      slider(SPEED, { label: 'Speed', value: 85, suffix: (v) => `${Math.round(92 * v / 100)} BPM` }).el,
      slider(SWING, { label: 'Swing', value: 50 }).el,
      slider(LEVEL, { label: 'Band level', value: 70 }).el,
      slider({ min: 1, max: 16, step: 1, def: 1, unit: 'bar' }, { label: 'Scrubber', value: 5, steppers: false, ticks: [1, 5, 9, 13], marks: [{ at: 6, glyph: '✕', word: 'notes' }, { at: 11, glyph: '◔', word: 'timing' }] }).el,
      loopSlider(16, 5, 8, () => {}, [{ bar: 6, glyph: '✕', word: 'notes' }])),
    sec('Sheets and toast',
      h('div', { class: 'kit-row' },
        button('Open a sheet', { kind: 'secondary', onclick: () => openSheet({ title: 'A bottom sheet', eyebrow: 'Kit', detent: 'half', body: [h('p', {}, 'Drag the handle down to dismiss. The system back gesture closes it first.'), button('Close', { kind: 'primary', onclick: () => document.querySelector<HTMLButtonElement>('.ksheet:last-of-type .btn.icon')?.click() })] }) }),
        button('Confirm sheet', { kind: 'secondary', onclick: () => confirmSheet({ title: 'Clear this take', line: 'Its raw events go. The summary stays.', confirmLabel: 'Clear', destructive: true, onConfirm: () => toast('Cleared') }) }),
        button('Toast', { kind: 'secondary', onclick: () => toast('Saved', { label: 'Undo', onclick: () => {} }) }))),
    sec('Cards and data',
      h('div', { class: 'bento' },
        card([h('span', { class: 'lbl' }, 'Card'), h('div', { class: 'big' }, '92', h('small', {}, ' BPM'))], { class: 'settle' }),
        card([h('span', { class: 'lbl' }, 'Tappable'), h('p', {}, 'Has a chevron.')], { onclick: () => {} }),
        card([h('span', { class: 'lbl' }, 'Ring'), progressRing(0.62, '62')]),
        card([h('span', { class: 'lbl' }, 'Sparkline'), sparkline([3, 4, 3.5, 5, 6, 5.5, 7])])),
      barsStrip([{ n: 1 }, { n: 2, trouble: 'time', level: 2, say: 'late by 38 milliseconds' }, { n: 3 }, { n: 4, trouble: 'notes', level: 3 }, { n: 5, trouble: 'feel', level: 1 }, { n: 6 }, { n: 7 }, { n: 8 }], () => {}),
      emptyState('Play a take and the teacher will start a notebook.', { label: 'Open Play', onclick: () => {} }),
      skeleton(3)),
    sec('Icons', h('div', { class: 'kit-row' }, ICONS.map((n) => h('span', { class: 'kit-icon', title: n, style: 'width:56px;height:56px;display:grid;place-items:center;color:var(--paper)' }, icon(n))))),
  ));
  return () => {};
}
