// Settings: inputs, channel map, player channels, naming, session, export/import.
import { app } from '../app.ts';
import { noteLabel } from '../core/notes.ts';
import { parseProjectId } from '../core/askcard.ts';
import { DEFAULT_SETTINGS, type ChannelMap, type Settings } from '../core/settings.ts';
import { midi } from '../io/midi.ts';
import { audio } from '../io/audio.ts';
import { exportAll, importAll, validateExport } from '../store/db.ts';
import { h, toast } from '../ui/dom.ts';
import { connectMidi, setListen } from './shared.ts';
import { toggle } from '../ui/kit/controls.ts';
import { confirmSheet } from '../ui/kit/sheet.ts';

const ROLE_LABELS: [keyof ChannelMap, string][] = [
  ['bass', 'Backing bass · T-8'],
  ['chords', 'Backing chords · Hydrasynth'],
  ['synthS1', 'Synth · S-1'],
  ['digitone', 'Synth · Digitone II'],
  ['autoChannel', 'Digitakt auto channel'],
  ['pattern', 'Pattern changes (Program Change)'],
];

export function mountSettings(root: HTMLElement): () => void {
  const body = h('div', { class: 'grid settings' });
  root.append(
    h('header', { class: 'page-head' }, h('div', { class: 'eyebrow' }, 'Settings'), h('h1', {}, 'Set the room')),
    body);

  const render = () => {
    const s = app.settings;
    const group = (name: string, id: string, ...kids: Node[]) =>
      h('section', { class: 'sgroup', id: `g-${id}` }, h('h2', { class: 'sgroup-head' }, name), ...kids);
    body.replaceChildren(
      group('Input', 'input', inputsPanel(s), channelsPanel(s), playerPanel(s),
        panel('Timing and what the piano sends', h('p', {}, 'The jitter floor for this phone and cable, and what this piano does and does not send.'),
          h('a', { class: 'btn secondary', href: '#/drawer/diagnostics' }, 'Open the tests →'))),
      group('Feel', 'feel', feelPanel(s), namingPanel(s)),
      group('Teacher', 'teacher', sessionPanel(s), teacherPanel(s)),
      group('Display', 'display', displayPanel(s)),
      group('Data', 'data', h('section', { class: 'panel' }, h('span', { class: 'lbl' }, 'Your data'),
        h('p', {}, 'Export, import, storage and how long raw takes are kept.'), h('a', { class: 'btn secondary', href: '#/drawer/data' }, 'Open data →'))),
      group('About', 'about', panel('Second Ear', h('p', { class: 'dim mono' }, `Build ${__BUILD__}`),
        h('p', {}, 'Listen-only: this app never sends MIDI. It makes no network calls after the first load.'))),
    );
  };
  const off = app.onSettings(render);
  const offM = midi.onStatus(() => render());
  render();
  return () => { off(); offM(); };
}

function panel(title: string, ...children: (Node | string)[]) {
  return h('section', { class: 'panel' }, h('span', { class: 'lbl' }, title), ...children);
}

function field(label: string, control: Node, hint?: string) {
  return h('div', { class: 'field' }, h('label', { class: 'lbl' }, label), control, hint ? h('span', { class: 'dim' }, hint) : '');
}

function seg<T extends string | number>(value: T, options: [T, string][], onPick: (v: T) => void) {
  return h('div', { class: 'seg', role: 'group' },
    options.map(([v, label]) =>
      h('button', { 'aria-pressed': String(v === value), onclick: () => onPick(v) }, label)));
}

function numberInput(value: number, min: number, max: number, onSet: (v: number) => void) {
  const el = h('input', { type: 'number', inputmode: 'numeric', min, max, value });
  el.addEventListener('change', () => {
    const v = Math.round(Number(el.value));
    if (Number.isFinite(v) && v >= min && v <= max) onSet(v);
    else { el.value = String(value); toast(`Use a number from ${min} to ${max}`); }
  });
  return el;
}

function inputsPanel(s: Settings) {
  const st = midi.status;
  let midiControl: Node;
  if (st.state === 'ready') {
    const sel = h('select', { 'aria-label': 'MIDI input' },
      h('option', { value: '', selected: st.mode === 'all' }, 'All inputs (recommended)'),
      ...st.ports.map((p) => h('option', { value: p.id, selected: st.mode === 'one' && p.id === st.selectedId }, `Only ${p.name}`)));
    sel.addEventListener('change', () => void setListen(sel.value ? 'one' : 'all', sel.value || null));
    midiControl = sel;
  } else if (st.state === 'unsupported') {
    midiControl = h('p', { class: 'note-amber' }, 'No Web MIDI in this browser. Use Chrome on Android.');
  } else {
    midiControl = h('button', { class: 'primary', onclick: () => void connectMidi() }, 'Connect MIDI');
  }

  const audioSel = h('select', { 'aria-label': 'Audio input' }, h('option', { value: '' }, s.audioInputLabel ?? 'Default input'));
  void audio.devices().then((list) => {
    audioSel.replaceChildren(
      h('option', { value: '' }, 'Default input'),
      ...list.map((d) => h('option', { value: d.id, selected: d.id === s.audioInputId }, d.label)));
  });
  audioSel.addEventListener('change', () => {
    const id = audioSel.value || null;
    void app.updateSettings({ audioInputId: id, audioInputLabel: id ? audioSel.selectedOptions[0]?.textContent ?? null : null });
  });

  return panel('Inputs',
    field('MIDI input', midiControl, 'All inputs hears the Kawai directly or the L6max “MIDI I/O Port”, and ignores the mixer control ports.'),
    field('Audio input', audioSel, 'L6max in USB Audio Interface > Stereo mix. Start it on Diagnostics to grant access and see names.'),
  );
}

