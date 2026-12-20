// The piece player (A8.5): chart view with a bar counter, numbers view, staff view (VexFlow, lazy),
// the five layers, a section loop and a speed. It plays through Web Audio only; it never sends MIDI.
import { lengthOf, numeralOf, type Piece } from '../core/piece.ts';
import { SPEEDS as PICK_SPEEDS, alongRoute, isWhole, label as selLabel, readPicked, tapBar, type Sel } from '../core/selection.ts';
import type { Hand } from '../core/playalong.ts';
import { scoreView } from '../ui/scoreview.ts';
import { FADES, formGrid, shownChords, type FadeLevel } from '../core/form.ts';
import { app } from '../app.ts';
import { setFollowing } from '../io/follow.ts';
import { LAYERS, barStartsMs, layerNotes, lhNotes, playBars, type Layer } from '../core/layers.ts';
import { band } from '../io/band.ts';
import { recorder } from '../io/recorder.ts';
import { getPiece, savePiece } from '../store/pieces.ts';
import { h, toast } from '../ui/dom.ts';
import { button, chip, emptyState, segmented } from '../ui/kit/controls.ts';

type View = 'chart' | 'numbers' | 'staff';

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
    const picked = readPicked(p.selection, p.bars.length);
    let view: View = hasNotes ? 'staff' : 'chart', layer: Layer = 'together', speed = picked?.speed ?? 85, loop = picked?.loop ?? false, playing = false, t0 = 0;
    let fade: FadeLevel = 0, forming = false;
    let sel: Sel | null = picked && !isWhole(picked, p.bars.length) ? { from: picked.from, to: picked.to } : null;
    let hand: Hand = picked?.hand ?? 'both';
    let from = sel?.from ?? 1, to = sel?.to ?? p.bars.length;
    const hasLh = p.bars.some((b) => b.lh.trim() !== '');
    // The amber dot on a bar Claude was unsure of is the one amber thing here, so Keep the form is not amber while any show.
    const flagged = p.bars.some((b) => b.conf === 'check' && !b.verified);
    const order = () => playBars(p).filter((b) => b >= from && b <= to);
    const bpm = () => Math.max(30, Math.round((p.tempo * speed) / 100));
    const grid = h('ol', { class: 'pgrid', 'aria-label': 'Bars' });
    const sv = scoreView(p, { getSel: () => sel, onSel: (s) => applySel(s), flags: () => flagged });
    const staff = h('div', { class: 'staff-wrap' }, h('div', { class: 'row zoomrow' }, h('p', { class: 'hint grow' }, 'Tap a bar, or drag across bars, to choose what to practise. Pinch to zoom.'), chip('A−', { onclick: () => sv.zoomBy(0.85) }), chip('A+', { onclick: () => sv.zoomBy(1.18) })), sv.el);
    const selbar = h('div', { class: 'selbar', hidden: true });
    let more = false, saveTimer = 0;
    const counter = h('p', { class: 'counter mono', 'aria-live': 'off' }, '');
    const ctl = h('div', { class: 'stack' });
    const cells = new Map<number, HTMLElement>();
    let lastBar = 0;
    const follow = (n: number) => {
      sv.setPlaying(n);
      if (n !== lastBar && view === 'staff') { lastBar = n; sv.reveal(n); }
    };
    const persist = () => {
      p.selection = sel ? { from: sel.from, to: sel.to, hand, speed, loop } : undefined;
      clearTimeout(saveTimer); saveTimer = window.setTimeout(() => { void savePiece(p); }, 400);
    };
    const applySel = (s: Sel | null) => {
      if (playing) stop();
      sel = s;
      from = sel?.from ?? 1; to = sel?.to ?? p.bars.length;
      sv.setSel(sel);
      cells.forEach((c, n) => c.classList.toggle('off', !!sel && (n < from || n > to)));
      paintSelbar(); persist();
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
        li.addEventListener('click', () => { if (!hidden) applySel(tapBar(sel, b.n, p.bars.length)); });
        cells.set(b.n, li);
        return li;
      }));
    };
    const drawStaffView = async () => {
      if (!hasNotes) { sv.el.replaceChildren(h('p', { class: 'muted' }, 'This piece holds chords only, so there are no notes to draw. Send the page to Claude again and ask for the right hand, then import the new PIECE block.')); return; }
      sv.el.classList.add('drawing');
      try { await sv.draw(); } catch { sv.el.textContent = 'The score could not load. The chart view still works.'; }
      sv.el.classList.remove('drawing');
    };
    const paintView = () => {
      grid.hidden = view === 'staff';
      staff.hidden = view !== 'staff';
      if (view === 'staff') { if (!sv.isDrawn()) void drawStaffView(); } else drawGrid();
    };

    const stop = () => { playing = false; cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); counter.textContent = ''; cells.forEach((c) => c.classList.remove('cur')); sv.setPlaying(null); lastBar = 0; paintCtl(); };
    const play = () => {
      if (playing) { stop(); return; }
      const notes = hand === 'lh' ? lhNotes(p, bpm(), [from, to]) : layerNotes(p, hand === 'rh' ? 'melody' : layer, bpm(), [from, to]);
      if (!notes.length) { toast(hand === 'lh' ? 'There is no left hand in those bars.' : layer === 'melody' || hand === 'rh' ? 'This piece has no melody notes.' : 'Nothing to play in that range.'); return; }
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

    const goAlong = () => { stop(); location.hash = alongRoute(p.id, { from, to }, hand); };
    function paintSelbar() {
      selbar.hidden = !sel || !hasNotes;
      if (!sel) return;
      selbar.replaceChildren(
        h('div', { class: 'row' }, h('b', { class: 'grow sel-title' }, selLabel(sel)), chip(more ? 'Fewer options' : 'Options', { onclick: () => { more = !more; paintSelbar(); } }), button('Clear', { kind: 'quiet', onclick: () => applySel(null) })),
        h('div', { class: 'row' }, button('Play along', { kind: 'primary', onclick: goAlong }), button(playing ? 'Stop' : 'Hear it', { kind: 'secondary', onclick: play })),
        ...(more ? [
          ...(hasLh ? [segmented([{ value: 'both', label: 'Both' }, { value: 'rh', label: 'Right' }, { value: 'lh', label: 'Left' }], hand, (v) => { hand = v as Hand; stop(); persist(); paintSelbar(); }, 'Hands')] : []),
          h('div', { class: 'chips' }, PICK_SPEEDS.map((sp) => chip(`${sp}%`, { selected: sp === speed, onclick: () => { speed = sp; stop(); persist(); paintSelbar(); } })), chip(loop ? 'Loop on' : 'Loop', { selected: loop, onclick: () => { loop = !loop; persist(); paintSelbar(); } })),
        ] : []));
    }
    function paintCtl() {
      paintSelbar();
      ctl.replaceChildren(
        segmented(LAYERS.filter((l) => !(l.id === 'melody' && p.kind === 'chart')).map((l) => ({ value: l.id, label: l.name })), layer, (v) => { layer = v as Layer; stop(); }, 'Layer'),
        h('p', { class: 'hint' }, LAYERS.find((l) => l.id === layer)!.what),
        h('div', { class: 'chips' }, PICK_SPEEDS.map((sp) => chip(`${sp}%`, { selected: sp === speed, onclick: () => { speed = sp; stop(); persist(); } })), chip(loop ? 'Loop on' : 'Loop', { selected: loop, onclick: () => { loop = !loop; persist(); paintCtl(); } })),
        view === 'staff' ? '' : h('p', { class: 'hint' }, sel ? `${selLabel(sel)}. Tap another bar to make a range, or tap it again to start over.` : 'Tap a bar to start a section, then tap the last bar.'),
        h('p', { class: 'lbl' }, 'Fade the chart'),
        segmented(FADES.map((f) => ({ value: String(f.level), label: f.name })), String(fade), (v) => { fade = Number(v) as FadeLevel; paintAll(); }, 'Chart fade'),
        h('p', { class: 'hint' }, FADES[fade].what + (fade > 0 ? ' Tap a hidden bar to peek.' : '')),
        hasNotes ? h('div', { class: 'row' }, button('Play along', { kind: 'primary', onclick: goAlong })) : h('p', { class: 'hint' }, 'Play along needs the notes. This piece holds chords only.'),
        h('div', { class: 'row' }, button(playing ? 'Stop' : 'Hear it', { kind: 'secondary', onclick: play }), forming ? '' : recBtn()),
        h('div', { class: 'row' }, button(forming ? 'Stop and see the take' : 'Keep the form', { kind: forming || flagged ? 'secondary' : 'focus', onclick: () => { void keepForm(); } })),
        h('p', { class: 'hint' }, 'Keep the form: the band plays your chart for four choruses and you improvise. Nothing is judged while you play.'),
        h('p', { class: 'hint' }, `${bpm()} BPM. Playing here is through the phone's speaker, never MIDI out.`));
    }
    const paintAll = () => { paintView(); paintCtl(); };

    page.append(h('a', { class: 'back', href: `#/library/pieces/${p.id}` }, `← ${p.title}`),
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.key} · ${p.time}${p.bars.some((b) => b.time) ? ' and changes' : ''} · ${p.tempo} BPM`), h('h1', {}, p.title)),
      segmented([{ value: 'chart', label: 'Chart' }, { value: 'numbers', label: 'Numbers' }, { value: 'staff', label: 'Staff', ...(p.kind === 'chart' ? {} : {}) }], view, (v) => { view = v as View; paintView(); }, 'View'),
      counter, grid, staff, ctl, selbar);
    paintAll();
    sv.setSel(sel);
    const off = recorder.onChange(() => { if (alive) paintCtl(); });
    cleanup = () => { off(); };
  }
  let cleanup = () => {};
  return () => { alive = false; setFollowing(null); cleanup(); cancelAnimationFrame(raf); clearTimeout(endTimer); band.stop(); if (recorder.active) void recorder.stop(); };
}
