// "Ask Claude": a bottom sheet with an optional question, a preview of the Ask
// card, and three routes: open in the Coach Project, the share sheet, or copy.
import { app } from '../app.ts';
import { buildAskCard, claudeLink } from '../core/askcard.ts';
import { noteText } from '../core/notes.ts';
import { midi } from '../io/midi.ts';
import { h, toast } from './dom.ts';

function tempoText(): string {
  const g = app.grid();
  if (!g) return 'no grid (no clock, metronome off)';
  return `${g.bpm.toFixed(1)} BPM ${g.source === 'clock' ? 'from the Digitakt clock' : 'on the app metronome'}`;
}

export function openAsk(): void {
  if (document.querySelector('.sheet')) return;
  const o = { naming: app.settings.naming, accidentals: app.settings.accidentals };
  const q = h('textarea', { class: 'ask-q', rows: 2, placeholder: 'Your question, or leave empty for feedback on this take', 'aria-label': 'Question' });
  const preview = h('pre', { class: 'ask-preview' });
  const count = h('span', { class: 'lbl' });
  const card = () => {
    const backing = app.ear.backingChord();
    const bass = app.ear.bassNote();
    return buildAskCard(app.ear.take, {
      question: q.value,
      date: new Date(),
      unit: null,
      mode: 'Live · free play',
      tempo: tempoText(),
      backing: backing ? `${backing.symbol}${bass !== null ? ` over ${noteText(bass, o)}` : ''}` : null,
      split: app.settings.handSplit,
      naming: o,
    });
  };
  const refresh = () => {
    const text = card();
    preview.textContent = text;
    count.textContent = `${text.length.toLocaleString()} characters`;
  };
  q.addEventListener('input', refresh);
  refresh();

  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const close = () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    sheet.classList.add('out');
    scrim.classList.add('out');
    setTimeout(() => { sheet.remove(); scrim.remove(); }, 260);
  };

  const openClaude = () => {
    const url = claudeLink(card(), app.settings.coachProjectId);
    const w = window.open(url, '_blank');
    if (w) w.opener = null;
    if (!w) {
      // Pop-up blocked or no handler: fall back to sharing, then copying.
      void share(true);
      return;
    }
    toast(app.settings.coachProjectId ? 'Opened in your Coach Project' : 'Opened a new Claude chat · add the Project ID in Settings');
    close();
  };

  const share = async (fallback = false) => {
    const text = card();
    if (navigator.share) {
      try {
        await navigator.share({ text });
        toast(fallback ? 'Link blocked · sent with the share sheet' : 'Shared');
        close();
        return;
      } catch (err) {
        if ((err as DOMException).name === 'AbortError') return;
      }
    }
    await copy(true);
  };

  const copy = async (fallback = false) => {
    try {
      await navigator.clipboard.writeText(card());
      toast(fallback ? 'Share unavailable · card copied, paste it into Claude' : 'Card copied · paste it into your Coach Project');
      close();
    } catch {
      toast('Copy blocked · select the preview text and copy it');
    }
  };

  const scrim = h('div', { class: 'scrim', onclick: close });
  const sheet = h('section', { class: 'sheet', role: 'dialog', 'aria-label': 'Ask Claude' },
    h('div', { class: 'sheet-head' },
      h('div', {},
        h('div', { class: 'eyebrow' }, 'Coach'),
        h('h2', {}, 'Ask Claude')),
      h('button', { class: 'ghost icon', 'aria-label': 'Close', onclick: close }, '✕')),
    q,
    h('details', { class: 'ask-details' },
      h('summary', {}, h('span', { class: 'lbl' }, 'Card preview'), count),
      preview),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'primary', onclick: openClaude }, 'Open in Claude'),
      h('button', { onclick: () => void share() }, 'Share'),
      h('button', { onclick: () => void copy() }, 'Copy')),
    app.settings.coachProjectId ? '' : h('p', { class: 'hint' }, 'Tip: add your Coach Project ID in Settings to land straight in the Project.'),
    midi.activeNames().length ? '' : h('p', { class: 'hint' }, 'No MIDI input connected, so the card has no playing in it.'),
  );
  document.body.append(scrim, sheet);
  window.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  setTimeout(() => q.focus({ preventScroll: true }), 50);
}
