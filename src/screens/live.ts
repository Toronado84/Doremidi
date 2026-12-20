// Play: the live screen. The chord as a lead-sheet symbol, its guide tones and
// one line of theory, a focused piano that lights up, the progression so far,
// voice leading from the last chord, and the timing field.
import { app } from '../app.ts';
import { detectChord, noteRole, degreeIn, type Chord } from '../core/chords.ts';
import type { ChordEvent, EarEvent } from '../core/ear.ts';
import { guideTones, lessonFor } from '../core/learn.ts';
import { pcName, noteLabel, pitchClass } from '../core/notes.ts';
import { fmtOffset, summarise, type Placement } from '../core/timing.ts';
import type { VoiceLeading } from '../core/voicing.ts';
import { midi } from '../io/midi.ts';
import { openAsk } from '../ui/ask.ts';
import { Circle, FIFTHS } from '../ui/circle.ts';
import { keyPc, type Key } from '../core/theory.ts';
import { h, rafThrottle } from '../ui/dom.ts';
import { Piano, type LitKey } from '../ui/piano.ts';
import { playDock } from '../ui/dock.ts';
import { TimingField } from '../ui/timingfield.ts';

const NS = 'http://www.w3.org/2000/svg';

/** Lead-sheet setting: root large, "m" on the line, extensions raised. */
export function symbolEl(chord: Chord, acc: 'flat' | 'sharp'): HTMLElement {
  const root = pcName(chord.root, acc);
  let body = chord.body;
  let mid = '';
  if (body.startsWith('m') && !body.startsWith('m∆')) { mid = 'm'; body = body.slice(1); }
  else if (body.startsWith('m∆')) { mid = 'm'; body = body.slice(1); }
  return h('span', { class: 'sym' },
    h('span', { class: 'sym-root' }, root),
    mid ? h('span', { class: 'sym-mid' }, mid) : '',
    body ? h('sup', { class: 'sym-ext' }, body) : '',
    chord.slash !== null ? h('span', { class: 'sym-slash' }, `/${pcName(chord.slash, acc)}`) : '',
  );
}

function threads(lead: VoiceLeading): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 64');
  svg.setAttribute('class', 'threads');
  const all = lead.moves.flatMap((m) => [m.from, m.to]);
  const lo = Math.min(...all) - 1;
  const hi = Math.max(...all) + 1;
  const y = (n: number) => 58 - ((n - lo) / Math.max(1, hi - lo)) * 52;
  for (const m of lead.moves) {
    const p = document.createElementNS(NS, 'path');
    const y1 = y(m.from);
    const y2 = y(m.to);
    p.setAttribute('d', `M12 ${y1} C60 ${y1} 60 ${y2} 108 ${y2}`);
    p.setAttribute('class', m.seventhToThird ? 'res' : m.dist > 4 ? 'jump' : m.dist === 0 ? 'hold' : 'step');
    svg.append(p);
    for (const [cx, cy] of [[12, y1], [108, y2]]) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', String(cx));
      c.setAttribute('cy', String(cy));
      c.setAttribute('r', '3');
      svg.append(c);
    }
  }
  return svg;
}

