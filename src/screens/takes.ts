// Takes list (Stage 4): every take the silent recorder has kept, newest first.
import { listTakes, usage } from '../store/takes.ts';
import { h } from '../ui/dom.ts';
import { emptyState } from '../ui/kit/controls.ts';

export const fmtDur = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtWhen = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function mountTakes(root: HTMLElement): () => void {
  const list = h('ul', { class: 'list' });
  const foot = h('p', { class: 'hint' });
  root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/you' }, '← You'), h('header', {}, h('div', { class: 'eyebrow' }, 'Takes'), h('h1', {}, 'Everything you have played')), list, foot));
  let alive = true;
  void Promise.all([listTakes(), usage()]).then(([takes, u]) => {
    if (!alive) return;
    if (!takes.length) { list.replaceWith(emptyState('No takes yet. Open Play and press Record; the app keeps every note, silently.', { label: 'Open Play', onclick: () => { location.hash = '#/play'; } })); return; }
    list.replaceChildren(...takes.map((t) => {
      const s = t.summary;
      const bits = [t.kind === 'free' ? 'Free play' : t.kind, fmtDur(t.durationMs), s ? `${s.onsets} notes` : null, t.recovered ? 'Recovered' : null, t.rawEvicted ? 'raw expired' : null].filter(Boolean);
      return h('li', {}, h('a', { class: 'row-card', href: `#/take/${encodeURIComponent(t.id)}` },
        h('span', { class: 'grow' }, h('b', {}, fmtWhen(t.startedAt)), h('span', { class: 'tag' }, bits.join(' · '))),
        h('span', { class: 'tag' }, t.status === 'open' ? 'open' : '›')));
    }));
    foot.textContent = `${takes.length} ${takes.length === 1 ? 'take' : 'takes'} · ${(u.rawBytes / 1024).toFixed(0)} KB of raw events kept on this phone.`;
  });
  return () => { alive = false; };
}
