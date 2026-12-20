// "Ask Claude": a bottom sheet with an optional question, a preview of the Ask
// card, and three routes: open in the Coach Project, the share sheet, or copy.
import { app } from '../app.ts';
import { buildAskCard, claudeLink, parseProjectId } from '../core/askcard.ts';
import { noteText } from '../core/notes.ts';
import { getFollowing } from '../io/follow.ts';
import { midi } from '../io/midi.ts';
import { h, toast } from './dom.ts';
import { overlays } from '../shell/overlays.ts';

function tempoText(): string {
  const g = app.grid();
  if (!g) return 'no grid (no clock, metronome off)';
  return `${g.bpm.toFixed(1)} BPM ${g.source === 'clock' ? 'from the Digitakt clock' : 'on the app metronome'}`;
}

let setLine: string | null = null;
let askMode = 'Live · free play';
/** The current Set, carried by every Ask card. */
export function setAskSet(line: string | null): void { setLine = line; }
/** What screen the question comes from. */
export function setAskMode(mode: string): void { askMode = mode; }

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
      mode: askMode,
      set: setLine,
      tempo: tempoText(),
      backing: backing ? `${backing.symbol}${bass !== null ? ` over ${noteText(bass, o)}` : ''}` : null,
      split: app.settings.handSplit,
      naming: o,
      following: getFollowing(),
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
  let torn = false;
  let ov: ReturnType<typeof overlays.push> | null = null;
  const close = () => { ov?.release(); teardown(); };
  const teardown = () => {
    if (torn) return;
    torn = true;
    window.removeEventListener('keydown', onKey);
    window.visualViewport?.removeEventListener('resize', lift);
    window.visualViewport?.removeEventListener('scroll', lift);
    sheet.classList.add('out');
    scrim.classList.add('out');
    setTimeout(() => { sheet.remove(); scrim.remove(); }, 260);
  };

  const openClaude = async () => {
    const text = card();
    // Copy first, while this page still has focus: if the link does not
    // type the card in for you [T], it is one paste away.
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch { /* the link may still carry it */ }
    const w = window.open(claudeLink(text, app.settings.coachProjectId), '_blank');
    if (w) w.opener = null;
    if (!w) {
      // Pop-up blocked or no handler: fall back to sharing, then copying.
      void share(true);
      return;
    }
    const where = app.settings.coachProjectId ? 'Opened Second Ears' : 'Opened a new Claude chat';
    toast(copied ? `${where} · card also copied` : where);
    close();
  };

  // Link the Project right here if it is not set yet.
  const linkRow = h('div', { class: 'field link-row' },
    h('label', { class: 'lbl' }, 'Second Ears Project link'),
    h('input', { type: 'text', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste the Project address from claude.ai',
      onchange: (e: Event) => {
        const el = e.target as HTMLInputElement;
        const id = parseProjectId(el.value);
        if (!id) { toast('No Project found in that link'); return; }
        void app.updateSettings({ coachProjectId: id });
        toast('Second Ears linked');
        linkRow.remove();
        openBtn.textContent = 'Open in Second Ears';
      } }));
  const openBtn = h('button', { class: 'primary', onclick: () => void openClaude() }, app.settings.coachProjectId ? 'Open in Second Ears' : 'Open in Claude');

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
      openBtn,
      h('button', { onclick: () => void share() }, 'Share'),
      h('button', { onclick: () => void copy() }, 'Copy')),
    app.settings.coachProjectId ? '' : linkRow,
    midi.activeNames().length ? '' : h('p', { class: 'hint' }, 'No MIDI input connected, so the card has no playing in it.'),
  );
  document.body.append(scrim, sheet);
  ov = overlays.push(teardown);
  window.addEventListener('keydown', onKey);
  // Keep the sheet above the on-screen keyboard. With interactive-widget=
  // resizes-content the page already shrinks; this covers browsers that don't.
  const vv = window.visualViewport;
  const lift = () => {
    if (!vv) return;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    sheet.style.bottom = `${kb}px`;
    sheet.style.maxHeight = `${Math.round(vv.height - 8)}px`;
  };
  vv?.addEventListener('resize', lift);
  vv?.addEventListener('scroll', lift);
  q.addEventListener('focus', () => setTimeout(() => q.scrollIntoView({ block: 'center' }), 300));
  lift();
  window.addEventListener('hashchange', close);
}
