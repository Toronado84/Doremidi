// A8 Pieces: the PIECE v1 model, the hand tokenizer and the validators (A8.3). Pure, no DOM.
// A piece is the notes Alex scanned or imported himself. It is stored on the phone and nowhere else.
import { parseSymbol } from './symbols.ts';
import { KEYS, type Key } from './theory.ts';

export type PieceKind = 'chart' | 'lead' | 'score';
export type PieceSource = 'photo' | 'musicxml' | 'manual';
export type Confidence = 'sure' | 'check';

export interface PBar {
  n: number;
  chords: string[];
  rh: string;
  lh: string;
  conf: Confidence;
  /** A bar that opens a piece early may be shorter than the time signature. */
  pickup?: boolean;
  /** This bar's own time signature, only when it differs from the piece's (a 2/4 bar in a 4/4 tune). */
  time?: string;
  /** Alex has looked at this bar and said it is right. */
  verified?: boolean;
  /** Alex marked it for Claude to read again. */
  reread?: boolean;
}

export interface Piece {
  id: string;
  title: string;
  kind: PieceKind;
  key: Key;
  time: string;
  tempo: number;
  feel: string;
  source: PieceSource;
  sections: Record<string, [number, number]>;
  roadmap: string[];
  bars: PBar[];
  endings: Record<string, number[]>;
  notes?: string;
  createdAt: number;
  /** The scan this piece was read from (the photo stays in `scans`, on the phone). */
  scanId?: string;
  /** Layers Alex has marked as learned (A8.4). */
  layersDone?: string[];
  lastPlayed?: number;
  /** Alex's boss tune: the one he is taking all eight rungs on (Stage 8). */
  boss?: boolean;
  /** The bars he last chose to practise, with the hand, speed and loop. Kept until he clears it. */
  selection?: { from: number; to: number; hand: 'rh' | 'lh' | 'both'; speed: number; loop: boolean };
}

export class PieceError extends Error {}
const bad = (m: string): never => { throw new PieceError(m); };

// ---------- the hand tokenizer ----------

