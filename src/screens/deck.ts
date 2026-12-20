// The voicing deck (Stage 8), with Bridge folded in. One card at a time: a voicing of a chord in a key.
// Play it on the piano; the app checks the notes. Each card says where the voicing lives (its bridge).
import { app } from '../app.ts';
import { cardTitle, checkCard, chordFor, dueCards, newDeck, review, showNotes, voicingById, type Card } from '../core/deck.ts';
import { dayOf } from '../core/mastery.ts';
import { keyAcc, symbolOf, type ChordSpec, type Key } from '../core/theory.ts';
import { band } from '../io/band.ts';
import { db } from '../store/db.ts';
import { h } from '../ui/dom.ts';
import { button, emptyState } from '../ui/kit/controls.ts';

async function loadDeck(today: string): Promise<Card[]> {
  const d = await db();
  const have = (await d.getAll('bridgeCards')) as Card[];
  const want = newDeck(today);
  const missing = want.filter((c) => !have.some((x) => x.id === c.id));
  for (const c of missing) await d.put('bridgeCards', c);
  return [...have.filter((c) => want.some((w) => w.id === c.id)), ...missing];
}
const saveCard = async (c: Card) => { await (await db()).put('bridgeCards', c); };

export function mountDeck(root: HTMLElement): () => void {
  const page = h('div', { class: 'page deck' });
  root.append(page);
  let alive = true, off = () => {};
  const today = dayOf(new Date());
  void loadDeck(today).then((deck) => { if (alive) build(deck); });
  function build(deck: Card[]) {
    let card: Card | null = null, chord: ChordSpec = { root: 0, quality: 'maj7' }, key: Key = 'C', settled = false;
    const stage = h('div', { class: 'stack' });
    const count = () => dueCards(deck, today).length;
    const next = () => {
      off();
      const due = dueCards(deck, today);
      settled = false;
      if (!due.length) { card = null; paint(); return; }
      card = due[0];
      const c = chordFor(card); chord = c.chord; key = c.key;
      paint();
      off = app.onNote(() => judge());
    };
    const judge = () => {
      if (!card || settled) return;
      const held = app.sounding().map((x) => x.note);
      const r = checkCard(card, chord, held);
      const line = stage.querySelector('.deck-say') as HTMLElement | null;
      if (!r.ready || !line) return;
      if (r.ok) {
        settled = true;
        line.textContent = 'Yes. That is it.';
        card = review(card, true, today); const i = deck.findIndex((x) => x.id === card!.id); deck[i] = card; void saveCard(card);
        stage.querySelector<HTMLElement>('.deck-next')!.hidden = false;
      } else line.textContent = r.fix;
    };
    const paint = () => {
      if (!card) {
        stage.replaceChildren(emptyState('Nothing due. The deck comes back when a card is ready, in a day or more.'),
          h('p', { class: 'hint' }, `${deck.filter((c) => c.box >= 3).length} of ${deck.length} cards are well settled.`));
        return;
      }
      const def = voicingById(card.voicing);
      const acc = keyAcc(key);
      const shape = def.shape(card.quality).map((d) => d.name).join(' ');
      stage.replaceChildren(
        h('p', { class: 'eyebrow' }, cardTitle(card)),
        h('div', { class: 'deck-chord' }, h('b', {}, symbolOf(chord, acc)), h('span', { class: 'mono' }, shape + ' · bottom to top')),
        h('p', { class: 'deck-say hint', 'aria-live': 'polite' }, 'Play it with your left hand, near middle C. The app listens.'),
        h('div', { class: 'row' },
          button('Hear it', { kind: 'secondary', onclick: () => { band.volume = app.settings.bandVolume; band.playTake(showNotes(card!, chord).map((n, i) => ({ note: n, at: i * 14, dur: 1600, vel: 80 }))); } }),
          button('Not now', { kind: 'quiet', onclick: () => { const c = card!; card = { ...review(c, false, today), due: today }; const i = deck.findIndex((x) => x.id === c.id); deck[i] = card; void saveCard(card); next(); } })),
        h('div', { class: 'row deck-next', hidden: true }, button('Next card', { kind: 'primary', onclick: next })),
        h('section', { class: 'card bridge' }, h('span', { class: 'lbl' }, 'Bridge'), h('p', {}, def.bridge.text),
          h('a', { class: 'btn secondary', href: `#/play/loop/${def.bridge.chunk}/${key}/70/100` }, 'Use it in a loop')));
    };
    page.append(h('a', { class: 'back', href: '#/library/decks' }, '← Decks'),
      h('header', {}, h('div', { class: 'eyebrow' }, 'Voicing deck'), h('h1', {}, 'Voicings, one at a time')),
      h('p', { class: 'hint' }, `${count()} due today of ${deck.length}. A right answer brings the card back later; a wrong one, today.`), stage);
    next();
  }
  return () => { alive = false; off(); band.stop(); };
}
