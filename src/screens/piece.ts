// The piece player (A8.5): chart view with a bar counter, numbers view, staff view (VexFlow, lazy),
// the five layers, a section loop and a speed. It plays through Web Audio only; it never sends MIDI.
import { lengthOf, numeralOf, type Piece } from '../core/piece.ts';
import { FADES, formGrid, shownChords, type FadeLevel } from '../core/form.ts';
import { app } from '../app.ts';
import { setFollowing } from '../io/follow.ts';
import { LAYERS, barStartsMs, layerNotes, playBars, type Layer } from '../core/layers.ts';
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
    const hasNotes = p.bars.some((b) => b.rh.trim() !== '');
    let view: View = hasNotes ? 'staff' : 'chart', layer: Layer = 'together', speed = 85, loop = false, playing = false, t0 = 0;
    let fade: FadeLevel = 0, forming = false;
    let from = 1, to = p.bars.length;
    const order = () => playBars(p).filter((b) => b >= from && b <= to);
    const bpm = () => Math.max(30, Math.round((p.tempo * speed) / 100));
    const grid = h('ol', { class: 'pgrid', 'aria-label': 'Bars' });
    const staff = h('div', { class: 'staff-host' });
    const counter = h('p', { class: 'counter mono', 'aria-live': 'off' }, '');
    const ctl = h('div', { class: 'stack' });
    const cells = new Map<number, HTMLElement>();
    let marks = new Map<number, HTMLElement>();
    let lastBar = 0;
    const follow = (n: number) => {
      marks.forEach((m, k) => m.classList.toggle('on', k === n));
      if (n !== lastBar && view === 'staff') { lastBar = n; marks.get(n)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    };

    const drawGrid = () => {
      cells.clear();
      grid.replaceChildren(...p.bars.map((b) => {
        const inRange = b.n >= from && b.n <= to;
        const shown = shownChords(p, b.n, fade);
        const hidden = fade > 0 && !shown.length && b.chords.length > 0;
        const real = b.chords.length ? (view === 'numbers' ? b.chords.map((c) => numeralOf(c, p.key)) : b.chords).join('  ') : '·';
        const label = hidden ? '·' : view === 'numbers' ? shown.map((c) => numeralOf(c, p.key)).join('  ') || '·' : shown.join('  ') || '·';
        const li = h('li', { class: `pcell${inRange ? '' : ' off'}${hidden ? ' faded' : ''}`, 'aria-label': hidden ? `Bar ${b.n}: hidden` : `Bar ${b.n}${b.time ? ` in ${b.time}` : ''}: ${b.chords.join(', ') || 'no chord'}` }, h('i', {}, b.time ? `${b.n} · ${b.time}` : String(b.n)), h('b', {}, label));
        if (hidden) li.addEventListener('click', () => { const bb = li.querySelector('b')!; bb.textContent = real; setTimeout(() => { if (li.isConnected) bb.textContent = '·'; }, 1800); });
        li.addEventListener('click', () => { if (!hidden) pick(b.n); });
        cells.set(b.n, li);
        return li;
      }));
    };
    const drawStaffView = async () => {
      if (!hasNotes) { staff.replaceChildren(h('p', { class: 'muted' }, 'This piece holds chords only, so there are no notes to draw. Send the page to Claude again and ask for the right hand, then import the new PIECE block.')); return; }
      staff.textContent = 'Drawing the staff…';
      try {
        const { drawStaff } = await import('../ui/staff.ts');
        if (!alive) return;
        marks = await drawStaff(staff, p, 1, p.bars.length);
        marks.forEach((mk, n) => mk.addEventListener('click', () => pick(n)));
        paintSel();
      } catch { staff.textContent = 'The staff view could not load. The chart view still works.'; }
    };
    const paintView = () => {
      grid.hidden = view === 'staff';
      staff.hidden = view !== 'staff';
      if (view === 'staff') { if (!marks.size) void drawStaffView(); else paintSel(); } else drawGrid();
    };
    // Choosing a section: tap a bar, then tap another. Tap again to start over.
    let firstTap = 0;
    const paintSel = () => {
      marks.forEach((mk, n) => mk.classList.toggle('out', n < from || n > to));
      cells.forEach((c, n) => c.classList.toggle('off', n < from || n > to));
    };
    const pick = (n: number) => {
      stop();
      if (!firstTap) { firstTap = n; from = n; to = n; }
      else { from = Math.min(firstTap, n); to = Math.max(firstTap, n); firstTap = 0; }
      paintSel(); paintCtl();
    };

    const stop = () => { playing = false; cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); counter.textContent = ''; cells.forEach((c) => c.classList.remove('cur')); marks.forEach((m) => m.classList.remove('on')); lastBar = 0; paintCtl(); };
    const play = () => {
      if (playing) { stop(); return; }
      const notes = layerNotes(p, layer, bpm(), [from, to]);
      if (!notes.length) { toast(layer === 'melody' ? 'This piece has no melody notes.' : 'Nothing to play in that range.'); return; }
      const len = band.playTake(notes);
      const bars = order();
      const starts = barStartsMs(p, bars, bpm());
      playing = true; t0 = performance.now(); setFollowing(p); paintCtl();
      void savePiece({ ...p, lastPlayed: Date.now() });
      const tick = () => {
        if (!playing) return;
        const el = performance.now() - t0 - 80;
        let i = 0;
        while (i + 1 < bars.length && starts[i + 1] <= el) i++;
        cells.forEach((c, n) => c.classList.toggle('cur', n === bars[Math.max(0, i)]));
        follow(bars[Math.max(0, i)]);
        counter.textContent = `Bar ${bars[Math.max(0, i)]} of ${p.bars.length}`;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      endTimer = window.setTimeout(() => { if (loop) { playing = false; play(); } else stop(); }, len + 250);
    };

    const formStop = () => { forming = false; cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); counter.textContent = ''; cells.forEach((c) => c.classList.remove('cur')); };
    const keepForm = async () => {
      if (forming) { formStop(); const t = await recorder.stop(); paintCtl(); if (t) location.hash = `#/take/${encodeURIComponent(t.id)}`; return; }
      if (p.bars.some((b) => lengthOf(p, b) !== 4)) { toast('Keep the form works when every bar is in 4/4 for now.'); return; }
      if (recorder.active) { toast('Stop the take that is running first.'); return; }
      stop();
      const g = formGrid(p);
      const choruses = 4, barMs = (4 * 60000) / bpm();
      band.volume = app.settings.bandVolume;
      const start = band.start(g, bpm());
      forming = true; setFollowing(p);
      await recorder.start({ kind: 'piece', refId: `piece:${p.id}`, key: p.key, tempo: bpm(), mode: 'click', aim: 'improv', gridAbs: start, loopBars: g.length * choruses, gridChords: g, settings: { latencyMs: app.settings.latencyMs, jitterFloorMs: app.settings.timing?.floorMs ?? 0, band: true } });
      paintCtl();
      const order = playBars(p);
      const tick = () => {
        if (!forming) return;
        const el = performance.now() - start - barMs;      // the first bar is the count-in
        if (el < 0) counter.textContent = 'Count-in';
        else {
          const i = Math.floor(el / barMs);
          const chorus = Math.floor(i / g.length) + 1, inBar = order[i % g.length];
          counter.textContent = `Chorus ${Math.min(chorus, choruses)} of ${choruses} · bar ${inBar}`;
          cells.forEach((c, n) => c.classList.toggle('cur', n === inBar));
          follow(inBar);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      endTimer = window.setTimeout(() => { void keepForm(); }, barMs * (1 + g.length * choruses) + 400);
    };

    const recBtn = () => recorder.active
      ? button('Stop the take', { kind: 'secondary', onclick: async () => { const t = await recorder.stop(); paintCtl(); if (t) location.hash = `#/take/${encodeURIComponent(t.id)}`; } })
      : button('Record a take', { kind: 'secondary', onclick: async () => { stop(); await recorder.start({ kind: 'piece', refId: `piece:${p.id}`, tempo: bpm(), mode: 'freetime' }); paintCtl(); } });

    function paintCtl() {
      ctl.replaceChildren(
        segmented(LAYERS.filter((l) => !(l.id === 'melody' && p.kind === 'chart')).map((l) => ({ value: l.id, label: l.name })), layer, (v) => { layer = v as Layer; stop(); }, 'Layer'),
        h('p', { class: 'hint' }, LAYERS.find((l) => l.id === layer)!.what),
        h('div', { class: 'chips' }, SPEEDS.map((s) => chip(`${s}%`, { selected: s === speed, onclick: () => { speed = s; stop(); } })), chip(loop ? 'Loop on' : 'Loop', { selected: loop, onclick: () => { loop = !loop; paintCtl(); } })),
        h('div', { class: 'row' }, h('p', { class: 'lbl grow' }, from === 1 && to === p.bars.length ? 'Whole piece' : from === to ? `Bar ${from}${firstTap ? '. Tap the last bar.' : ''}` : `Bars ${from} to ${to}`), from === 1 && to === p.bars.length ? '' : chip('Whole piece', { onclick: () => { from = 1; to = p.bars.length; firstTap = 0; stop(); paintSel(); paintCtl(); } })),
        h('p', { class: 'hint' }, 'Tap a bar to start a section, then tap the last bar.'),
        h('p', { class: 'lbl' }, 'Fade the chart'),
        segmented(FADES.map((f) => ({ value: String(f.level), label: f.name })), String(fade), (v) => { fade = Number(v) as FadeLevel; paintAll(); }, 'Chart fade'),
        h('p', { class: 'hint' }, FADES[fade].what + (fade > 0 ? ' Tap a hidden bar to peek.' : '')),
        hasNotes ? h('div', { class: 'row' }, button('Play along', { kind: 'primary', onclick: () => { stop(); location.hash = `#/play/along/${p.id}/${from}-${to}/rh`; } })) : h('p', { class: 'hint' }, 'Play along needs the notes. This piece holds chords only.'),
        h('div', { class: 'row' }, button(playing ? 'Stop' : 'Hear it', { kind: 'secondary', onclick: play }), forming ? '' : recBtn()),
        h('div', { class: 'row' }, button(forming ? 'Stop and see the take' : 'Keep the form', { kind: forming ? 'secondary' : 'focus', onclick: () => { void keepForm(); } })),
        h('p', { class: 'hint' }, 'Keep the form: the band plays your chart for four choruses and you improvise. Nothing is judged while you play.'),
        h('p', { class: 'hint' }, `${bpm()} BPM. Playing here is through the phone's speaker, never MIDI out.`));
    }
    const paintAll = () => { paintView(); paintCtl(); };

    page.append(h('a', { class: 'back', href: `#/library/pieces/${p.id}` }, `← ${p.title}`),
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.key} · ${p.time}${p.bars.some((b) => b.time) ? ' and changes' : ''} · ${p.tempo} BPM`), h('h1', {}, p.title)),
      segmented([{ value: 'chart', label: 'Chart' }, { value: 'numbers', label: 'Numbers' }, { value: 'staff', label: 'Staff', ...(p.kind === 'chart' ? {} : {}) }], view, (v) => { view = v as View; paintView(); }, 'View'),
      counter, grid, staff, ctl);
    paintAll();
    const off = recorder.onChange(() => { if (alive) paintCtl(); });
    cleanup = () => { off(); };
  }
  let cleanup = () => {};
  return () => { alive = false; setFollowing(null); cleanup(); cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); if (recorder.active) void recorder.stop(); };
}
