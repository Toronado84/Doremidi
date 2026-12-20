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
import { Piano, type LitKey } from '../ui/piano.ts';
import { button, chip, emptyState, segmented } from '../ui/kit/controls.ts';
import type { Piece } from '../core/piece.ts';

type Mode = 'hear' | 'time' | 'wait';
const SPEEDS = [50, 70, 85, 100];

export function mountAlong(root: HTMLElement, arg: string | null): () => void {
  const page = h('div', { class: 'page along' });
  root.append(page);
  if (!document.getElementById('gem-hit')) { const d = document.createElement('div'); d.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="note-glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur in="SourceGraphic" stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></svg>'; document.body.append(d.firstChild!); }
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

    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const strip = h('div', { class: 'strip' });
    const halo = h('div', { class: 'halo', 'aria-hidden': 'true' });
    const beam = h('div', { class: 'nowline', 'aria-hidden': 'true' });
    const clip = h('div', { class: 'strip-clip' }, strip);
    const pool = [0, 1, 2, 3].map(() => h('div', { class: 'receptor', hidden: true, 'aria-hidden': 'true' }));
    const wrap = h('div', { class: 'strip-wrap' }, clip, halo, beam, ...pool);
    let recId = -2;
    const status = h('p', { class: 'counter mono grow', 'aria-live': 'off' }, '');
    const threadFill = h('i', {});
    const act = button('Start', { kind: 'primary', class: 'act', onclick: () => begin() });
    const heard = h('p', { class: 'hint mono keys-say' }, '');
    const lo = Math.floor((score.lo - 1) / 12) * 12, hi = lo + 12 * Math.max(2, Math.ceil((score.hi - lo + 1) / 12));
    const wide = score.hi - score.lo > 34;
    let pLo = wide ? Math.floor((score.lo - 1) / 12) * 12 : lo;
    const piano = new Piano(pLo, wide ? pLo + 36 : hi);
    const stage = h('section', { class: 'stage' },
      h('div', { class: 'stage-top' }, status, h('div', { class: 'sthread', 'aria-hidden': 'true' }, threadFill), act),
      wrap, h('div', { class: 'stage-keys' }, piano.svg as unknown as HTMLElement, heard));
    const result = h('div', { class: 'stack' });
    const ctl = h('div', { class: 'stack' });
    const trail: boolean[] = [];
    let litSig = '';
    let st: Strip | null = null, noteTarget: number[] = [], applied: string[] = [], pastOn: boolean[] = [], curEl: HTMLElement | null = null, curN = -1;
    const sc = () => 62 * (st?.scale ?? 1.5);   // px per beat, outside the drawn range
    const nowX = () => Math.min(150, Math.round(wrap.clientWidth * 0.3));

    const paintStrip = async () => {
      strip.textContent = 'Drawing the staff…';
      try {
        const { drawStrip } = await import('../ui/staff.ts');
        if (!alive) return;
        st = await drawStrip(strip, p, from, to, hand, window.innerHeight < 500 ? (hand === 'both' ? 0.95 : 1.15) : hand === 'both' ? 1.3 : 1.7);
        curEl = h('div', { class: 'curbar' }); strip.append(curEl); curN = -1;
        wrap.style.height = `${Math.ceil(st.height)}px`;
        noteTarget = st.notes.map((nn) => score.targets.findIndex((t) => Math.abs(t.beat - nn.beat) < 1e-6));
        applied = st.notes.map(() => ''); pastOn = st.notes.map(() => false);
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
        const gone = running && i >= 0 && score.targets[i].beat < pos - 1.1;
        if (gone !== pastOn[k]) { pastOn[k] = gone; nn.els.forEach((el) => el.classList.toggle('past', gone)); }
        let s2 = 'pending';
        if (i >= 0) {
          if (matcher) s2 = matcher.statusOf(i);
          else if (waiter) s2 = i < waiter.i ? 'hit' : i === waiter.i ? 'now' : 'pending';
          else if (running && score.targets[i].beat <= pos) s2 = 'hit';
          if (s2 === 'pending' && running) { const d = score.targets[i].beat - (waiter?.current ? waiter.current.beat : pos); if (d > -0.2 && d < 1.6) s2 = 'near'; }
        }
        if (s2 !== applied[k]) {
          const was = applied[k];
          nn.els.forEach((el) => { el.classList.remove('st-hit', 'st-part', 'st-miss', 'st-now', 'st-near', 'fresh'); if (s2 !== 'pending') el.classList.add(`st-${s2}`); });
          applied[k] = s2;
          if (s2 === 'hit' && was !== 'hit' && running && mode !== 'hear') { bloom(nn.els[0]); nn.els.forEach((el) => { el.classList.add('fresh'); window.setTimeout(() => el.classList.remove('fresh'), 900); }); trail.push(true); }
          else if ((s2 === 'miss' || s2 === 'part') && was !== 'miss' && was !== 'part') trail.push(false);
        }
      });
      // the line breathes with the beat, and the halo behind it follows how the last few notes went
      const ph = ((pos % 1) + 1) % 1;
      beam.style.opacity = (running && mode !== 'wait' && !calm ? 0.6 + 0.4 * Math.pow(1 - ph, 3) : 0.8).toFixed(2);
      const rec = trail.slice(-4);
      halo.style.opacity = (rec.length ? 0.35 + 0.65 * (rec.filter(Boolean).length / rec.length) : 0.55).toFixed(2);
      threadFill.style.width = `${Math.max(0, Math.min(100, mode === 'wait' && waiter ? (waiter.i / Math.max(1, score.targets.length)) * 100 : (pos / Math.max(1, score.totalBeats)) * 100)).toFixed(1)}%`;
      // the keyboard: dashed outlines for what comes next, teal for what is sounding
      const lit: LitKey[] = [];
      const upNext = score.targets.find((t) => t.beat >= (waiter?.current ? waiter.current.beat - 0.01 : pos - 0.2));
      if (running && upNext && upNext.beat - pos < 2.2) for (const n of upNext.notes) lit.push({ note: n, state: 'target', degree: null });
      const sounding = mode === 'hear' ? (running ? score.targets.filter((t) => t.beat <= pos && pos < t.beat + t.beats).flatMap((t) => t.notes) : []) : app.sounding().map((k) => k.note);
      for (const n of sounding) { const j = lit.findIndex((q) => q.note === n); const key: LitKey = { note: n, state: 'chord', degree: noteName(n, flats).replace(/\d/, '') }; if (j >= 0) lit[j] = key; else lit.push(key); }
      if (wide && lit.length) {
        const mid = lit.reduce((a, q) => a + q.note, 0) / lit.length;
        if (mid < pLo + 5 || mid > pLo + 31) { pLo = Math.max(Math.floor((score.lo - 1) / 12) * 12, Math.floor((mid - 18) / 12) * 12); piano.show(pLo, pLo + 36); litSig = ''; }
      }
      const sig = lit.map((q) => `${q.note}${q.state}`).join(',');
      if (sig !== litSig) { litSig = sig; piano.render(lit, null); }
      // strike zone: a ring on the line where the next note will land
      const nextId = upNext && running && upNext.beat - pos < 2.2 ? upNext.id : -1;
      if (nextId !== recId) {
        recId = nextId;
        const wr = wrap.getBoundingClientRect();
        pool.forEach((r, k) => {
          const el = nextId >= 0 ? st!.notes.find((q) => Math.abs(q.beat - upNext!.beat) < 1e-6)?.els[0] : undefined;
          const ys = el ? [...(st!.notes.find((q) => Math.abs(q.beat - upNext!.beat) < 1e-6)?.els ?? [])].map((e) => { const b = e.getBoundingClientRect(); return b.top - wr.top + b.height / 2; }) : [];
          r.hidden = k >= ys.length;
          if (!r.hidden) r.style.top = `${Math.round(ys[k])}px`;
        });
      }
      const held = app.sounding().map((k) => noteName(k.note, flats)).join('  ');
      if (heard.textContent !== held) heard.textContent = held;
      status.textContent = pos < 0 ? `Count-in ${Math.ceil(-pos)}` : cur ? `Bar ${cur.n} · bars ${from}–${to}` : '';
    };

    /** A soft ring that opens and fades where a note was just hit. */
    const bloom = (el: Element | undefined) => {
      if (!el || calm) return;
      const r = el.getBoundingClientRect(), sr = strip.getBoundingClientRect();
      const b = h('div', { class: 'burst', style: `left:${Math.round(r.left - sr.left + r.width / 2)}px;top:${Math.round(r.top - sr.top + r.height / 2)}px` });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.4; b.append(h('i', { class: 'spark', style: `--dx:${Math.round(Math.cos(a) * 34)}px;--dy:${Math.round(Math.sin(a) * 30 - 10)}px` })); }
      strip.append(b);
      window.setTimeout(() => b.remove(), 900);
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
    const stop = () => { running = false; clearTimeout(endTimer); band.stop(); offNote(); matcher = null; waiter = null; pos = 0; trail.length = 0; result.replaceChildren(); status.textContent = ''; applied = (st?.notes ?? []).map(() => 'x'); paintCtl(); };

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
          if (waiter.done && r === 'advance') { window.setTimeout(finish, 700); }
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
      last = performance.now(); trail.length = 0;
      paintCtl();
    };

    const rebuild = () => { stop(); score = scoreOf(p, [from, to], hand); pos = 0; void paintStrip(); };
    const noNotes = !score.targets.length;
    function paintCtl() {
      act.className = `btn ${running ? 'secondary' : 'primary'} act`;
      (act.querySelector('span') as HTMLElement).textContent = running ? 'Stop' : mode === 'hear' ? 'Play' : result.childElementCount ? 'Again' : 'Start';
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
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.key} · ${p.time} · bars ${from}–${to}`), h('h1', {}, p.title)),
      noNotes ? emptyState('This section has no notes for that hand. Pick another hand, or other bars.') : '',
      h('div', { class: 'along-grid' }, stage, h('div', { class: 'stack' }, result, ctl)));
    void paintStrip();
    piano.render([], null);
    last = performance.now();
    raf = requestAnimationFrame(frame);
    paintCtl();
  }
  return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(endTimer); offNote(); band.stop(); };
}
