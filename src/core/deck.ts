// The voicing deck (Stage 8), with Bridge folded in: each card is one voicing of one chord quality,
// and carries its "bridge" to a progression where it lives. Spaced repetition by days, no streaks.
import { pitchClass } from './notes.ts';
import { KEYS, keyAcc, keyPc, symbolOf, type ChordSpec, type Key, type Quality } from './theory.ts';
import { pcName } from './notes.ts';

export type VoicingId = 'guide' | 'shell137' | 'shell173' | 'rootlessA' | 'rootlessB';
/** Semitones above the root, bottom to top. */
const DEG: Record<Quality, { r: number; third: number; fifth: number; seventh: number; nine: number; thirteen: number }> = {
  maj7: { r: 0, third: 4, fifth: 7, seventh: 11, nine: 2, thirteen: 9 },
  m7: { r: 0, third: 3, fifth: 7, seventh: 10, nine: 2, thirteen: 9 },
  '7': { r: 0, third: 4, fifth: 7, seventh: 10, nine: 2, thirteen: 9 },
  m7b5: { r: 0, third: 3, fifth: 6, seventh: 10, nine: 5, thirteen: 8 },
};
export interface VoicingDef { id: VoicingId; name: string; /** Degrees bottom to top, as written for the player. */ shape: (q: Quality) => { name: string; semis: number }[]; bridge: { chunk: string; text: string } }

const n = (name: string, semis: number) => ({ name, semis });
export const VOICINGS: VoicingDef[] = [
  { id: 'guide', name: 'Guide tones', shape: (q) => [n(q === 'maj7' || q === '7' ? '3' : '♭3', DEG[q].third), n(q === 'maj7' ? '7' : '♭7', DEG[q].seventh)],
    bridge: { chunk: 'maj-251', text: 'In a ii-V-I the 7th of each chord falls to the 3rd of the next. This pair is that line.' } },
  { id: 'shell137', name: 'Shell 1-3-7', shape: (q) => [n('1', 0), n(q === 'maj7' || q === '7' ? '3' : '♭3', DEG[q].third), n(q === 'maj7' ? '7' : '♭7', DEG[q].seventh)],
    bridge: { chunk: 'turnaround', text: 'The comping shape of a turnaround: three notes a chord, the left hand alone.' } },
  { id: 'shell173', name: 'Shell 1-7-3', shape: (q) => [n('1', 0), n(q === 'maj7' ? '7' : '♭7', DEG[q].seventh), n(q === 'maj7' || q === '7' ? '3' : '♭3', DEG[q].third + 12)],
    bridge: { chunk: 'min-251', text: 'The 7th sits next to the root, so the next 3rd is one step away. Good for minor ii-V-i.' } },
  { id: 'rootlessA', name: 'Rootless A', shape: (q) => q === '7' ? [n('3', DEG[q].third), n('13', DEG[q].thirteen), n('♭7', DEG[q].seventh), n('9', DEG[q].nine)]
      : q === 'm7b5' ? [n('♭3', 3), n('♭5', 6), n('♭7', 10), n('11', 5)] : [n(q === 'maj7' ? '3' : '♭3', DEG[q].third), n('5', 7), n(q === 'maj7' ? '7' : '♭7', DEG[q].seventh), n('9', 2)],
    bridge: { chunk: 'maj-251', text: 'Rootless A starts on the 3rd. Play ii with it, then V with Rootless B, and the voices barely move.' } },
  { id: 'rootlessB', name: 'Rootless B', shape: (q) => q === '7' ? [n('♭7', DEG[q].seventh), n('9', DEG[q].nine), n('3', DEG[q].third), n('13', DEG[q].thirteen)]
      : q === 'm7b5' ? [n('♭7', 10), n('11', 5), n('♭3', 3), n('♭5', 6)] : [n(q === 'maj7' ? '7' : '♭7', DEG[q].seventh), n('9', 2), n(q === 'maj7' ? '3' : '♭3', DEG[q].third), n('5', 7)],
    bridge: { chunk: 'backdoor', text: 'Rootless B starts on the 7th. Alternate A and B through a progression and the line stays smooth.' } },
];
export const voicingById = (id: VoicingId) => VOICINGS.find((v) => v.id === id)!;

