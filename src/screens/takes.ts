// Takes list (Stage 4): every take the silent recorder has kept, newest first.
import { listTakes, usage } from '../store/takes.ts';
import { h } from '../ui/dom.ts';
import { button, emptyState } from '../ui/kit/controls.ts';

export const fmtDur = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtWhen = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function mountTakes(root: HTMLElement): () => void {
  const list = h('ul', { class: 'list' });
  const foot = h('p', { class: 'hint' });
  let picking = false;
  const picked: string[] = [];
  const bar = h('div', { class: 'row' });
  const paintBar = () => bar.replaceChildren(
    button(picking ? `Compare (${picked.length}/2)` : 'Compare two', { kind: picking ? 'primary' : 'secondary', disabled: picking && picked.length !== 2, onclick: () => {
      if (!picking) { picking = true; picked.length = 0; paintBar(); paintList(); return; }
      location.hash = `#/you/compare/${encodeURIComponent(picked[0])}/${encodeURIComponent(picked[1])}`;
    } }),
    picking ? button('Cancel', { kind: 'quiet', onclick: () => { picking = false; picked.length = 0; paintBar(); paintList(); } }) : button('Every note', { kind: 'quiet', onclick: () => { location.hash = '#/you/notes'; } }));
  root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/you' }, '← You'), h('header', {}, h('div', { class: 'eyebrow' }, 'Takes'), h('h1', {}, 'Everything you have played')), bar, list, foot));
  let rows: Awaited<ReturnType<typeof listTakes>> = [];
  const paintList = () => list.replaceChildren(...rows.map((t) => {
    const s = t.summary;
    const bits = [t.kind === 'free' ? 'Free play' : t.kind, fmtDur(t.durationMs), s ? `${s.onsets} notes` : null, t.recovered ? 'Recovered' : null, t.rawEvicted ? 'raw expired' : null].filter(Boolean);
    const body = [h('span', { class: 'grow' }, h('b', {}, fmtWhen(t.startedAt)), h('span', { class: 'tag' }, bits.join(' · '))), h('span', { class: 'tag' }, picking ? (picked.includes(t.id) ? '✓' : '○') : t.status === 'open' ? 'open' : '›')];
    if (!picking) return h('li', {}, h('a', { class: 'row-card', href: `#/take/${encodeURIComponent(t.id)}` }, body));
    return h('li', {}, h('button', { type: 'button', class: 'row-card pick', 'aria-pressed': String(picked.includes(t.id)), onclick: () => {
      const i = picked.indexOf(t.id);
      if (i >= 0) picked.splice(i, 1); else picked.push(t.id);
      if (picked.length > 2) picked.shift();
      paintBar(); paintList();
    } }, body));
  }));
  paintBar();
  let alive = true;
  void Promise.all([listTakes(), usage()]).then(([takes, u]) => {
    if (!alive) return;
    if (!takes.length) { list.replaceWith(emptyState('No takes yet. Open Play and press Record; the app keeps every note, silently.', { label: 'Open Play', onclick: () => { location.hash = '#/play'; } })); return; }
    rows = takes;
    paintList();
    foot.textContent = `${takes.length} ${takes.length === 1 ? 'take' : 'takes'} · ${(u.rawBytes / 1024).toFixed(0)} KB of raw events kept on this phone.`;
  });
  return () => { alive = false; };
}