function channelsPanel(s: Settings) {
  const grid = h('div', { class: 'chmap' });
  for (const [key, label] of ROLE_LABELS) {
    grid.append(
      h('span', {}, label),
      numberInput(s.channels[key], 1, 16, (v) => void app.updateSettings({ channels: { ...app.settings.channels, [key]: v } })),
    );
  }
  return panel('Channel map',
    grid,
    seg(s.ignoreAutoChannel ? 'yes' : 'no', [['yes', 'Ignore auto ch'], ['no', 'Use auto ch']],
      (v) => void app.updateSettings({ ignoreAutoChannel: v === 'yes' })),
    h('button', { onclick: () => void app.updateSettings({ channels: { ...DEFAULT_SETTINGS.channels }, ignoreAutoChannel: true }) }, 'Reset to rig defaults'),
  );
}

function playerPanel(s: Settings) {
  const taken = new Set([s.channels.bass, s.channels.chords, s.channels.synthS1, s.channels.digitone, s.channels.autoChannel]);
  const chosen = s.playerChannels === 'auto' ? [] : s.playerChannels;
  const grid = h('div', { class: 'chgrid', role: 'group', 'aria-label': 'Player channels' });
  for (let ch = 1; ch <= 16; ch++) {
    const on = s.playerChannels === 'auto' ? !taken.has(ch) : chosen.includes(ch);
    grid.append(h('button', {
      class: taken.has(ch) ? 'taken' : '',
      'aria-pressed': String(on && s.playerChannels !== 'auto'),
      onclick: () => {
        const next = new Set(chosen);
        if (next.has(ch)) next.delete(ch); else next.add(ch);
        void app.updateSettings({ playerChannels: next.size ? [...next].sort((a, b) => a - b) : 'auto' });
      },
    }, String(ch)));
  }
  const split = numberInput(s.handSplit, 21, 108, (v) => void app.updateSettings({ handSplit: v }));
  return panel('You (the player)',
    h('p', {}, s.playerChannels === 'auto'
      ? 'Auto: every channel that is not a backing or synth channel counts as you. Tap channels to choose exactly.'
      : `Listening to you on channel ${s.playerChannels.join(', ')}. Clear them all to go back to auto.`),
    grid,
    field('Hand split', split, `Left hand below ${noteLabel(s.handSplit, s)}.`),
  );
}

function namingPanel(s: Settings) {
  return panel('Note names',
    seg(s.naming, [['scientific', 'Scientific · C4 = 60'], ['elektron', 'Elektron · C5 = 60']],
      (v) => void app.updateSettings({ naming: v })),
    seg(s.accidentals, [['flat', 'Flats ♭'], ['sharp', 'Sharps ♯']],
      (v) => void app.updateSettings({ accidentals: v })),
    h('p', { class: 'dim' }, `Middle C reads ${noteLabel(60, s)}. In drills, notes are spelled the way the key wants.`),
  );
}

function sessionPanel(s: Settings) {
  const pid = h('input', { type: 'text', value: s.coachProjectId, placeholder: 'Paste the Second Ears link', autocomplete: 'off', spellcheck: 'false', inputmode: 'url' });
  pid.addEventListener('change', () => {
    const id = parseProjectId(pid.value);
    if (pid.value.trim() && !id) { toast('No Project found in that link'); pid.value = s.coachProjectId; return; }
    void app.updateSettings({ coachProjectId: id });
    toast(id ? 'Second Ears linked' : 'Project link removed');
  });
  return panel('Practice',
    field('Session length', seg(s.sessionMinutes, [[2, '2'], [10, '10'], [20, '20'], [30, '30']], (v) => void app.updateSettings({ sessionMinutes: v })), 'Minutes. Two is a warm-up and Daily Play: it still counts as a day.'),
    field('Coach packet detail', seg(s.coachDetail, [['short', 'Short'], ['full', 'Full']], (v) => void app.updateSettings({ coachDetail: v }))),
    field('Band volume', seg(s.bandVolume, [[0.4, 'Soft'], [0.7, 'Medium'], [1, 'Loud']], (v) => void app.updateSettings({ bandVolume: v })), 'The Woodshed band plays from the phone, never over MIDI. Use the speaker or a cable: Bluetooth adds delay.'),
    field('Tempo with no clock', numberInput(s.fallbackTempo, 40, 240, (v) => void app.updateSettings({ fallbackTempo: v })), 'BPM for the visual metronome.'),
    field('Second Ears Project', pid, 'Ask Claude opens this Project. In Chrome, open the Second Ears Project at claude.ai, copy the address and paste it here.'),
  );
}

