// One importer for every block from the Coach Project (REPLY, PLAN, LESSON,
// SET), reached by paste box, clipboard banner or the share sheet. It shows
// what it found and what it will change, and changes nothing until confirmed.
import { app } from '../app.ts';
import { hasBlock, importBlocks, type Parsed } from '../core/blocks.ts';
import { chunkById } from '../core/chunks.ts';
import { chapterByN } from '../core/course.ts';
import { proposeSet, weekOf, type WeekSet } from '../core/set.ts';
import { loadMastery } from '../store/woodshed.ts';
import { addCoach, getSet, saveLesson, saveSet } from '../store/library.ts';
import { band } from '../io/band.ts';
import { layerNotes } from '../core/layers.ts';
import { button } from './kit/controls.ts';
import { barsToCheck } from '../core/piece.ts';
import { getPendingScan, getPendingScans, setDraft } from '../store/pieces.ts';
import { addClaudeNote } from '../store/student.ts';
import { h, toast } from './dom.ts';
import { overlays } from '../shell/overlays.ts';

const keyLabel = (k: string) => k.replace(/b$/, '♭');
type Done = (what: Parsed['type'] | null) => void;

export function openImporter(initial = '', onDone: Done = () => {}): void {
  if (document.querySelector('.sheet.importer')) return;
  const scrim = h('div', { class: 'scrim' });
  const box = h('textarea', { class: 'import-box', rows: 6, placeholder: 'Paste the whole reply from Second Ears here. The app finds the block in it.', 'aria-label': 'Reply from Claude' });
  box.value = initial;
  const found = h('div', { class: 'import-found' });
  const readBtn = h('button', { class: 'primary', onclick: () => read() }, 'Read it');
  const pasteBtn = h('button', { onclick: async () => {
    try { box.value = await navigator.clipboard.readText(); read(); } catch { box.focus(); toast('Long-press the box and choose Paste'); }
  } }, 'Paste');
  const sheet = h('section', { class: 'sheet importer', role: 'dialog', 'aria-label': 'Import from Claude' },
    h('div', { class: 'sheet-head' }, h('div', {}, h('div', { class: 'eyebrow' }, 'Import'), h('h2', {}, 'From Second Ears')),
      h('button', { class: 'icon ghost', 'aria-label': 'Close', onclick: () => close(null) }, '✕')),
    box,
    h('div', { class: 'row' }, pasteBtn, h('span', { class: 'spacer' }), readBtn),
    found);
  // Every sheet pushes a history entry so the back gesture closes it first (B3.6).
  let result: Parsed['type'] | null = null;
  let torn = false;
  const finish = () => {
    if (torn) return;
    torn = true;
    sheet.classList.add('out'); scrim.classList.add('out');
    window.removeEventListener('keydown', esc);
    setTimeout(() => { sheet.remove(); scrim.remove(); }, 280);
    onDone(result);
  };
  let ov: ReturnType<typeof overlays.push> | null = null;
  /** `then` runs once the sheet is gone and the history has settled (a navigation, say). */
  const close = (what: Parsed['type'] | null, then?: () => void) => {
    result = what;
    if (then) overlays.closeAllThen(then);
    else { ov?.release(); finish(); }
  };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(null); };
  window.addEventListener('keydown', esc);
  scrim.addEventListener('click', () => close(null));
  document.body.append(scrim, sheet);
  ov = overlays.push(finish);

  const read = () => {
    const text = box.value;
    if (!hasBlock(text)) {
      found.replaceChildren(h('p', { class: 'note-amber' }, 'No SECOND-EAR block in this text. Copy the whole reply, including the line that starts SECOND-EAR-.'));
      return;
    }
    const parsed = importBlocks(text);
    found.replaceChildren(...parsed.map((p) => card(p)));
  };

  const card = (p: Parsed): HTMLElement => {
    if (!p.ok) return h('section', { class: 'card' }, h('span', { class: 'lbl' }, `${p.type} · not imported`), h('p', { class: 'note-amber' }, p.error));
    const apply = (label: string, fn: () => Promise<string | void>) => h('button', { class: 'primary', onclick: async (e: Event) => {
      (e.currentTarget as HTMLButtonElement).disabled = true;
      try { const go = await fn(); close(p.type, go ? () => { location.hash = go; } : undefined); } catch (err) { toast(`Not saved: ${(err as Error).message}`); }
    } }, label);
    switch (p.type) {
      case 'REPLY': {
        const r = p.data;
        return h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Reply'),
          h('dl', { class: 'kvlist' }, h('dt', {}, 'Win'), h('dd', {}, r.win), h('dt', {}, 'Fix'), h('dd', {}, r.fix), h('dt', {}, 'Try'), h('dd', {}, r.try), h('dt', {}, 'Why'), h('dd', {}, r.why)),
          h('p', { class: 'dim' }, `Drill: ${r.drill.id} in ${keyLabel(r.drill.key)} at ${r.drill.tempo} BPM`),
          apply('Keep it', async () => { await addCoach('REPLY', r); toast('Saved. It shows on Today.'); }));
      }
      case 'PLAN': {
        const pl = p.data;
        return h('section', { class: 'card' }, h('span', { class: 'lbl' }, `Plan · week of ${pl.week_of}`),
          h('p', { class: 'paper' }, pl.focus),
          h('p', { class: 'dim' }, `Warm-up: ${pl.warmup.map((w) => `${w.skill} ${keyLabel(w.key)}`).join(', ')}`),
          h('p', { class: 'dim' }, `Drills: ${pl.drills.map((d) => `${d.id} (${d.keys.map(keyLabel).join(' ')}) ${d.tempo}`).join('; ')}`),
          h('p', { class: 'hint' }, 'A plan steers the warm-up and Learn blocks that week. It cannot mark anything mastered.'),
          apply('Use this plan', async () => { await addCoach('PLAN', pl); toast('Plan saved.'); }));
      }
      case 'LESSON': {
        const l = p.data;
        const warns = l.steps.flatMap((s) => ('warn' in s && s.warn ? [s.warn] : []));
        return h('section', { class: 'card' }, h('span', { class: 'lbl' }, `Lesson · ${l.minutes} min · ${keyLabel(l.key)} · ${l.tempo} BPM`),
          h('h2', {}, l.title),
          h('p', { class: 'dim' }, `${l.chapter} · ${l.steps.length} steps: ${[...new Set(l.steps.map((s) => s.t))].join(', ')}`),
          ...warns.map((w) => h('p', { class: 'hint' }, w)),
          apply('Save and open', async () => { await saveLesson(l); return `#/library/lessons/${l.id}`; }));
      }
      case 'SET': {
        const s = p.data;
        const ch = chunkById(s.chunk)!;
        return h('section', { class: 'card' }, h('span', { class: 'lbl' }, `Set · week of ${s.week_of}`),
          h('dl', { class: 'kvlist' },
            h('dt', {}, 'Chapter'), h('dd', {}, s.chapter),
            h('dt', {}, 'Tune'), h('dd', {}, s.tune),
            h('dt', {}, 'Chunk'), h('dd', {}, ch.name),
            h('dt', {}, 'Phrase'), h('dd', {}, s.phrase_hint),
            h('dt', {}, 'Keys'), h('dd', {}, s.keys.map(keyLabel).join(' · '))),
          apply('Make this the Set', async () => {
            const week = weekOf(new Date(`${s.week_of}T12:00:00`));
            const old = await getSet(week);
            const base = old ?? proposeSet(await loadMastery(), app.settings.woodshedUnit ?? 1, week, null);
            const n = s.chapterN && chapterByN(s.chapterN) ? s.chapterN : base.chapter;
            const next: WeekSet = {
              ...base, weekOf: week, chapter: n, unit: chapterByN(n)?.unit ?? base.unit,
              tune: { title: s.tune, songId: null }, chunk: s.chunk, phrase: s.phrase_hint, keys: s.keys, note: s.note, source: 'coach',
            };
            await saveSet(next);
            toast(`Set for the week of ${week} saved.`);
          }));
      }
      case 'PIECE': {
        const pc = p.data;
        const todo = barsToCheck(pc);
        return h('section', { class: 'card' }, h('span', { class: 'lbl' }, `Piece · ${pc.kind} · ${pc.key} · ${pc.time}`), h('h2', {}, pc.title),
          h('p', { class: 'dim' }, `${pc.bars.length} bars, ${todo.length} to check. Nothing is saved until you have checked it and tap Save piece.`),
          button('Hear it', { kind: 'secondary', onclick: () => { const n = layerNotes(pc, 'together', pc.tempo); if (n.length) band.playTake(n); else toast('Nothing to play.'); } }),
          apply('Check the reading', async () => { setDraft({ piece: pc, scanId: getPendingScan() ?? undefined, scanIds: getPendingScans() }); return '#/library/pieces/verify'; }));
      }
      case 'NOTE': {
        const n = p.data;
        return h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Note for your notebook'),
          h('h2', {}, n.title), h('p', {}, n.body),
          n.assign.length ? h('ul', { class: 'plainlist' }, n.assign.map((x) => h('li', {}, x))) : '',
          n.goal ? h('p', { class: 'hint' }, `It names a goal: “${n.goal}”. It becomes your goal only if you have none.`) : '',
          apply('Keep in notebook', async () => { await addClaudeNote(n); toast('Kept. It shows on Today.'); return '#/you/notebook'; }));
      }
      default: return h('div');
    }
  };

  if (initial) read();
}
