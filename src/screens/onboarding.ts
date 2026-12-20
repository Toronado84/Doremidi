// Onboarding (Amendment 3): five skippable screens. Connect, calibrate, see
// Resolve, tell me how you like it, choose the first Set. Shown once; Settings can run it again.
import { app } from '../app.ts';
import { chunkById, CHUNKS } from '../core/chunks.ts';
import { median } from '../core/mastery.ts';
import { midi } from '../io/midi.ts';
import { band } from '../io/band.ts';
import { pitchClass } from '../core/notes.ts';
import { saveSet } from '../store/library.ts';
import { h } from '../ui/dom.ts';
import { segmented, toggle } from '../ui/kit/controls.ts';
import { Piano } from '../ui/piano.ts';
import { connectMidi } from './shared.ts';
import { currentSet } from './today.ts';
import { keyLabel } from './woodshed.ts';

export function mountOnboarding(root: HTMLElement, done: () => void): () => void {
  let i = 0;
  let cleanup: (() => void) | null = null;
  const dots = h('div', { class: 'stepdots' }, [0, 1, 2, 3, 4].map(() => h('i')));
  const body = h('div', { class: 'ob-body' });
  const skip = h('button', { class: 'ghost', onclick: () => finish() }, 'Skip');
  const next = h('button', { class: 'primary', onclick: () => show(i + 1) }, 'Next');
  root.replaceChildren(h('div', { class: 'onboarding' },
    h('header', { class: 'row' }, h('span', { class: 'eyebrow' }, 'Second Ear'), h('span', { class: 'spacer' }), dots, skip),
    body,
    h('footer', { class: 'row' }, h('span', { class: 'spacer' }), next)));

  const finish = async () => {
    cleanup?.();
    band.stop();
    await app.updateSettings({ onboarded: true });
    done();
  };

  const show = (n: number) => {
    cleanup?.();
    cleanup = null;
    if (n > 4) { void finish(); return; }
    i = n;
    [...dots.children].forEach((d, j) => (d.className = j < i ? 'done' : j === i ? 'now' : ''));
    next.textContent = i === 4 ? 'Start' : 'Next';
    const v: { el: HTMLElement; stop?: () => void } = [connect, calibrate, resolve, prefs, firstSet][i]();
    body.replaceChildren(v.el);
    cleanup = v.stop ?? null;
  };

  // 1 · Connect
  const connect = () => {
    const state = h('p', { class: 'paper' });
    const btn = h('button', { class: 'primary', onclick: () => void connectMidi(true) }, 'Connect MIDI');
    const off = midi.onStatus((s) => {
      if (s.state === 'ready' && s.ports.length) { state.textContent = `Listening to ${s.ports.map((p) => p.name).join(', ')}.`; btn.hidden = true; }
      else if (s.state === 'ready') state.textContent = 'MIDI is allowed, but no input is connected. Plug in or pair the piano, then tap Connect again.';
      else if (s.state === 'denied') state.textContent = `MIDI was refused: ${s.message}`;
      else if (s.state === 'unsupported') state.textContent = 'This browser has no Web MIDI. Use Chrome on the Pixel.';
      else state.textContent = 'Not connected yet.';
    });
    return { el: h('section', { class: 'ob-card' },
      h('h1', {}, 'Connect your piano'),
      h('p', {}, 'The app only listens. It never sends anything to the piano or the rig.'),
      state, btn), stop: off };
  };

  // 2 · Calibrate: tap along with the clicks so the grid matches what you hear.
  const calibrate = () => {
    const BPM = 90, N = 12, LEAD = 4;
    const beat = 60000 / BPM;
    const out = h('p', { class: 'paper' }, `Now ${app.settings.latencyMs >= 0 ? '+' : ''}${app.settings.latencyMs} ms.`);
    const pad = h('button', { class: 'tap-pad', 'aria-label': 'Tap here on each click' }, 'Tap');
    let g0 = 0;
    const taps: number[] = [];
    let timer = 0;
    const tap = (t: number) => {
      if (!g0 || t < g0 + (LEAD - 0.5) * beat) return;
      taps.push(t);
      pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
    };
    pad.addEventListener('pointerdown', (e) => tap(e.timeStamp));
    const offNote = app.onNote((n) => { if (n.on) tap(n.t); });
    const go = () => {
      taps.length = 0;
      g0 = band.clicks(N, BPM);
      out.textContent = `Listen for ${LEAD}, then tap (or play any key) on the next ${N - LEAD}.`;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const offs = taps.map((t) => { const k = Math.round((t - g0) / beat); return t - (g0 + k * beat); }).filter((o) => Math.abs(o) < beat / 3);
        if (offs.length < 5) { out.textContent = `Only ${offs.length} taps landed near a click. Try again.`; return; }
        const m = Math.round(median(offs)!);
        const next = Math.max(-400, Math.min(400, app.settings.latencyMs + m));
        void app.updateSettings({ latencyMs: next });
        out.textContent = `${offs.length} taps, median ${m >= 0 ? '+' : ''}${m} ms from the clicks. Offset now ${next >= 0 ? '+' : ''}${next} ms.`;
      }, g0 - performance.now() + N * beat + 400);
    };
    return { el: h('section', { class: 'ob-card' },
      h('h1', {}, 'Calibrate'),
      h('p', {}, 'Phones and Bluetooth delay sound. Tap along so the app judges your timing against the beat you hear.'),
      h('div', { class: 'row' }, h('button', { onclick: go }, 'Play clicks')),
      pad, out), stop: () => { offNote(); clearTimeout(timer); band.stop(); } };
  };

  // 3 · See Resolve: play a chord (or watch one) snap onto the keys.
  const resolve = () => {
    const piano = new Piano(48, 72);
    const demo = [52, 55, 59, 62]; // E G B D: Cmaj9 without the root, as a demo
    const play = () => {
      piano.render(demo.map((n) => ({ note: n, state: 'chord', degree: ['3', '5', '7', '9'][[4, 7, 11, 2].indexOf(pitchClass(n))] })), 0);
      piano.resolve(demo);
      band.chord(demo);
    };
    const off = app.onNote(() => {
      const held = app.sounding().map((x) => x.note);
      piano.fit(held);
      piano.render(held.map((n) => ({ note: n, state: 'chord', degree: null })), null);
      if (held.length >= 3) piano.resolve(held);
    });
    setTimeout(play, 350);
    return { el: h('section', { class: 'ob-card' },
      h('h1', {}, 'Resolve'),
      h('p', {}, 'When a chord lands, the notes snap onto their keys and a thin line draws through them. Play any three-note chord.'),
      piano.svg,
      h('div', { class: 'row' }, h('button', { onclick: play }, 'Show me again'))), stop: off };
  };

  // 4 · Tell me how you like it (B6.9): how much to say, whether to ask, when you play.
  const prefs = () => {
    const s = app.settings;
    return { el: h('section', { class: 'ob-card' },
      h('h1', {}, 'Tell me how you like it'),
      h('p', {}, 'You can change all of this later in Settings.'),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'How much should I say after a take?'),
        segmented([{ value: 'short', label: 'Short' }, { value: 'normal', label: 'Normal' }, { value: 'full', label: 'Full' }], s.feedback, (v) => void app.updateSettings({ feedback: v }), 'Feedback detail')),
      toggle('Ask me a question after a take', 'What you felt can say what the numbers cannot.', s.askAfterTake, (b) => void app.updateSettings({ askAfterTake: b })),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'When do you usually play?'),
        segmented([{ value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'evening', label: 'Evening' }, { value: 'varies', label: 'Varies' }], s.usualTime, (v) => void app.updateSettings({ usualTime: v }), 'Time of day'))) };
  };

  // 5 · Choose the first Set
  const firstSet = () => {
    const box = h('div', { class: 'ob-set' }, h('p', { class: 'dim' }, 'Working out a Set…'));
    void currentSet().then((set) => {
      const pick = (id: string) => async () => { await saveSet({ ...set, chunk: id, source: 'alex' }); set.chunk = id; paint(); };
      const paint = () => box.replaceChildren(
        h('p', {}, `Keys this week: ${set.keys.map(keyLabel).join(' and ')}. Chunk: ${chunkById(set.chunk)?.name}.`),
        h('span', { class: 'lbl' }, 'Pick the chunk to start with'),
        h('div', { class: 'swap' }, CHUNKS.slice(0, 5).map((c) => h('button', { class: 'chip', 'aria-pressed': String(c.id === set.chunk), onclick: pick(c.id) }, c.name))));
      paint();
    });
    return { el: h('section', { class: 'ob-card' },
      h('h1', {}, 'Your first Set'),
      h('p', {}, 'Each week: one chapter, one tune, one chunk, one phrase, two keys. Every session is built from it.'),
      box) };
  };

  show(0);
  return () => { cleanup?.(); band.stop(); };
}