function feelPanel(s: Settings) {
  return panel('Feel',
    toggle('Haptics', 'A short tick on slider detents, when a chord resolves and when the bottom bar changes.', s.haptics, (b) => void app.updateSettings({ haptics: b })),
    toggle('UI sound', 'A soft two-note resolve in the session key.', s.uiSound, (b) => void app.updateSettings({ uiSound: b })),
    field('Timing offset', h('div', { class: 'row' },
      h('span', { class: 'mono paper' }, `${s.latencyMs >= 0 ? '+' : ''}${s.latencyMs} ms`),
      h('button', { class: 'btn secondary', onclick: () => { void app.updateSettings({ onboarded: false }).then(() => location.reload()); } }, 'Calibrate again')),
      'From tapping along in the welcome screens. Calibrate again reopens them.'),
  );
}

function teacherPanel(s: Settings) {
  return panel('Feedback',
    field('Feedback detail', seg(s.feedback, [['short', 'Short'], ['normal', 'Normal'], ['full', 'Full']], (v) => void app.updateSettings({ feedback: v })), 'How much the teacher says after a take. Used from Stage 5.'),
    toggle('Ask me after a take', 'A question or two about what you felt, so the numbers have company.', s.askAfterTake, (b) => void app.updateSettings({ askAfterTake: b })),
    field('Time of day you usually play', seg(s.usualTime, [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['varies', 'Varies']], (v) => void app.updateSettings({ usualTime: v }))),
    field('Raw takes', h('span', { class: 'dim' }, 'Kept for 90 days or the last 200 takes, whichever is longer, up to 40 MB. Summaries are kept for good.')),
  );
}

function displayPanel(s: Settings) {
  return panel('Display',
    toggle('Focus mode', 'Bars slide away three seconds after your last touch on Play and in sessions.', s.focusMode, (b) => void app.updateSettings({ focusMode: b })),
    toggle('Stand mode', 'Bigger type, fewer elements, screen kept on. Turn the brightness up when the phone sits on the piano stand.', s.standMode, (b) => void app.updateSettings({ standMode: b })),
    toggle('Low-stimulation mode', 'Grain off, glow reduced to a thin ring, motion to fades, haptics and sound off, Focus off.', s.lowStimulation, (b) => void app.updateSettings(b ? { lowStimulation: true, haptics: false, uiSound: false, focusMode: false } : { lowStimulation: false })),
    h('p', { class: 'hint' }, 'Text size follows your phone’s setting, up to 130%.'),
    field('Coach formats', h('button', { class: 'btn secondary', onclick: copyFormats }, 'Copy block formats'), 'Every block the app reads, with the skill, drill and chunk IDs. Paste into the Project instructions when they change.'),
  );
}

export async function copyFormats() {
  const { coachFormats } = await import('../core/formats.ts');
  try { await navigator.clipboard.writeText(coachFormats()); toast('Formats copied: paste them into the Second Ears instructions'); }
  catch { toast('Copy failed'); }
}

export function dataPanel() {
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      const parsed = validateExport(JSON.parse(await f.text()));
      const when = new Date(parsed.exportedAt).toLocaleString();
      confirmSheet({
        title: 'Replace everything on this phone', line: `Everything here is replaced with the file from ${when}. This phone keeps its own MIDI and audio input choices. Scans and audio recordings are never in a file, so they stay.`,
        confirmLabel: 'Replace', cancelLabel: 'Keep what I have', destructive: true,
        onConfirm: async () => { await importAll(parsed); toast('Imported. Reloading'); setTimeout(() => location.reload(), 800); },
      });
    } catch (err) {
      toast(err instanceof SyntaxError ? 'That file is not valid JSON' : (err as Error).message);
    }
  });
  return panel('Your data',
    h('p', {}, 'Move progress between the two phones: export here, import on the other phone.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', onclick: () => void doExport() }, 'Export JSON'),
      h('button', { class: 'btn secondary', onclick: () => file.click() }, 'Import JSON'),
      file),
    h('p', { class: 'dim mono' }, `Build ${__BUILD__}`),
  );
}

async function doExport() {
  const data = await exportAll();
  const name = `second-ear-${data.exportedAt.slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const f = new File([blob], name, { type: 'application/json' });
  // Prefer the share sheet (send to Drive, the other phone, etc.); else download.
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: name });
      return;
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return;
    }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Saved to Downloads');
}
