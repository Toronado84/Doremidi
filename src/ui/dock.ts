// The dock (B5.9): [Record] [Tempo − slider +] [Click] [More]. Always the same strip.
import { app } from '../app.ts';
import { LEVEL, TEMPO } from '../core/slider.ts';
import { band } from '../io/band.ts';
import { recorder } from '../io/recorder.ts';
import { h, toast } from './dom.ts';
import { icon } from './icons.ts';
import { button, toggle } from './kit/controls.ts';
import { openSheet } from './kit/sheet.ts';
import { slider, tapTempoButton } from './kit/slider.ts';

const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function playDock(): { el: HTMLElement; dispose: () => void; clickBtn: HTMLButtonElement } {
  const time = h('span', { class: 'rec-time', 'aria-live': 'off' }, 'Ready');
  const rec = button('Record', { kind: 'record', icon: 'record', label: 'Record a take', onclick: () => void toggleRec() });
  rec.setAttribute('aria-pressed', 'false');
  const tempo = slider(TEMPO, {
    label: 'Tempo', value: app.settings.fallbackTempo,
    onChange: (v) => { void app.updateSettings({ fallbackTempo: v }); if (app.metronome) app.setMetronome(true); },
  });
  const clickBtn = button('Click', { kind: 'secondary', icon: 'metronome', onclick: () => { app.setMetronome(!app.metronome); paint(); } });
  const more = button('More', { kind: 'secondary', icon: 'more', onclick: () => moreSheet() });
  const el = h('section', { class: 'dock', 'aria-label': 'Controls' },
    h('div', { class: 'dock-rec' }, rec, time), tempo.el, clickBtn, more);

  const paint = () => {
    const on = recorder.active;
    rec.setAttribute('aria-pressed', String(on));
    rec.setAttribute('aria-label', on ? 'Stop the take' : 'Record a take');
    rec.replaceChildren(icon(on ? 'stop' : 'record'));
    time.textContent = on ? mmss(recorder.elapsedMs) : 'Ready';
    clickBtn.setAttribute('aria-pressed', String(!!app.metronome));
  };

  async function toggleRec() {
    if (recorder.active) {
      const t = await recorder.stop();
      if (t) toast(`Take kept · ${mmss(t.durationMs)}`, { label: 'Open', onclick: () => { location.hash = `#/take/${encodeURIComponent(t.id)}`; } });
      else toast('Nothing was played, so nothing was kept');
    } else {
      band.ensure(); // a tap has happened: audio may start
      await recorder.start({ kind: 'free', mode: 'freetime', tempo: app.settings.fallbackTempo, settings: { latencyMs: app.settings.latencyMs, jitterFloorMs: app.settings.timing?.floorMs ?? 0, band: false } });
    }
    paint();
  }

  const moreSheet = () => {
    const level = slider(LEVEL, { label: 'Band level', value: Math.round(app.settings.bandVolume * 100), onChange: (v) => { void app.updateSettings({ bandVolume: v / 100 }); band.volume = v / 100; } });
    openSheet({ title: 'More', eyebrow: 'Play', detent: 'half', body: [
      h('div', { class: 'kit-row' }, tapTempoButton((bpm) => { void app.updateSettings({ fallbackTempo: bpm }); tempo.set(bpm); if (app.metronome) app.setMetronome(true); }), h('span', { class: 'hint' }, 'Tap along to set the tempo.')),
      level.el,
      toggle('Focus mode', 'Bars slide away three seconds after your last touch.', app.settings.focusMode, (b) => void app.updateSettings({ focusMode: b })),
      h('a', { class: 'btn secondary', href: '#/drawer/diagnostics' }, 'MIDI and audio inputs'),
    ] });
  };

  const timer = window.setInterval(paint, 250);
  const off = recorder.onChange(paint);
  paint();
  return { el, clickBtn, dispose: () => { clearInterval(timer); off(); } };
}
