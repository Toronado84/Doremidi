// Hear the function (Stage 8): a ii-V-I sets the key, then one chord plays alone. Name its job.
// Calm by design: no streak, no score, no timer. The level moves up on its own and never down.
import { app } from '../app.ts';
import { ask, feedback, funcById, levelAfter, LEVELS, FUNCS, type Answered, type Question } from '../core/hear.ts';
import { bandVoicing, keyAcc, symbolOf, type ChordSpec } from '../core/theory.ts';
import { band } from '../io/band.ts';
import { db } from '../store/db.ts';
import { h } from '../ui/dom.ts';
import { button } from '../ui/kit/controls.ts';

interface Saved { level: number; history: Answered[] }
const load = async (): Promise<Saved> => ((await (await db()).get('settings', 'hear')) as Saved | undefined) ?? { level: 0, history: [] };
const save = async (s: Saved) => { await (await db()).put('settings', s, 'hear'); };

export function mountHear(root: HTMLElement): () => void {
  const page = h('div', { class: 'page hear' });
  root.append(page);
  let alive = true;
  void load().then((saved) => { if (alive) build(saved); });
  function build(saved: Saved) {
    let q: Question = ask(saved.level);
    let answered = false;
    const msg = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Listen to the key, then the chord on its own. What is its job?');
    const opts = h('div', { class: 'hear-options', role: 'group', 'aria-label': 'Its function' });
    const level = h('p', { class: 'hint' }, '');
    const voice = (specs: ChordSpec[]) => { let prev: number[] | null = null; return specs.map((c) => (prev = bandVoicing(c, prev))); };
    const play = (full: boolean) => {
      band.volume = app.settings.bandVolume;
      const vs = voice([...q.cadence, q.target]);
      const notes: { note: number; at: number; dur: number; vel: number }[] = [];
      const seq = full ? vs : [vs[3]];
      seq.forEach((v, i) => v.forEach((n, k) => notes.push({ note: n, at: (full ? i * 900 + (i === 3 ? 400 : 0) : 0) + k * 12, dur: i === 3 || !full ? 1800 : 850, vel: 80 })));
      band.playTake(notes);
    };
    const paint = () => {
      const ids = LEVELS[Math.min(saved.level, LEVELS.length - 1)];
      opts.replaceChildren(...ids.map((id) => {
        const f = funcById(id);
        return h('button', { type: 'button', class: 'btn secondary hear-opt', disabled: answered, onclick: () => answer(id) }, h('b', {}, f.numeral), h('span', { class: 'lbl' }, f.word));
      }));
      level.textContent = `Level ${saved.level + 1} of ${LEVELS.length}: ${ids.length} functions. ${saved.history.length} answered so far.`;
    };
    const answer = (id: string) => {
      if (answered) return;
      answered = true;
      const ok = id === q.answer;
      saved.history = [...saved.history, { ok, level: saved.level }].slice(-200);
      const next = levelAfter(saved.level, saved.history);
      const rose = next !== saved.level;
      saved.level = next;
      void save(saved);
      paint();
      const acc = keyAcc(q.key);
      msg.textContent = `${feedback(q, id)} In ${q.key.replace(/b$/, '♭')} that was ${symbolOf(q.target, acc)}.${rose ? ' New level: more functions to hear.' : ''}`;
      opts.querySelectorAll('button').forEach((b) => { (b as HTMLButtonElement).disabled = true; });
      nextRow.hidden = false;
      const hit = [...opts.querySelectorAll('button')].find((b) => b.firstElementChild?.textContent === funcById(q.answer).numeral);
      hit?.classList.add('right');
      play(false);
    };
    const nextBtn = button('Next chord', { kind: 'primary', onclick: () => { q = ask(saved.level, Math.random, q); answered = false; msg.textContent = 'Listen to the key, then the chord on its own. What is its job?'; nextRow.hidden = true; paint(); play(true); } });
    const nextRow = h('div', { class: 'row' }, nextBtn);
    nextRow.hidden = true;
    page.append(h('a', { class: 'back', href: '#/library/decks' }, '← Decks'),
      h('header', {}, h('div', { class: 'eyebrow' }, 'Hear the function'), h('h1', {}, 'What is this chord’s job?')),
      h('div', { class: 'row' }, button('Play it', { kind: 'primary', onclick: () => play(true) }), button('Chord only', { kind: 'secondary', onclick: () => play(false) })),
      msg, opts, nextRow, level,
      h('p', { class: 'hint' }, `Sound only: nothing here is MIDI out. ${FUNCS.length} functions in all; they arrive three, six, then nine at a time.`));
    paint();
  }
  return () => { alive = false; band.stop(); };
}
