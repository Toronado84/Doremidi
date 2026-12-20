// The Ask card: plain text sent to Alex's Claude Project ("SECOND EAR Coach").
// Contract: docs/COACH_PROJECT.md. Pure, no DOM.
import { stats, touch } from './analysis.ts';
import type { ChordEvent, EarEvent, LineEvent, Take } from './ear.ts';
import { followBars } from './follow.ts';
import { noteText, type NoteNameOptions } from './notes.ts';
import type { Piece } from './piece.ts';
import { fmtOffset, summarise, TIMING_THRESHOLD_MS } from './timing.ts';

export const CARD_LIMIT = 9500; // the q= link is cut near 14,000; stay well under 10,000

export interface AskContext {
  question: string;
  date: Date;
  unit: number | null;
  mode: string;                  // "Live · free play"
  tempo: string;                 // "124 BPM from the Digitakt clock" / "no grid"
  backing: string | null;        // "Dm9 over D2(38)"
  split: number;
  naming: NoteNameOptions;
  /** This week's Set, one line (Amendment 3: every Ask packet carries it). */
  set?: string | null;
  /** The piece the player is playing along with, if any: events are tagged with the bar they most likely belong to. */
  following?: Pick<Piece, 'title' | 'bars' | 'sections' | 'roadmap'> | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function where(e: EarEvent, pieceBar: number | null = null): string {
  const grid = e.place ? `bar ${e.place.bar} beat ${e.place.beat}${e.place.sub ? `.${e.place.sub + 1}` : ''} ${fmtOffset(e.place.offsetMs).toLowerCase()}` : null;
  if (pieceBar === null) return grid ?? 'no grid';
  return grid ? `${grid} · piece bar ${pieceBar}` : `bar ${pieceBar}`;
}

function chordLine(e: ChordEvent, i: number, o: NoteNameOptions, pieceBar: number | null = null): string {
  const notes = e.notes.map((n) => noteText(n, o)).join(' ');
  const name = e.chord ? e.chord.symbol : e.dyad ?? '?';
  const parts = [`${i}. ${name}`];
  if (e.chord?.alt) parts.push(`(also ${e.chord.alt})`);
  if (e.voicing) parts.push(`· ${e.voicing.type}, degrees ${e.voicing.degrees.join(' ')}, ${e.voicing.open ? 'open' : 'closed'} ${e.voicing.spread}`);
  parts.push(`· ${notes}`);
  if (e.bassNote !== null) parts.push(`over bass ${noteText(e.bassNote, o)}`);
  parts.push(`· ${where(e, pieceBar)} · vel ${Math.round(stats(e.vels).mean)}`);
  if (e.lead) parts.push(`· moved ${e.lead.total} st, ${e.lead.common} common, 7th→3rd ${e.lead.seventhToThird ? 'yes' : 'no'}`);
  if (e.clashes.length) parts.push(`· CLASH ${e.clashes.map((c) => `${noteText(c.a, o)}/${noteText(c.b, o)} (${c.partB})`).join(', ')}`);
  return parts.join(' ');
}

function lineLine(e: LineEvent, o: NoteNameOptions, pieceBar: number | null = null): string {
  return `${noteText(e.note, o)} ${e.degree ?? '?'} (${e.role ?? 'no chord'}) ${where(e, pieceBar)} vel ${e.vel}`;
}

/** Build the card from the take, trimming the oldest events to stay under the limit. */
export function buildAskCard(take: Take | null, ctx: AskContext): string {
  const o = ctx.naming;
  const header = [
    `SECOND EAR PACKET v1 · ask · ${ymd(ctx.date)} · Unit ${ctx.unit ?? '-'}${take ? ` · take ${take.id}` : ''}`,
    'Please review as my jazz teacher',
    '',
    `Question: ${ctx.question.trim() || 'Give me feedback on this take'}`,
    '',
    `Context: ${ctx.mode} · ${ctx.tempo}${ctx.backing ? ` · backing ${ctx.backing}` : ''} · hand split ${noteText(ctx.split, o)}${ctx.following ? ` · Following piece: ${ctx.following.title}` : ''}`,
    ...(ctx.set ? [`Set: ${ctx.set}`] : []),
  ];
  if (!take || !take.events.length) return [...header, '', 'No take yet: nothing played since the app opened.'].join('\n');

  const chords = take.events.filter((e): e is ChordEvent => e.kind === 'chord');
  const lines = take.events.filter((e): e is LineEvent => e.kind === 'line');
  const placed = take.events.map((e) => e.place).filter((p): p is NonNullable<typeof p> => !!p);
  const t = summarise(placed);
  const allOnsets = [
    ...chords.flatMap((c) => c.notes.slice(0, c.vels.length).map((n, i) => ({ note: n, vel: c.vels[i] ?? c.vels[0] }))),
    ...lines.map((l) => ({ note: l.note, vel: l.vel })),
  ];
  const tc = touch(allOnsets, ctx.split);
  const strong = lines.filter((l) => l.place?.strong);
  const strongChordTones = strong.filter((l) => l.role === 'chord').length;
  const worst = take.events.filter((e) => e.place).sort((a, b) => Math.abs(b.place!.offsetMs) - Math.abs(a.place!.offsetMs))[0];

  const summary = [
    '',
    `Take ${take.id}: ${chords.length} chords, ${lines.length} right-hand notes.`,
    t.count
      ? `Timing: mean ${Math.round(t.meanMs)} ms, spread ${Math.round(t.spreadMs)} ms, ${Math.round(t.onTime * 100)}% within ±${TIMING_THRESHOLD_MS} ms, ${t.trend}${t.swing ? `, swing ratio ${t.swing.toFixed(2)}` : ''}.`
      : 'Timing: no grid (no clock and the metronome was off).',
    `Touch: LH ${Math.round(tc.left.mean)} ± ${Math.round(tc.left.sd)} (${tc.left.n} notes), RH ${Math.round(tc.right.mean)} ± ${Math.round(tc.right.sd)} (${tc.right.n} notes).`,
    lines.length ? `Right hand: ${strong.length ? `${strongChordTones} of ${strong.length} strong-beat notes were chord tones` : 'no notes on strong beats'}; avoid notes ${lines.filter((l) => l.role === 'avoid').length}.` : '',
    worst ? `Biggest timing error: ${worst.kind === 'chord' ? (worst.chord?.symbol ?? worst.dyad) : noteText(worst.note, o)} at ${where(worst)}.` : '',
    'Mastery: not tracked yet (free play).',
  ].filter(Boolean);

  // Events, newest kept: add from the end until the card is full.
  // Following a piece: align the whole take first, then trim.
  const barOf = ctx.following ? followBars(ctx.following, take.events) : null;
  const eventLines: string[] = [];
  let i = chords.length;
  const body = () => [...header, ...summary, '', 'Chords and right-hand notes, in order:', ...eventLines].join('\n');
  for (let k = take.events.length - 1; k >= 0; k--) {
    const e = take.events[k];
    const pb = barOf ? barOf[k] : null;
    const line = e.kind === 'chord' ? chordLine(e, i--, o, pb) : `   RH ${lineLine(e, o, pb)}`;
    eventLines.unshift(line);
    if (body().length > CARD_LIMIT) {
      eventLines.shift();
      eventLines.unshift(`(${k + 1} earlier events left out to fit)`);
      break;
    }
  }
  return body();
}

/** https://claude.ai/new?q=… with the Project when an ID is set. [T] `project` is undocumented. */
/**
 * Pull the Project id out of whatever Alex pastes: the full Project link
 * (https://claude.ai/project/<id>), a link with extra parts, or the bare id.
 * Returns '' when no id is found.
 */
export function parseProjectId(input: string): string {
  const t = input.trim();
  const uuid = t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (uuid) return uuid[0].toLowerCase();
  const path = t.match(/project\/([A-Za-z0-9_-]{6,})/);
  if (path) return path[1];
  return /^[A-Za-z0-9_-]{6,}$/.test(t) ? t : '';
}

export function claudeLink(card: string, projectId: string): string {
  const q = encodeURIComponent(card);
  return projectId.trim() ? `https://claude.ai/new?project=${encodeURIComponent(projectId.trim())}&q=${q}` : `https://claude.ai/new?q=${q}`;
}
