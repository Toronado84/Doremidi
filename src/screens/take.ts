// A take, opened (B6.3): the debrief, the facts, Hear it back, and the raw view.
import { decode, hex, typeName, type Decoded } from '../core/capture/buffer.ts';
import { deriveNotes } from '../core/teacher/notes.ts';
import { noteText } from '../core/notes.ts';
import { app } from '../app.ts';
import { band } from '../io/band.ts';
import { deleteTake, getTake } from '../store/takes.ts';
import { h, toast } from '../ui/dom.ts';
import { button, chip, emptyState } from '../ui/kit/controls.ts';
import { confirmSheet } from '../ui/kit/sheet.ts';
import { fmtDur, fmtWhen } from './takes.ts';
import { toMidiFile } from '../core/capture/midifile.ts';
import { loadDebriefInputs } from '../store/analysis.ts';
import { debriefCard } from '../ui/debrief.ts';

const RAW_LIMIT = 500;

export function mountTake(root: HTMLElement, id: string | null): () => void {
  const page = h('div', { class: 'page' });
  root.append(page);
  let alive = true;
  let stopTimer = 0;
  let redraw: (() => void) | null = null;
  void (async () => {
    const take = id ? await getTake(id) : null;
    if (!alive) return;
    if (!take) { page.append(h('a', { class: 'back', href: '#/you/takes' }, '← Takes'), emptyState('That take is not on this phone.')); return; }
    const ev = decode(take.events);
    const model = deriveNotes(take.events, take.durationMs);
    const s = take.summary;
    const facts = h('dl', { class: 'kvlist' },
      h('dt', {}, 'Played'), h('dd', {}, fmtWhen(take.startedAt)),
      h('dt', {}, 'Length'), h('dd', {}, fmtDur(take.durationMs)),
      h('dt', {}, 'Notes'), h('dd', {}, String(model.notes.length)),
      h('dt', {}, 'Events kept'), h('dd', {}, `${ev.length}${take.rawEvicted ? ' (raw expired; the summary stays)' : ''}`),
      s ? [h('dt', {}, 'Velocity'), h('dd', {}, velRange(s.velHist)), h('dt', {}, 'Pedal down'), h('dd', {}, `${Math.round(s.pedalShare * 100)}% of the take`)] : null,
      s && s.activeSensing > 1 ? [h('dt', {}, 'Cable'), h('dd', {}, `longest gap ${Math.round(s.activeSensingLongestGapMs)} ms`)] : null,
      h('dt', {}, 'Inputs'), h('dd', {}, take.ports.map((p) => p.name).join(', ') || 'none'),
      take.recovered ? [h('dt', {}, 'Recovered'), h('dd', {}, 'The app was closed during this take. Everything up to the last save is here.')] : null,
    );

    // Hear it back: Web Audio, never MIDI. Half speed is one tap away.
    let playing = false;
    const hear = (rate: number) => {
      if (playing) { band.stop(); clearTimeout(stopTimer); playing = false; refresh(); return; }
      const ms = band.playTake(model.notes.map((n) => ({ note: n.pitch, at: n.tOn, dur: Math.max(60, n.tOffSounding - n.tOn), vel: n.onVel })), { rate });
      playing = true; refresh();
      stopTimer = window.setTimeout(() => { playing = false; refresh(); redraw?.(); }, ms + 300);
    };
    const hearFrom = (ms: number) => {
      band.stop(); clearTimeout(stopTimer);
      const len = band.playTake(model.notes.map((n) => ({ note: n.pitch, at: n.tOn, dur: Math.max(60, n.tOffSounding - n.tOn), vel: n.onVel })), { rate: 1, from: ms });
      playing = true; stopTimer = window.setTimeout(() => { playing = false; redraw?.(); }, len + 300);
    };
    const hearBtn = button('Hear it back', { kind: 'secondary', icon: 'hear', onclick: () => hear(1) });
    const halfBtn = button('Half speed', { kind: 'secondary', onclick: () => hear(0.5) });
    const refresh = () => {
      hearBtn.querySelector('span')!.textContent = playing ? 'Stop' : 'Hear it back';
      halfBtn.disabled = playing;
    };
    if (!model.notes.length) { hearBtn.disabled = true; halfBtn.disabled = true; }

    // Raw view: the log as hex and names, filterable by message type.
    const types = [...new Set(ev.map((e) => e.type))].sort((a, b) => a - b);
    let filter: number | null = null;
    const tbody = h('tbody');
    const filters = h('div', { class: 'filters' });
    const drawRaw = () => {
      const rows = ev.filter((e) => filter === null || e.type === filter);
      tbody.replaceChildren(...rows.slice(0, RAW_LIMIT).map((e) => rawRow(e, app.settings.naming)));
      more.textContent = rows.length > RAW_LIMIT ? `Showing the first ${RAW_LIMIT} of ${rows.length}.` : `${rows.length} events.`;
      filters.replaceChildren(chip('All', { selected: filter === null, onclick: () => { filter = null; drawRaw(); } }),
        ...types.map((t) => chip(typeName(t), { selected: filter === t, onclick: () => { filter = t; drawRaw(); } })));
    };
    const more = h('p', { class: 'hint' });
    const raw = h('details', { class: 'card' }, h('summary', {}, h('span', { class: 'lbl' }, `Raw view · ${ev.length} events`)),
      filters, h('div', { class: 'rawlog', tabindex: 0 }, h('table', {}, h('thead', {}, h('tr', {}, ['ms', 'hex', 'message', 'ch', 'data'].map((c) => h('th', {}, c)))), tbody)), more);
    raw.addEventListener('toggle', () => { if ((raw as HTMLDetailsElement).open && !tbody.childElementCount) drawRaw(); });

    let debriefEl: HTMLElement | null = null;
    const inputs = await loadDebriefInputs(take.id);
    if (!alive) return;
    if (inputs) { const v = debriefCard(take, inputs.analysis, inputs.history, { hearFrom, hear: (r) => hear(r), hearing: () => playing }); debriefEl = v.el; redraw = v.redraw; }
    else if (!take.events.length) debriefEl = h('p', { class: 'hint' }, 'The raw events for this take have expired, and it was never analysed. The summary stays.');

    page.append(
      h('a', { class: 'back', href: '#/you/takes' }, '← Takes'),
      h('header', {}, h('div', { class: 'eyebrow' }, take.kind === 'free' ? 'Free play' : take.kind === 'loop' ? 'Loop' : take.kind), h('p', { class: 'hint take-when' }, fmtWhen(take.startedAt))),
      ...(debriefEl ? [debriefEl] : []),
      ...(debriefEl && inputs ? [] : [h('div', { class: 'row' }, hearBtn, halfBtn)]),
      h('details', { class: 'card' }, h('summary', {}, h('span', { class: 'lbl' }, 'Take details')), facts),
      raw,
      h('div', { class: 'row' }, button('Share as .mid', { kind: 'secondary', disabled: !take.events.length, onclick: () => void shareMid(take) })),
      h('div', { class: 'row' }, button('Delete this take', { kind: 'secondary', destructive: true, onclick: () => confirmSheet({
        title: 'Delete this take', line: 'This removes the take, its raw events and its summary from this phone. The note ledger keeps what it already counted.', confirmLabel: 'Delete', cancelLabel: 'Keep it', destructive: true,
        onConfirm: async () => { await deleteTake(take.id); toast('Take deleted'); location.hash = '#/you/takes'; },
      }) })),
    );
  })();
  return () => { alive = false; band.stop(); clearTimeout(stopTimer); };
}

