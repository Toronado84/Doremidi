// Play-along (Stage 9): the notes of a chosen section scroll towards a now-line at the piece's tempo.
// Three ways to use it: Watch (the app plays it, you follow), Keep time (you play, the app marks each note),
// Wait for me (the score holds until you play the right notes). Audio is Web Audio only; never MIDI out.
import { app } from '../app.ts';
import { Matcher, Waiter, scoreOf, summariseTime, summariseWait, type Hand, type Score } from '../core/playalong.ts';
import { band } from '../io/band.ts';
import { getPiece } from '../store/pieces.ts';
import { h } from '../ui/dom.ts';
import type { Strip } from '../ui/staff.ts';
import { noteName } from '../core/playalong.ts';
import { button, chip, emptyState, segmented } from '../ui/kit/controls.ts';
import type { Piece } from '../core/piece.ts';

type Mode = 'hear' | 'time' | 'wait';
const SPEEDS = [50, 70, 85, 100];

export function mountAlong(root: HTMLElement, arg: string | null): () => void {
  const page = h('div', { class: 'page along' });
  root.append(page);
  let alive = true, raf = 0, endTimer = 0, offNote = () => {};
  const [id = '', span = '', handArg = 'rh'] = (arg ?? '').split('/');
  void (async () => {
    const p = id ? await getPiece(id) : null;
    if (!alive) return;
    if (!p) { page.append(h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'), emptyState('That piece is not on this phone.')); return; }
    build(p);
  })();

  function build(p: Piece) {
    const m = span.match(/^(\d+)-(\d+)$/);
    const from = Math.max(1, Math.min(p.bars.length, m ? Number(m[1]) : 1));
    const to = Math.max(from, Math.min(p.bars.length, m ? Number(m[2]) : p.bars.length));
    let hand: Hand = handArg === 'lh' || handArg === 'both' ? handArg : 'rh';
    let mode: Mode = 'time', speed = 70, clickOn = true;
    let score: Score = scoreOf(p, [from, to], hand);
    let matcher: Matcher | null = null, waiter: Waiter | null = null;
    let running = false, start = 0, pos = 0, last = 0;
    const flats = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'].includes(p.key);
    const bpm = () => Math.max(30, Math.round((p.tempo * speed) / 100));
    const beatMs = () => 60000 / bpm();

    const strip = h('div', { class: 'strip' });
    const wrap = h('div', { class: 'strip-wrap' }, strip, h('div', { class: 'nowline', 'aria-hidden': 'true' }));
    const status = h('p', { class: 'counter mono', 'aria-live': 'off' }, '');
    const heard = h('p', { class: 'hint mono' }, '');
    const result = h('div', { class: 'stack' });
    const ctl = h('div', { class: 'stack' });
    let st: Strip | null = null, noteTarget: number[] = [], applied: string[] = [], curEl: HTMLElement | null = null, curN = -1;
    const sc = () => 62 * (st?.scale ?? 1.5);   // px per beat, outside the drawn range
    const nowX = () => Math.min(120, Math.round(wrap.clientWidth * 0.26));

    const paintStrip = async () => {
      strip.textContent = 'Drawing the staff…';
      try {
        const { drawStrip } = await import('../ui/staff.ts');
        if (!alive) return;
        st = await drawStrip(strip, p, from, to, hand, window.innerHeight < 500 ? 1.1 : 1.5);
        curEl = h('div', { class: 'curbar' }); strip.append(curEl); curN = -1;
        wrap.style.height = `${Math.ceil(st.height)}px`;
        noteTarget = st.notes.map((nn) => score.targets.findIndex((t) => Math.abs(t.beat - nn.beat) < 1e-6));
        applied = st.notes.map(() => '');
      } catch { strip.textContent = 'The staff could not be drawn here. The piece player still works.'; }
    };
    /** Where a point in time sits on the strip. Notes sit exactly on the line at their beat; in between it glides. */
    const xOf = (beat: number): number => {
      const a = st!.anchors;
      if (beat <= a[0].beat) return a[0].x + (beat - a[0].beat) * sc();
      for (let i = 1; i < a.length; i++) if (beat <= a[i].beat) { const f = (beat - a[i - 1].beat) / Math.max(1e-6, a[i].beat - a[i - 1].beat); return a[i - 1].x + f * (a[i].x - a[i - 1].x); }
      return a[a.length - 1].x + (beat - a[a.length - 1].beat) * sc();
    };

    const draw = () => {
      if (!st) return;
      strip.style.transform = `translateX(${Math.round(nowX() - xOf(pos))}px)`;
      const cur = st.bars.find((b) => pos >= b.beat && pos < b.beat + (score.bars.find((q) => q.n === b.n)?.beats ?? 4)) ?? (pos < 0 ? st.bars[0] : st.bars[st.bars.length - 1]);
      if (cur && cur.n !== curN && curEl) { curN = cur.n; curEl.style.left = `${cur.x * st.scale}px`; curEl.style.width = `${cur.w * st.scale}px`; }
      st.notes.forEach((nn, k) => {
        const i = noteTarget[k];
        let s2 = 'pending';
        if (i >= 0) {
          if (matcher) s2 = matcher.statusOf(i);
          else if (waiter) s2 = i < waiter.i ? 'hit' : i === waiter.i ? 'now' : 'pending';
          else if (running && score.targets[i].beat <= pos) s2 = 'hit';
        }
        if (s2 !== applied[k]) { nn.els.forEach((el) => { el.classList.remove('st-hit', 'st-part', 'st-miss', 'st-now'); if (s2 !== 'pending') el.classList.add(`st-${s2}`); }); applied[k] = s2; }
      });
      const held = app.sounding().map((k) => noteName(k.note, flats)).join('  ');
      if (heard.textContent !== (held ? `You are playing ${held}` : '')) heard.textContent = held ? `You are playing ${held}` : '';
      status.textContent = pos < 0 ? `Count-in ${Math.ceil(-pos)}` : cur ? `Bar ${cur.n} · bars ${from}–${to}` : '';
    };

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (mode === 'wait') {
        const target = waiter?.current ? waiter.current.beat : (score.totalBeats);
        pos += (target - pos) * Math.min(1, dt * 9);
        if (waiter?.done && !running) { /* settled */ }
      } else if (running) {
        pos = (performance.now() - start) / beatMs();
        matcher?.sweep(performance.now() - start);
      }
      draw();
      raf = requestAnimationFrame(frame);
    };

    const finish = () => {
      if (!running) return;
      running = false; clearTimeout(endTimer); band.stop(); offNote();
      result.replaceChildren();
      if (mode === 'time' && matcher) {
        const s = summariseTime(matcher);
        result.append(h('div', { class: 'card stack' }, h('h2', {}, 'How it went'), ...s.lines.map((l) => h('p', {}, l)), h('p', { class: 'hint' }, 'Bars marked dim on the lane are the ones that did not land. Slow it down and go again.')));
      } else if (mode === 'wait' && waiter) {
        result.append(h('div', { class: 'card stack' }, h('h2', {}, 'How it went'), ...summariseWait(waiter).map((l) => h('p', {}, l))));
      }
      paintCtl();
    };
    const stop = () => { running = false; clearTimeout(endTimer); band.stop(); offNote(); matcher = null; waiter = null; pos = 0; result.replaceChildren(); status.textContent = ''; paintCtl(); };

    const begin = () => {
      if (running) { if (mode === 'hear') stop(); else finish(); return; }
      if (!score.targets.length) return;
      result.replaceChildren();
      const bm = beatMs();
      band.volume = app.settings.bandVolume;
      offNote();
      if (mode === 'wait') {
        waiter = new Waiter(score); matcher = null; running = true; pos = score.targets[0].beat;
        offNote = app.onNote((n) => {
          if (!n.on || !waiter) return;
          const r = waiter.press(n.note);
          if (waiter.done && r === 'advance') { window.setTimeout(finish, 500); }
        });
      } else if (mode === 'time') {
        waiter = null; matcher = new Matcher(score, bm);
        const first = band.clicks(clickOn ? 4 + Math.ceil(score.totalBeats) : 4, bpm());
        start = first + 4 * bm; running = true; pos = -4;
        offNote = app.onNote((n) => { if (n.on && matcher) matcher.press(n.note, n.t - start); });
        endTimer = window.setTimeout(finish, 4 * bm + score.totalBeats * bm + 700);
      } else {
        waiter = null; matcher = null;
        const lead = 600;
        const len = band.playTake(score.targets.flatMap((t) => t.notes.map((note) => ({ note, at: lead + t.beat * bm, dur: Math.max(120, t.beats * bm * 0.92), vel: 78 }))));
        start = performance.now() + lead + 80 + band.latency() * 1000;
        running = true; pos = -lead / bm;
        endTimer = window.setTimeout(() => { running = false; band.stop(); paintCtl(); }, len + 400);
      }
      last = performance.now();
      paintCtl();
    };

    const rebuild = () => { stop(); score = scoreOf(p, [from, to], hand); pos = 0; void paintStrip(); };
    const noNotes = !score.targets.length;
    const goRow = h('div', { class: 'row' });
    function paintCtl() {
      goRow.replaceChildren(button(running ? 'Stop' : mode === 'hear' ? 'Play it' : 'Start', { kind: 'primary', onclick: begin }));
      const hasLh = p.bars.some((b) => b.lh.trim());
      ctl.replaceChildren(
        segmented([{ value: 'rh', label: 'Right' }, ...(hasLh ? [{ value: 'lh', label: 'Left' }, { value: 'both', label: 'Both' }] : [])], hand, (v) => { hand = v as Hand; rebuild(); },'Hand'),
        segmented([{ value: 'hear', label: 'Watch' }, { value: 'time', label: 'Keep time' }, { value: 'wait', label: 'Wait for me' }], mode, (v) => { mode = v as Mode; stop(); }, 'Mode'),
        h('p', { class: 'hint' }, mode === 'hear' ? 'The app plays it and the notes scroll by. Nothing is judged.'
          : mode === 'time' ? 'A one-bar count-in, then play along. Each note lights as you hit it, close to where it is written.'
          : 'The score waits on the next note until you play it. No clock, no rush.'),
        h('div', { class: 'chips' }, SPEEDS.map((s) => chip(`${s}%`, { selected: s === speed, onclick: () => { speed = s; stop(); } })),
          ...(mode === 'time' ? [chip(clickOn ? 'Click on' : 'Click off', { selected: clickOn, onclick: () => { clickOn = !clickOn; paintCtl(); } })] : [])),
        h('p', { class: 'hint' }, `${bpm()} BPM. Sound is through the phone's speaker, never MIDI out.`));
    }

    page.append(
      h('a', { class: 'back', href: `#/play/piece/${p.id}` }, `← ${p.title}`),
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.key} · ${p.time} · bars ${from}–${to}`), h('h1', {}, 'Play along')),
      noNotes ? emptyState('This section has no notes for that hand. Pick another hand, or other bars.') : status,
      wrap, goRow, heard, result, ctl);
    void paintStrip();
    last = performance.now();
    raf = requestAnimationFrame(frame);
    paintCtl();
  }
  return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(endTimer); offNote(); band.stop(); };
}