export interface PNote {
  /** MIDI pitches; empty for a rest. */
  pitches: number[];
  beats: number;
  rest: boolean;
  /** Tied from the note before. */
  tie: boolean;
  /** Written accidentals, for the key-signature check: "Bb4" -> "b". */
  accidentals: string[];
}

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const PITCH = /^([A-Ga-g])([#b]?)(-?\d)$/;
const TOKEN = /~?(?:\[[^\]]*\]|[A-Ga-g][#b]?-?\d|r)\/[\d./]+/g;

export const pitchNumber = (tok: string): { midi: number; acc: string } | null => {
  const m = tok.match(PITCH);
  if (!m) return null;
  const pc = LETTER[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return { midi: 12 * (Number(m[3]) + 1) + pc, acc: m[2] };
};

export function parseDuration(s: string): number | null {
  const m = s.match(/^(\d*\.?\d+)(?:\/(\d+))?$/);
  if (!m) return null;
  const v = Number(m[1]) / (m[2] ? Number(m[2]) : 1);
  return Number.isFinite(v) && v > 0 && v <= 16 ? v : null;
}

/** "E5/1 G5/.5 r/1 [C4 E4 G4]/2 ~Bb4/1" to notes. Throws PieceError with a one-line reason. */
export function parseHand(src: string, where = ''): PNote[] {
  const s = src.trim();
  if (!s) return [];
  const found = s.match(TOKEN) ?? [];
  // Everything in the text must be accounted for by tokens: no stray words.
  if (found.join(' ').replace(/\s+/g, '').length !== s.replace(/\s+/g, '').length) {
    const rest = s.replace(TOKEN, '').trim();
    return bad(`${where}can't read "${rest.slice(0, 24)}". Notes look like E5/1, rests r/1, chords [C4 E4 G4]/2.`);
  }
  return found.map((raw) => {
    const tie = raw.startsWith('~');
    const body = tie ? raw.slice(1) : raw;
    const cut = body.lastIndexOf(']') >= 0 ? body.indexOf('/', body.lastIndexOf(']')) : body.indexOf('/');
    const head = body.slice(0, cut), dur = body.slice(cut + 1);
    const beats = parseDuration(dur);
    if (beats === null) return bad(`${where}"${raw}" has a duration the app can't read.`);
    if (head === 'r') return { pitches: [], beats: beats!, rest: true, tie: false, accidentals: [] };
    const names = head.startsWith('[') ? head.slice(1, -1).trim().split(/\s+/) : [head];
    const ps = names.map((nm) => pitchNumber(nm) ?? bad(`${where}"${nm}" is not a pitch like Bb4 or F#3.`));
    return { pitches: ps.map((p) => p!.midi), beats: beats!, rest: false, tie, accidentals: ps.map((p) => p!.acc) };
  });
}

export const TIME_RE = /^\d{1,2}\/(2|4|8|16)$/;
export const barBeats = (time: string): number => {
  const m = time.match(/^(\d{1,2})\/(2|4|8|16)$/);
  return m ? (Number(m[1]) * 4) / Number(m[2]) : 4;
};
/** The time signature a bar is in: its own, or the piece's. */
export const timeOf = (p: Pick<Piece, 'time'>, b: Pick<PBar, 'time'>): string => b.time ?? p.time;
/** Length of a bar in quarter-note beats. */
export const lengthOf = (p: Pick<Piece, 'time'>, b: Pick<PBar, 'time'>): number => barBeats(timeOf(p, b));

// ---------- key signatures ----------

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Is this pitch class in the key's major scale or its relative minor (natural, harmonic and melodic raisings are chromatic)? */
const diatonic = (key: Key, pc: number) => MAJOR.some((i) => (KEYS.indexOf(key) + i) % 12 === pc);

// ---------- validators (A8.3) ----------

export interface BarCheck { n: number; issues: string[]; chromatic: string[]; flagged: boolean }

const SUM_TOLERANCE = 0.02;

export function checkBar(b: PBar, piece: Pick<Piece, 'time' | 'key'>): BarCheck {
  const issues: string[] = [], chromatic: string[] = [];
  const len = barBeats(timeOf(piece, b));
  for (const [hand, src] of [['right hand', b.rh], ['left hand', b.lh]] as const) {
    let notes: PNote[] = [];
    try { notes = parseHand(src, `Bar ${b.n} ${hand}: `); } catch (e) { issues.push((e as Error).message); continue; }
    if (!notes.length) continue;
    const sum = notes.reduce((a, n) => a + n.beats, 0);
    if (b.pickup ? sum > len + SUM_TOLERANCE : Math.abs(sum - len) > SUM_TOLERANCE) issues.push(`${hand} adds up to ${Math.round(sum * 100) / 100} beats; a bar of ${timeOf(piece, b)} has ${len}.`);
    for (const n of notes) {
      n.pitches.forEach((p, i) => {
        if (p < 21 || p > 108) issues.push(`${hand}: pitch ${p} is off the keyboard (21 to 108).`);
        else if (n.accidentals[i] && !diatonic(piece.key, p % 12)) chromatic.push(`${hand}: a chromatic note (${p % 12})`);
        else if (!n.accidentals[i] && !diatonic(piece.key, p % 12)) chromatic.push(`${hand}: a note outside the key signature`);
      });
    }
  }
  for (const c of b.chords) if (!parseSymbol(c)) issues.push(`chord "${c}" doesn't parse.`);
  return { n: b.n, issues, chromatic: [...new Set(chromatic)], flagged: b.conf === 'check' || issues.length > 0 };
}

export const checkAll = (p: Pick<Piece, 'bars' | 'time' | 'key'>): BarCheck[] => p.bars.map((b) => checkBar(b, p));

/** Structure: bar numbers present once and in order, sections and endings point at real bars, the roadmap ends. Throws a one-line reason. */
export function checkStructure(p: Pick<Piece, 'bars' | 'sections' | 'roadmap' | 'endings'>): void {
  if (!p.bars.length) bad('The piece has no bars.');
  p.bars.forEach((b, i) => { if (b.n !== i + 1) bad(`Bar numbers must run 1, 2, 3… once each, in order; bar ${i + 1} is numbered ${b.n}.`); });
  const N = p.bars.length;
  for (const [name, r] of Object.entries(p.sections)) {
    if (r[0] < 1 || r[1] > N || r[0] > r[1]) bad(`Section ${name} runs bars ${r[0]} to ${r[1]}, but the piece has ${N}.`);
  }
  for (const [k, bars] of Object.entries(p.endings)) for (const n of bars) if (n < 1 || n > N) bad(`Ending ${k} names bar ${n}, which is not in the piece.`);
  if (!p.roadmap.length) bad('The roadmap is empty; it must list the sections in play order.');
  for (const s of p.roadmap) if (!(s in p.sections)) bad(`The roadmap names section "${s}", which is not defined.`);
  if (p.roadmap.length > 40) bad('The roadmap is longer than 40 sections; it must end.');
}

// ---------- the PIECE v1 block ----------

export const MAX_BARS = 64;
const SHARP: Record<string, Key> = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' };
export function keyOf(v: unknown): Key {
  if (typeof v !== 'string') return bad('"key" is missing.');
  const t = (v as string).trim().replace('♭', 'b').replace('♯', '#');
  const k = SHARP[t] ?? t;
  return (KEYS as readonly string[]).includes(k) ? (k as Key) : bad(`"key" "${v}" is not a key like C, Bb or F#.`);
}

const txt = (o: Record<string, unknown>, k: string, max: number, optional = false): string => {
  const v = o[k];
  if (optional && (v === undefined || v === null || v === '')) return '';
  if (typeof v !== 'string' || !v.trim()) return bad(`"${k}" is missing or empty.`);
  return v.length > max ? bad(`"${k}" is ${v.length} characters; the most is ${max}.`) : v.trim();
};

/** An object from a PIECE block, checked and normalised. The per-bar notes are not judged here: see `checkAll`. */
export function pieceFromObject(o: Record<string, unknown>, id: string, now = Date.now()): Piece {
  if (typeof o.part === 'string' && !/^1\/1$/.test(o.part)) bad(`This is part ${o.part}. The app takes one block per piece; ask for a block of at most ${MAX_BARS} bars.`);
  const kind = o.kind;
  if (kind !== 'chart' && kind !== 'lead' && kind !== 'score') bad('"kind" must be chart, lead or score.');
  const time = txt(o, 'time', 5);
  if (!TIME_RE.test(time)) bad(`"time" "${time}" must look like 4/4 or 3/4.`);
  const tempo = typeof o.tempo === 'number' ? o.tempo : 100;
  if (!Number.isFinite(tempo) || tempo < 40 || tempo > 240) bad('"tempo" must be 40 to 240.');
  if (!Array.isArray(o.bars)) bad('"bars" must be a list.');
  const bars = o.bars as unknown[];
  if (bars.length > MAX_BARS) bad(`The piece has ${bars.length} bars; the most the app takes in one block is ${MAX_BARS}.`);
  const pb: PBar[] = bars.map((raw, i) => {
    if (!raw || typeof raw !== 'object') return bad(`Bar ${i + 1} is not an object.`);
    const b = raw as Record<string, unknown>;
    const n = b.n;
    if (typeof n !== 'number' || !Number.isInteger(n)) bad(`Bar ${i + 1} has no whole-number "n".`);
    const chords = Array.isArray(b.chords) ? b.chords : [];
    if (chords.some((c) => typeof c !== 'string')) bad(`Bar ${n}: "chords" must be a list of chord symbols.`);
    for (const k of ['rh', 'lh']) if (b[k] !== undefined && typeof b[k] !== 'string') bad(`Bar ${n}: "${k}" must be text.`);
    const conf = b.conf === 'sure' ? 'sure' : 'check'; // anything unmarked is a check
    let barTime: string | undefined;
    if (b.time !== undefined && b.time !== null && b.time !== '') {
      if (typeof b.time !== 'string' || !TIME_RE.test(b.time.trim())) bad(`Bar ${n}: "time" ${JSON.stringify(b.time)} must look like 4/4, 3/4 or 2/4.`);
      if ((b.time as string).trim() !== time) barTime = (b.time as string).trim();
    }
    return { n: n as number, chords: chords as string[], rh: ((b.rh as string) ?? '').trim(), lh: ((b.lh as string) ?? '').trim(), conf, ...(b.pickup === true ? { pickup: true } : {}), ...(barTime ? { time: barTime } : {}) };
  });
  const sec = (o.sections ?? {}) as Record<string, unknown>;
  const sections: Piece['sections'] = {};
  for (const [name, r] of Object.entries(sec)) {
    if (!Array.isArray(r) || r.length !== 2 || r.some((x) => !Number.isInteger(x))) bad(`Section ${name} must be [first bar, last bar].`);
    sections[name] = [(r as number[])[0], (r as number[])[1]];
  }
  if (!Object.keys(sections).length) sections.A = [1, pb.length];
  const roadmap = Array.isArray(o.roadmap) ? (o.roadmap as unknown[]).map(String) : Object.keys(sections);
  const endings: Piece['endings'] = {};
  for (const [k, v] of Object.entries((o.endings ?? {}) as Record<string, unknown>)) {
    if (!Array.isArray(v) || v.some((x) => !Number.isInteger(x))) bad(`Ending ${k} must list bar numbers.`);
    endings[k] = v as number[];
  }
  const piece: Piece = {
    id, title: txt(o, 'title', 80), kind: kind as PieceKind, key: keyOf(o.key), time, tempo: Math.round(tempo), feel: txt(o, 'feel', 24, true) || 'straight',
    source: o.source === 'musicxml' ? 'musicxml' : o.source === 'manual' ? 'manual' : 'photo', sections, roadmap, bars: pb, endings, notes: txt(o, 'notes', 140, true) || undefined, createdAt: now,
  };
  checkStructure(piece);
  // Bars that already pass are verified; flagged ones wait for Alex.
  const checks = checkAll(piece);
  piece.bars.forEach((b, i) => { b.verified = !checks[i].flagged; });
  return piece;
}

/** Bars still waiting for Alex: marked `check`, failing the arithmetic, or marked for a re-read, and not yet verified. */
export const barsToCheck = (p: Pick<Piece, 'bars' | 'time' | 'key'>): number[] => {
  const cs = checkAll(p);
  return p.bars.filter((b, i) => !b.verified && (cs[i].flagged || b.reread)).map((b) => b.n);
};

// ---------- numbers view ----------
const NUM = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
/** "Dm7" in C is "ii7"; "G7" is "V7". Read from the symbol's root and its minor-ness. */
export function numeralOf(sym: string, key: Key): string {
  const c = parseSymbol(sym);
  if (!c) return sym;
  const base = NUM[(c.root - KEYS.indexOf(key) + 12) % 12];
  const minor = c.degrees.includes('b3');
  const dim = c.degrees.includes('b5') && minor;
  const word = minor ? base.toLowerCase().replace(/^(b|#)?(.*)$/, (_m, a, r) => `${a ?? ''}${r}`) : base;
  const ext = c.display.replace(/^[A-G][♭♯]?/, '').replace(/^m(?!∆)/, '');
  return `${word}${dim ? 'ø' : ''}${dim ? ext.replace(/^ø/, '') : ext}`;
}
