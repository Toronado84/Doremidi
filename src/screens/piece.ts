// The piece player (A8.5): chart view with a bar counter, numbers view, staff view (VexFlow, lazy),
// the five layers, a section loop and a speed. It plays through Web Audio only; it never sends MIDI.
import { barBeats, numeralOf, type Piece } from '../core/piece.ts';
import { LAYERS, layerNotes, playBars, type Layer } from '../core/layers.ts';
import { band } from '../io/band.ts';
import { recorder } from '../io/recorder.ts';
import { getPiece, savePiece } from '../store/pieces.ts';
import { h, toast } from '../ui/dom.ts';
import { button, chip, emptyState, segmented } from '../ui/kit/controls.ts';

type View = 'chart' | 'numbers' | 'staff';
const SPEEDS = [50, 70, 85, 100];

export function mountPiece(root: HTMLElement, id: string | null): () => void {
  const page = h('div', { class: 'page piece' });
  root.append(page);
  let alive = true, raf = 0, endTimer = 0;
  void (async () => {
    const p = id ? await getPiece(id) : null;
    if (!alive) return;
    if (!p) { page.append(h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'), emptyState('That piece is not on this phone.')); return; }
    build(p);
  })();

  function build(p: Piece) {
    let view: View = 'chart', layer: Layer = 'together', speed = 85, loop = false, playing = false, t0 = 0;
    let from = 1, to = p.bars.length;
    const order = () => playBars(p).filter((b) => b >= from && b <= to);
    const bpm = () => Math.max(30, Math.round((p.tempo * speed) / 100));
    const grid = h('ol', { class: 'pgrid', 'aria-label': 'Bars' });
    const staff = h('div', { class: 'staff-host' });
    const counter = h('p', { class: 'counter mono', 'aria-live': 'off' }, '');
    const ctl = h('div', { class: 'stack' });
    const cells = new Map<number, HTMLElement>();

    const drawGrid = () => {
      cells.clear();
      grid.replaceChildren(...p.bars.map((b) => {
        const inRange = b.n >= from && b.n <= to;
        const label = b.chords.length ? (view === 'numbers' ? b.chords.map((c) => numeralOf(c, p.key)) : b.chords.map((c) => c)).join('  ') : '·';
        const li = h('li', { class: `pcell${inRange ? '' : ' off'}`, 'aria-label': `Bar ${b.n}: ${b.chords.join(', ') || 'no chord'}` }, h('i', {}, String(b.n)), h('b', {}, label));
        cells.set(b.n, li);
        return li;
      }));
    };
    const drawStaffView = async () => {
      staff.textContent = 'Drawing the staff…';
      try {
        const { drawStaff } = await import('../ui/staff.ts');
        if (!alive) return;
        await drawStaff(staff, p, from, Math.min(to, from + 7), 2);
      } catch { staff.textContent = 'The staff view could not load. The chart view still works.'; }
    };
    const paintView = () => {
      grid.hidden = view === 'staff';
      staff.hidden = view !== 'staff';
      if (view === 'staff') void drawStaffView(); else drawGrid();
    };

    const stop = () => { playing = false; cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); counter.textContent = ''; cells.forEach((c) => c.classList.remove('cur')); paintCtl(); };
    const play = () => {
      if (playing) { stop(); return; }
      const notes = layerNotes(p, layer, bpm(), [from, to]);
      if (!notes.length) { toast(layer === 'melody' ? 'This piece has no melody notes.' : 'Nothing to play in that range.'); return; }
      const len = band.playTake(notes);
      const barMs = barBeats(p.time) * (60000 / bpm());
      const bars = order();
      playing = true; t0 = performance.now(); paintCtl();
      void savePiece({ ...p, lastPlayed: Date.now() });
      const tick = () => {
        if (!playing) return;
        const i = Math.min(bars.length - 1, Math.floor((performance.now() - t0 - 80) / barMs));
        cells.forEach((c, n) => c.classList.toggle('cur', n === bars[Math.max(0, i)]));
        counter.textContent = `Bar ${bars[Math.max(0, i)]} of ${p.bars.length}`;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      endTimer = window.setTimeout(() => { if (loop) { playing = false; play(); } else stop(); }, len + 250);
    };

    const rangeRow = (label: string, get: () => number, set: (v: number) => void) => h('label', { class: 'slider-row' }, h('span', { class: 'lbl' }, `${label} ${get()}`),
      h('input', { type: 'range', min: 1, max: p.bars.length, value: get(), 'aria-label': `${label} bar`, oninput: (e: Event) => { set(Number((e.target as HTMLInputElement).value)); if (from > to) { if (label === 'From') to = from; else from = to; } stop(); paintAll(); } }));

    const recBtn = () => recorder.active
      ? button('Stop the take', { kind: 'secondary', onclick: async () => { const t = await recorder.stop(); paintCtl(); if (t) location.hash = `#/take/${encodeURIComponent(t.id)}`; } })
      : button('Record a take', { kind: 'secondary', onclick: async () => { stop(); await recorder.start({ kind: 'piece', refId: `piece:${p.id}`, tempo: bpm(), mode: 'freetime' }); paintCtl(); } });

    function paintCtl() {
      ctl.replaceChildren(
        segmented(LAYERS.filter((l) => !(l.id === 'melody' && p.kind === 'chart')).map((l) => ({ value: l.id, label: l.name })), layer, (v) => { layer = v as Layer; stop(); }, 'Layer'),
        h('p', { class: 'hint' }, LAYERS.find((l) => l.id === layer)!.what),
        h('div', { class: 'chips' }, SPEEDS.map((s) => chip(`${s}%`, { selected: s === speed, onclick: () => { speed = s; stop(); } })), chip(loop ? 'Loop on' : 'Loop', { selected: loop, onclick: () => { loop = !loop; paintCtl(); } })),
        rangeRow('From', () => from, (v) => { from = v; }), rangeRow('To', () => to, (v) => { to = v; }),
        h('div', { class: 'row' }, button(playing ? 'Stop' : 'Play', { kind: 'primary', onclick: play }), recBtn()),
        h('p', { class: 'hint' }, `${bpm()} BPM. Playing here is through the phone's speaker, never MIDI out.`));
    }
    const paintAll = () => { paintView(); paintCtl(); };

    page.append(h('a', { class: 'back', href: `#/library/pieces/${p.id}` }, `← ${p.title}`),
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.key} · ${p.time} · ${p.tempo} BPM`), h('h1', {}, p.title)),
      segmented([{ value: 'chart', label: 'Chart' }, { value: 'numbers', label: 'Numbers' }, { value: 'staff', label: 'Staff', ...(p.kind === 'chart' ? {} : {}) }], view, (v) => { view = v as View; paintView(); }, 'View'),
      counter, grid, staff, ctl);
    paintAll();
    const off = recorder.onChange(() => { if (alive) paintCtl(); });
    cleanup = () => { off(); };
  }
  let cleanup = () => {};
  return () => { alive = false; cleanup(); cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); if (recorder.active) void recorder.stop(); };
}
