// Live, Stage 0 version: shows the notes Alex is sounding, big enough to read
// from the music stand. Chord symbols arrive with the Ear in Stage 1.
import { app } from '../app.ts';
import { noteLabel, noteName } from '../core/notes.ts';
import { h, rafThrottle } from '../ui/dom.ts';
import { midi } from '../io/midi.ts';

export function mountLive(root: HTMLElement): () => void {
  const big = h('div', { class: 'big idle', 'aria-live': 'polite' }, 'Play');
  const nums = h('div', { class: 'nums' });
  const notes = h('div', { class: 'notes' });
  const bpm = h('div', { class: 'v none' }, '—');
  const pedal = h('div', { class: 'v none' }, 'UP');
  const bass = h('div', { class: 'v none' }, '—');
  const input = h('div', { class: 'v small' }, '—');

  root.append(
    h('div', { class: 'live' },
      h('section', { class: 'stage rise' },
        h('div', { class: 'eyebrow' }, 'Stage 0 · Listening'),
        big, nums, notes),
      h('aside', { class: 'side' },
        h('div', { class: 'panel rise' },
          h('div', { class: 'stat' }, h('span', { class: 'lbl' }, 'BPM'), bpm),
          h('div', { class: 'stat' }, h('span', { class: 'lbl' }, 'Pedal'), pedal),
          h('div', { class: 'stat wide' }, h('span', { class: 'lbl' }, 'Backing bass'), bass),
          h('div', { class: 'stat wide' }, h('span', { class: 'lbl' }, 'MIDI input'), input),
        ),
      ),
    ),
  );

  const draw = rafThrottle(() => {
    const o = { naming: app.settings.naming, accidentals: app.settings.accidentals };
    const sounding = app.sounding();
    const last = app.lastPlayerNote;
    if (last) {
      big.classList.remove('idle');
      big.textContent = noteName(last.note, o);
      nums.textContent = `${noteLabel(last.note, o)} · VEL ${last.vel} · CH ${last.ch}`;
    }
    notes.replaceChildren(...sounding.map((n) => h('span', {}, noteLabel(n.note, o))));
    pedal.textContent = app.sustain ? 'DOWN' : 'UP';
    pedal.classList.toggle('none', !app.sustain);
    const b = [...app.bass.values()].sort((x, y) => x.note - y.note)[0];
    bass.textContent = b ? noteLabel(b.note, o) : '—';
    bass.classList.toggle('none', !b);
    input.textContent = midi.activeNames().join(' + ') || 'Nothing connected · see Diag';
  });

  // Clock is not an app change event (too frequent), so poll it gently.
  const tick = setInterval(() => {
    const c = app.clock.state(performance.now());
    bpm.textContent = c.present && c.bpm ? c.bpm.toFixed(1) : 'NONE';
    bpm.classList.toggle('none', !c.present);
  }, 250);

  const off = app.onChange(draw);
  const offS = midi.onStatus(draw);
  draw();
  return () => { off(); offS(); clearInterval(tick); };
}