/** M9: a Standard MIDI File of what was played. Shared only on this tap. */
async function shareMid(take: NonNullable<Awaited<ReturnType<typeof getTake>>>) {
  const bytes = toMidiFile(take.events, take.durationMs, take.tempo);
  const name = `second-ear-${new Date(take.startedAt).toISOString().slice(0, 10)}-${take.id.slice(-4)}.mid`;
  const file = new File([bytes as BlobPart], name, { type: 'audio/midi' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if ((e as Error).name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  document.body.append(a); a.click(); a.remove();
  toast(`Saved ${name}`);
}

function velRange(hist: number[]): string {
  const used = hist.map((n, v) => (n ? v : -1)).filter((v) => v >= 0);
  return used.length ? `${used[0]} to ${used[used.length - 1]}` : 'no notes';
}

function rawRow(e: Decoded, naming: 'scientific' | 'elektron'): HTMLElement {
  const name = typeName(e.type);
  let data = '';
  if (e.type === 0x90 || e.type === 0x80) data = `${noteText(e.d1, { naming, accidentals: 'flat' })} · ${e.d2}`;
  else if (e.type === 0xb0) data = `CC${e.d1} = ${e.d2}`;
  else if (e.type === 0xe0) data = String(((e.d2 << 7) | e.d1) - 8192);
  else if (e.type === 0xc0) data = `program ${e.d1}`;
  else if (e.type === 0xf8) data = 'one per beat';
  return h('tr', {}, h('td', {}, e.t.toFixed(1)), h('td', {}, hex(e)), h('td', {}, name), h('td', {}, e.ch >= 0 ? String(e.ch + 1) : ''), h('td', {}, data));
}