export function mountLive(root: HTMLElement): () => void {
  const acc = () => app.settings.accidentals;
  const o = () => ({ naming: app.settings.naming, accidentals: app.settings.accidentals });
  const piano = new Piano();
  const field = new TimingField();

  const symbol = h('div', { class: 'symbol idle', 'aria-live': 'polite' }, h('span', { class: 'sym' }, h('span', { class: 'sym-root' }, 'Play')));
  const alt = h('div', { class: 'alt' });
  const voicing = h('div', { class: 'voicing' });
  const guides = h('div', { class: 'guides' });
  const lesson = h('p', { class: 'lesson' }, 'Play a chord. The Ear names it, shows its guide tones and how it is voiced.');
  const prog = h('ol', { class: 'prog', 'aria-label': 'Progression' });
  const moveBody = h('div', { class: 'move-body' }, h('p', { class: 'dim' }, 'Play two chords to see the voices move.'));
  const timeBody = h('div', { class: 'time-body' });
  const tempo = h('button', { class: 'chip tempo' });
  const beats = h('span', { class: 'beats' }, h('i'), h('i'), h('i'), h('i'));
  const midiChip = h('a', { class: 'chip', href: '#/drawer/diagnostics' });
  // The circle of fifths: where the last few roots sit, threaded in order.
  const circle = new Circle('small');
  const roots: Key[] = [];
  const drawCircle = (pc: number) => {
    const k = FIFTHS.find((x) => keyPc(x) === pc)!;
    if (roots.at(-1) !== k) roots.push(k);
    if (roots.length > 4) roots.shift();
    circle.show(roots, { now: k, arrows: roots.length > 1 });
  };

  tempo.addEventListener('click', () => {
    if (app.clock.grid(performance.now())) return;
    app.setMetronome(!app.metronome);
    field.clear();
    drawTempo();
  });

  const dock = playDock();
  root.append(
    h('div', { class: 'play' },
      h('header', { class: 'topbar' },
        h('span', { class: 'eyebrow' }, 'Free play'),
        h('span', { class: 'spacer' }),
        h('span', { class: 'tempo-wrap' }, beats, tempo),
        midiChip),
      h('section', { class: 'chordbox rise' }, symbol, alt, voicing, guides, lesson, prog),
      h('section', { class: 'keys rise' }, piano.svg),
      dock.el,
      h('section', { class: 'timing rise' }, field.el),
      h('aside', { class: 'side rise' },
        h('div', { class: 'card move' }, h('span', { class: 'lbl' }, 'Voice leading'), moveBody),
        h('div', { class: 'card time timecard' }, h('span', { class: 'lbl' }, 'Time'), timeBody),
        h('div', { class: 'card circle-card' }, h('span', { class: 'lbl' }, 'Circle of fifths'), circle.svg),
        h('button', { class: 'primary ask', onclick: openAsk }, h('span', { class: 'ask-glyph', 'aria-hidden': 'true' }, '✳'), 'Ask Claude')),
    ),
  );

  // ---------- Chord display, from Ear events ----------
  let current: ChordEvent | null = app.ear.take?.events.filter((e): e is ChordEvent => e.kind === 'chord').at(-1) ?? null;
  const showChord = (ev: ChordEvent | null) => {
    if (!ev) return;
    symbol.classList.remove('idle');
    symbol.classList.remove('swap');
    void symbol.offsetWidth;
    symbol.classList.add('swap');
    if (ev.chord) {
      const c = ev.chord;
      symbol.replaceChildren(symbolEl(c, acc()));
      drawCircle(c.root);
      alt.textContent = c.alt ? `also ${c.alt}` : c.rootFromBass ? `root ${pcName(c.root, acc())} from the bass` : '';
      voicing.textContent = ev.voicing?.label ?? '';
      const gt = guideTones(c);
      guides.replaceChildren(
        h('span', { class: 'lbl' }, 'Guide tones'),
        ...(gt.length ? gt.map((g) => h('span', { class: 'gt' }, h('b', {}, pcName(g.pc, acc())), h('em', {}, g.degree))) : [h('span', { class: 'dim' }, 'no 3rd or 7th')]),
      );
      const l = lessonFor(c, ev.voicing);
      lesson.replaceChildren(l.text, l.chapter ? h('span', { class: 'chap' }, `Levine ${l.chapter}`) : '');
    } else {
      symbol.replaceChildren(h('span', { class: 'sym' }, h('span', { class: 'sym-root small' }, ev.dyad ?? '')));
      alt.textContent = '';
      voicing.textContent = 'ADD A NOTE: THREE MAKE A CHORD';
      guides.replaceChildren();
    }
    drawProg();
    drawMove(ev.lead, ev);
  };

  const drawProg = () => {
    const chords = (app.ear.take?.events ?? []).filter((e): e is ChordEvent => e.kind === 'chord' && !!e.chord);
    const names: string[] = [];
    for (const c of chords) if (names.at(-1) !== c.chord!.symbol) names.push(c.chord!.symbol);
    prog.replaceChildren(...names.slice(-6).map((n, i, arr) => h('li', { class: i === arr.length - 1 ? 'now' : '' }, n)));
  };

  const drawMove = (lead: VoiceLeading | null, ev: ChordEvent) => {
    if (!lead || !ev.chord) return;
    const chords = (app.ear.take?.events ?? []).filter((e): e is ChordEvent => e.kind === 'chord' && !!e.chord);
    const prev = chords.at(-2)?.chord?.symbol ?? '';
    moveBody.replaceChildren(
      h('div', { class: 'move-names' }, h('span', {}, prev), h('span', { class: 'arrow' }, '→'), h('span', {}, ev.chord.symbol)),
      threads(lead),
      h('div', { class: 'move-stats' },
        h('span', {}, h('b', {}, String(lead.total)), ' st moved'),
        h('span', {}, h('b', {}, String(lead.common)), ' held'),
        h('span', { class: lead.seventhToThird ? 'res' : 'dim' }, lead.seventhToThird ? '7th → 3rd ✓' : '7th → 3rd —')),
    );
  };

  // ---------- Timing ----------
  const placements: Placement[] = [];
  const drawTime = () => {
    const g = app.grid();
    if (!placements.length) {
      timeBody.replaceChildren(h('p', { class: 'dim' }, g ? 'Play on the grid to see your timing.' : 'No grid yet. Start the metronome, or press play on the Digitakt.'));
      return;
    }
    const s = summarise(placements.slice(-16));
    const last = placements.at(-1)!;
    timeBody.replaceChildren(
      h('div', { class: 'big-num' }, fmtOffset(last.offsetMs)),
      h('div', { class: 'move-stats' },
        h('span', {}, h('b', {}, `${Math.round(s.onTime * 100)}%`), ' on time'),
        h('span', {}, s.trend),
        s.swing ? h('span', {}, h('b', {}, s.swing.toFixed(1)), ' swing') : ''),
    );
  };
  const onEar = (ev: EarEvent) => {
    if (ev.kind === 'chord') { current = ev; showChord(ev); }
    if (ev.place) {
      placements.push(ev.place);
      if (placements.length > 64) placements.shift();
      field.add(ev.place.offsetMs);
    }
    drawTime();
  };

  // ---------- Keys, on every MIDI change ----------
  const drawKeys = rafThrottle(() => {
    const notes = app.ear.sounding();
    const bass = app.ear.bassNote();
    const live = notes.length ? detectChord({ notes, bassNote: bass, accidentals: acc() }) : null;
    const context: Chord | null = live ?? app.ear.backingChord() ?? current?.chord ?? null;
    const lit: LitKey[] = notes.map((n) => {
      if (!context) return { note: n, state: 'plain', degree: pcName(pitchClass(n), acc()) };
      const clash = bass !== null && [1, 11].includes(Math.abs(n - bass) % 12) && Math.abs(n - bass) <= 11;
      return { note: n, state: clash ? 'avoid' : noteRole(context, pitchClass(n)), degree: degreeIn(context, n) };
    });
    piano.fit(notes);
    piano.render(lit, context && context.rootFromBass ? context.root : null);
    symbol.classList.toggle('held', notes.length > 0);
    piano.svg.setAttribute('aria-label', notes.length ? `Playing ${notes.map((n) => noteLabel(n, o())).join(', ')}` : 'Keyboard');
  });

  // ---------- Status ----------
  const drawTempo = () => {
    const g = app.clock.grid(performance.now());
    const c = app.clock.state(performance.now());
    if (g) tempo.textContent = `${g.bpm.toFixed(0)} BPM · CLOCK`;
    else if (c.present && c.bpm) tempo.textContent = `${c.bpm.toFixed(0)} BPM · PRESS PLAY`;
    else tempo.textContent = app.metronome ? `${app.metronome.bpm} BPM · STOP` : 'METRONOME';
    tempo.classList.toggle('on', !!g || !!app.metronome);
    const names = midi.activeNames();
    midiChip.replaceChildren(h('span', { class: `dot ${names.length ? 'on' : ''}` }), names.length ? shortName(names[0]) : 'NO MIDI');
  };
  // Beat dots step with the grid (no looping animation beside text).
  let beatTimer = 0;
  const stepBeat = () => {
    const g = app.grid();
    const dots = beats.querySelectorAll('i');
    if (g) {
      const idx = g.refTick + (performance.now() - g.refTime) / g.tickMs;
      const beat = Math.floor(idx / 24) % 4;
      dots.forEach((d, i) => d.classList.toggle('on', i === (beat + 4) % 4));
      beats.hidden = false;
    } else beats.hidden = true;
  };
  beatTimer = window.setInterval(() => { stepBeat(); }, 40);
  const statusTimer = window.setInterval(drawTempo, 500);

  const offEar = app.ear.onEvent(onEar);
  const offApp = app.onChange(drawKeys);
  const offMidi = midi.onStatus(drawTempo);
  if (current) showChord(current);
  drawKeys();
  drawTempo();
  drawTime();
  return () => { dock.dispose(); offEar(); offApp(); offMidi(); clearInterval(beatTimer); clearInterval(statusTimer); };
}

function shortName(n: string): string {
  const s = n.replace(/\b(MIDI|USB|Port|I\/O)\b/gi, ' ').replace(/[-\s]+/g, ' ').trim();
  return (s || n).slice(0, 14).toUpperCase();
}