export interface Card { id: string; voicing: VoicingId; quality: Quality; box: number; due: string; seen: number; right: number; last?: string }
export const QUALITY_LIST: Quality[] = ['m7', '7', 'maj7', 'm7b5'];
export const cardId = (v: VoicingId, q: Quality) => `${v}|${q}`;
export const newDeck = (today: string): Card[] => VOICINGS.flatMap((v) => QUALITY_LIST.map((q) => ({ id: cardId(v.id, q), voicing: v.id, quality: q, box: 0, due: today, seen: 0, right: 0 })));

const GAPS = [0, 1, 3, 7, 14, 30];
const addDays = (day: string, d: number) => { const t = new Date(`${day}T12:00:00`); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };

/** A right answer moves the card up a box (longer gap); a wrong one back one box, due again today. */
export function review(c: Card, ok: boolean, today: string): Card {
  const box = ok ? Math.min(GAPS.length - 1, c.box + 1) : Math.max(0, c.box - 1);
  return { ...c, box, due: ok ? addDays(today, GAPS[box]) : today, seen: c.seen + 1, right: c.right + (ok ? 1 : 0), last: today };
}
export const dueCards = (deck: Card[], today: string) => deck.filter((c) => c.due <= today).sort((a, b) => a.box - b.box || (a.due < b.due ? -1 : 1));

/** The chord to ask for: a key picked at random, so all twelve come round. */
export const chordFor = (c: Card, rnd: () => number = Math.random): { key: Key; chord: ChordSpec } => {
  const key = KEYS[Math.floor(rnd() * KEYS.length)];
  return { key, chord: { root: keyPc(key), quality: c.quality } };
};

export interface DeckCheck { ready: boolean; ok: boolean; fix: string }
/** Judge held notes against a card: the right pitch classes, nothing else, and the right note at the bottom. */
export function checkCard(c: Card, chord: ChordSpec, notes: number[]): DeckCheck {
  const def = voicingById(c.voicing).shape(c.quality);
  const want = def.map((d) => (chord.root + d.semis) % 12);
  const sorted = [...notes].sort((a, b) => a - b);
  const pcs = [...new Set(sorted.map(pitchClass))];
  const acc = keyAcc(KEYS[chord.root] ?? 'C');
  const name = (pc: number) => pcName(pc, acc);
  if (pcs.length < want.length && pcs.every((p) => want.includes(p))) return { ready: false, ok: false, fix: '' };
  const extra = pcs.filter((p) => !want.includes(p));
  if (extra.length) return { ready: true, ok: false, fix: `${name(extra[0])} is not in this voicing of ${symbolOf(chord, acc)}. Leave it out.` };
  const missing = want.filter((p) => !pcs.includes(p));
  if (missing.length) { const d = def[want.indexOf(missing[0])]; return { ready: true, ok: false, fix: `Add the ${d.name} (${name(missing[0])}).` }; }
  if (pitchClass(sorted[0]) !== want[0]) return { ready: true, ok: false, fix: `Put ${name(want[0])}, the ${def[0].name}, at the bottom.` };
  return { ready: true, ok: true, fix: '' };
}

/** The notes the app plays to show a card, near middle C. */
export function showNotes(c: Card, chord: ChordSpec): number[] {
  const out: number[] = []; let lo = c.voicing.startsWith('shell') ? 40 : 52;
  for (const d of voicingById(c.voicing).shape(c.quality)) { const pc = (chord.root + d.semis) % 12; const x = lo + ((pc - lo) % 12 + 12) % 12; out.push(x); lo = x + 1; }
  return out;
}
export const cardTitle = (c: Card) => `${voicingById(c.voicing).name} on a ${({ maj7: 'major 7', m7: 'minor 7', '7': 'dominant 7', m7b5: 'half-diminished' } as const)[c.quality]}`;
