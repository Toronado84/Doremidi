// The Capability test ("What does my piano send?", 20 s) and the Timing test (60 s of steady
// eighths against the click). Both store their result in settings. [T] on the real piano.
import { app } from '../app.ts';
import { EventBuffer, decode } from '../core/capture/buffer.ts';
import { analyseCapability, capabilityText, timingTest, type CapabilityReport, type TimingResult } from '../core/capture/diagtests.ts';
import { classifyPort } from '../core/settings.ts';
import { band } from '../io/band.ts';
import { midi } from '../io/midi.ts';
import { h, toast } from './dom.ts';
import { button } from './kit/controls.ts';

const CAP_SECONDS = 20;
const TIMING_SECONDS = 60;
const TIMING_BPM = 120;

/** A thin bar that fills; no countdown, no pressure. */
function progress() {
  const bar = h('i', {});
  const label = h('span', { class: 'hint' });
  const el = h('div', { class: 'testprog', hidden: true }, h('div', { class: 'prog' }, bar), label);
  return { el, set(frac: number, text: string) { bar.style.width = `${Math.round(frac * 100)}%`; label.textContent = text; el.hidden = false; }, hide() { el.hidden = true; } };
}

export function capabilityPanel(): { el: HTMLElement; dispose: () => void } {
  const out = h('div', { class: 'grid' });
  const prog = progress();
  let timer = 0, off: (() => void) | null = null;
  const draw = (r: CapabilityReport | null) => {
    if (!r) { out.replaceChildren(h('p', { class: 'hint' }, 'Press Start, then play for 20 seconds: soft and hard notes, long and short, the sustain pedal (halfway too, if you can), the other pedals, and any bend or mod controls.')); return; }
    out.replaceChildren(
      h('dl', { class: 'kvlist' },
        h('dt', {}, 'Seen'), h('dd', {}, Object.entries(r.types).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing'),
        h('dt', {}, 'Velocity'), h('dd', {}, `${r.velocity.distinct} different values (${r.velocity.min} to ${r.velocity.max})`),
        h('dt', {}, 'Release velocity'), h('dd', {}, r.releaseVelocity),
        h('dt', {}, 'Sustain pedal'), h('dd', {}, r.sustain),
        h('dt', {}, 'Other'), h('dd', {}, [r.sostenuto && 'sostenuto', r.soft && 'soft pedal', r.modulation && 'modulation', r.aftertouch && 'aftertouch', r.pitchBend && 'pitch bend', r.programChange && 'program change'].filter(Boolean).join(', ') || 'none'),
        h('dt', {}, 'Clock'), h('dd', {}, r.clock.seen ? `yes${r.clock.bpm ? `, about ${r.clock.bpm} BPM` : ''}` : 'no'),
        h('dt', {}, 'Channels'), h('dd', {}, r.channels.join(', ') || 'none')),
      ...r.notes.map((n) => h('p', { class: 'note-amber' }, n)),
      r.skips.length ? h('div', {}, h('span', { class: 'lbl' }, 'The engine will skip'), h('ul', { class: 'plainlist' }, r.skips.map((x) => h('li', {}, x)))) : '',
      h('p', { class: 'hint' }, `Tested ${new Date(r.at).toLocaleString('en-GB')}.`),
      button('Copy report', { kind: 'secondary', icon: 'copy', onclick: async () => { try { await navigator.clipboard.writeText(capabilityText(r)); toast('Report copied'); } catch { toast('Copy failed'); } } }));
  };
  const start = button('Start', { kind: 'primary', onclick: () => run() });
  const run = () => {
    if (timer) return;
    const t0 = performance.now();
    const buf = new EventBuffer(t0);
    const ports = new Map<string, number>();
    const clockT: number[] = [];
    let sensing = false;
    off = midi.onRaw((ts, data, id, name) => {
      if (['self', 'avoid'].includes(classifyPort(name))) return;
      if (!ports.has(id)) ports.set(id, ports.size);
      if (data[0] === 0xf8) clockT.push(ts - t0);
      if (data[0] === 0xfe) sensing = true;
      buf.push(ts, data, ports.get(id)!);
    });
    start.disabled = true;
    timer = window.setInterval(() => {
      const el = (performance.now() - t0) / 1000;
      prog.set(Math.min(1, el / CAP_SECONDS), `${Math.floor(el)} s of ${CAP_SECONDS}`);
      if (el < CAP_SECONDS) return;
      clearInterval(timer); timer = 0; off?.(); off = null;
      const names = [...ports.keys()].map((id) => (midi.status.state === 'ready' ? midi.status.ports.find((p) => p.id === id)?.name : null) ?? id);
      const report = analyseCapability(decode(buf.snapshot()), names, CAP_SECONDS, Date.now(), { activeSensing: sensing, clockTicksMs: clockT });
      void app.updateSettings({ capability: report });
      prog.hide(); start.disabled = false; draw(report);
      toast('Capability test stored');
    }, 250);
  };
  draw(app.settings.capability);
  return {
    el: h('section', { class: 'panel rise' }, h('span', { class: 'lbl' }, 'What does my piano send?'), h('p', {}, `Twenty seconds of playing. The result is stored, and the engine only analyses what this piano sends.`), start, prog.el, out),
    dispose: () => { clearInterval(timer); off?.(); },
  };
}

export function timingPanel(): { el: HTMLElement; dispose: () => void } {
  const out = h('div', { class: 'grid' });
  const prog = progress();
  let timer = 0, off: (() => void) | null = null;
  const draw = (r: TimingResult | null, fail = false) => {
    if (fail) { out.replaceChildren(h('p', { class: 'note-amber' }, 'Fewer than 40 notes arrived. Play steady eighths for the whole minute and try again.')); return; }
    if (!r) { out.replaceChildren(h('p', { class: 'hint' }, `Press Start. A click plays at ${TIMING_BPM} BPM for a minute; play steady eighth notes (two to a click) on any key. The scatter of your notes is the floor for this phone and cable.`)); return; }
    out.replaceChildren(h('dl', { class: 'kvlist' },
      h('dt', {}, 'Jitter floor'), h('dd', {}, h('b', { class: 'num' }, `${r.floorMs} ms`)),
      h('dt', {}, 'Notes'), h('dd', {}, String(r.n)),
      h('dt', {}, 'Whole-chain offset'), h('dd', {}, `${Math.abs(r.biasMs)} ms ${r.biasMs > 0 ? 'late' : 'early'} (latency, not scatter)`)),
      h('p', { class: 'hint' }, `Timing differences under ${Math.max(8, Math.round(r.floorMs))} ms will not be reported as findings. Tested ${new Date(r.at).toLocaleString('en-GB')}.`));
  };
  const start = button('Start', { kind: 'primary', onclick: () => run() });
  const run = () => {
    if (timer) return;
    band.ensure();
    const slotBeats = TIMING_SECONDS * TIMING_BPM / 60;
    const first = band.clicks(slotBeats, TIMING_BPM);
    const onsets: number[] = [];
    off = midi.onEvent((e) => { if (e.kind === 'noteOn' && !e.src?.toLowerCase().includes('mixer')) onsets.push(e.t); });
    start.disabled = true;
    timer = window.setInterval(() => {
      const el = (performance.now() - first) / 1000;
      prog.set(Math.min(1, Math.max(0, el) / TIMING_SECONDS), el < 0 ? 'Get ready' : `${Math.floor(el)} s of ${TIMING_SECONDS}`);
      if (el < TIMING_SECONDS) return;
      clearInterval(timer); timer = 0; off?.(); off = null; band.stop();
      const res = timingTest(onsets.filter((t) => t >= first - 125 && t <= first + TIMING_SECONDS * 1000 + 125), TIMING_BPM, first);
      prog.hide(); start.disabled = false;
      if (res) { void app.updateSettings({ timing: res }); draw(res); toast('Timing test stored'); } else draw(null, true);
    }, 250);
  };
  draw(app.settings.timing);
  return {
    el: h('section', { class: 'panel rise' }, h('span', { class: 'lbl' }, 'Timing test'), h('p', {}, 'Sixty seconds of steady eighths against the click.'), start, prog.el, out),
    dispose: () => { clearInterval(timer); off?.(); band.stop(); },
  };
}
