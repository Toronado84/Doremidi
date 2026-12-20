// Data (drawer): export and import, what is stored, and whether the browser will keep it.
import { RAW_CAP_BYTES } from '../core/capture/retention.ts';
import { usage } from '../store/takes.ts';
import { db } from '../store/db.ts';
import { h, toast } from '../ui/dom.ts';
import { openImporter } from '../ui/importer.ts';
import { button } from '../ui/kit/controls.ts';
import { dataPanel } from './settings.ts';

const mb = (b: number) => (b / 1024 / 1024).toFixed(b < 1024 * 1024 ? 2 : 1);

export function mountData(root: HTMLElement, opts: { openImport?: boolean } = {}): () => void {
  const store = h('section', { class: 'panel' }, h('span', { class: 'lbl' }, 'On this phone'));
  const page = h('div', { class: 'page' },
    h('header', {}, h('div', { class: 'eyebrow' }, 'Data'), h('h1', {}, 'Yours, and only yours')),
    dataPanel(),
    h('section', { class: 'panel' }, h('span', { class: 'lbl' }, 'From Second Ears'),
      h('p', {}, 'Paste a reply, plan, lesson or Set from the Project.'),
      button('Import a reply', { kind: 'secondary', icon: 'import', onclick: () => openImporter('', () => {}) })),
    store);
  root.append(page);
  let alive = true;
  const draw = async () => {
    const u = await usage();
    const d = await db();
    const [scans, pieces] = await Promise.all([d.count('scans'), d.count('pieces')]);
    if (!alive) return;
    const persistBtn = u.persisted ? null : button('Ask the browser to keep it', { kind: 'secondary', onclick: async () => {
      const ok = await navigator.storage?.persist?.().catch(() => false);
      toast(ok ? 'The browser will keep this data' : 'The browser did not agree. Export now and then, as a backup.');
      void draw();
    } });
    store.replaceChildren(h('span', { class: 'lbl' }, 'On this phone'),
      h('dl', { class: 'kvlist' },
        h('dt', {}, 'Takes'), h('dd', {}, String(u.takes)),
        h('dt', {}, 'Raw events'), h('dd', {}, `${mb(u.rawBytes)} MB of ${mb(RAW_CAP_BYTES)} MB`),
        h('dt', {}, 'Pieces'), h('dd', {}, String(pieces)),
        h('dt', {}, 'Scans'), h('dd', {}, `${scans} (never exported or shared)`),
        u.quota ? [h('dt', {}, 'Browser storage'), h('dd', {}, `${mb(u.used ?? 0)} MB of ${mb(u.quota)} MB`)] : null,
        h('dt', {}, 'Kept safe'), h('dd', {}, u.persisted ? 'Yes: the browser will not clear it to free space' : 'Not promised: the browser may clear it if the phone runs short')),
      persistBtn ?? '',
      h('p', { class: 'hint' }, 'Raw takes are kept for 90 days or the last 200 takes, whichever is longer, up to 40 MB. The oldest raw events go first; every take’s summary and the note ledger stay.'));
  };
  void draw();
  if (opts.openImport) openImporter('', () => {});
  return () => { alive = false; };
}
