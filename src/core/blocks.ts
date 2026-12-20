// One importer for everything the Coach Project sends back: REPLY, PLAN,
// LESSON and SET blocks (SONG is recognised and held for Stage 4). Finds the
// last block of each type anywhere in pasted text, then validates strictly.
// On any error: one clear line, nothing saved, the raw text kept.
import { drillById, skillById } from './course.ts';
import { isChunkId } from './set.ts';
import { ALLOWED_DEGREES, fitVoicing, hasDegree, isAllowedDegree, parseSymbol } from './symbols.ts';
import { KEYS, type Key } from './theory.ts';
import { PieceError, pieceFromObject, type Piece } from './piece.ts';

export type BlockType = 'REPLY' | 'PLAN' | 'LESSON' | 'SET' | 'SONG' | 'NOTE' | 'PIECE';
export const BLOCK_TYPES: BlockType[] = ['REPLY', 'PLAN', 'LESSON', 'SET', 'SONG', 'NOTE', 'PIECE'];
/** Longest block accepted, in characters. [T] measure Claude's longest lesson. */
export const MAX_BLOCK = 20000;

export interface Reply { take: string; win: string; fix: string; try: string; why: string; drill: { id: string; key: Key; tempo: number }; note?: string }
export interface Plan {
  week_of: string; focus: string; unit: number;
  warmup: { skill: string; key: Key }[];
  drills: { id: string; keys: Key[]; tempo: number }[];
  targets?: { time_to_voice_ms?: number };
  note: string;
}
export interface SetBlock { week_of: string; chapter: string; chapterN: number | null; tune: string; chunk: string; phrase_hint: string; keys: [Key, Key]; note: string }

/** A9.3: a note from the teacher, kept in the notebook. */
export interface NoteBlock { title: string; body: string; assign: string[]; goal?: string }

export type Step =
  | { t: 'say'; text: string }
  | { t: 'chord'; symbol: string; build: string[]; say: string }
  | { t: 'circle'; show: Key[]; arrows: boolean; say: string }
  | { t: 'progression'; chords: string[]; bars: number[]; voicing: string[] | null; say: string; warn: string | null }
  | { t: 'play'; kind: 'chord'; chord: string; degrees: string[]; goal: string | null; say: string }
  | { t: 'play'; kind: 'progression' | 'improv'; chords: string[]; voicing: string[] | null; goal: string | null; say: string; warn: string | null }
  | { t: 'drill'; id: string; keys: Key[]; tempo: number }
  | { t: 'listen'; items: { artist: string; title: string; why: string }[] }
  | { t: 'think'; text: string };

export interface Lesson { id: string; title: string; unit: number; chapter: string; minutes: number; key: Key; tempo: number; steps: Step[] }

export type Parsed =
  | { type: 'REPLY'; ok: true; data: Reply; raw: string }
  | { type: 'PLAN'; ok: true; data: Plan; raw: string }
  | { type: 'LESSON'; ok: true; data: Lesson; raw: string }
  | { type: 'SET'; ok: true; data: SetBlock; raw: string }
  | { type: 'NOTE'; ok: true; data: NoteBlock; raw: string }
  | { type: 'PIECE'; ok: true; data: Piece; raw: string }
  | { type: BlockType; ok: false; error: string; raw: string };

class Bad extends Error {}
const fail = (msg: string): never => { throw new Bad(msg); };

// ---------- finding ----------

/** The JSON object that starts at the first "{" after `from`, braces matched. */
function objectAt(text: string, from: number): string | null {
  const start = text.indexOf('{', from);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/** Every block type found in the text, the last of each, parsed and checked. */
export function importBlocks(text: string): Parsed[] {
  const out: Parsed[] = [];
  for (const type of BLOCK_TYPES) {
    const header = `SECOND-EAR-${type} v1`;
    const at = text.lastIndexOf(header);
    if (at < 0) continue;
    const json = objectAt(text, at + header.length);
    const raw = json ? `${header}\n${json}` : text.slice(at, at + 400);
    out.push(check(type, json, raw));
  }
  return out;
}

export const hasBlock = (text: string) => BLOCK_TYPES.some((t) => text.includes(`SECOND-EAR-${t} v1`));

function check(type: BlockType, json: string | null, raw: string): Parsed {
  try {
    if (!json) fail('No JSON after the header: the block looks cut off.');
    if (json!.length > MAX_BLOCK) fail(`The block is ${json!.length} characters; the most the app takes is ${MAX_BLOCK}.`);
    let v: unknown;
    try {
      v = JSON.parse(json!);
    } catch {
      try { v = JSON.parse(json!.replace(/[“”]/g, '"').replace(/[‘’]/g, "'")); } catch (e) { fail(`The JSON does not parse (${(e as Error).message}).`); }
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) fail('The block is not a JSON object.');
    const o = v as Record<string, unknown>;
    switch (type) {
      case 'REPLY': return { type, ok: true, data: checkReply(o), raw };
      case 'PLAN': return { type, ok: true, data: checkPlan(o), raw };
      case 'LESSON': return { type, ok: true, data: checkLesson(o), raw };
      case 'SET': return { type, ok: true, data: checkSet(o), raw };
      case 'NOTE': return { type, ok: true, data: checkNote(o), raw };
      case 'PIECE': return { type, ok: true, data: checkPiece(o), raw };
      case 'SONG': return fail('Song charts arrive in Stage 4. Keep this message: it can be imported then.');
    }
  } catch (e) {
    if (e instanceof PieceError) return { type, ok: false, error: e.message, raw };
    if (e instanceof Bad) return { type, ok: false, error: e.message, raw };
    throw e;
  }
  return { type, ok: false, error: 'Unknown block.', raw };
}

// ---------- field checks ----------

const str = (o: Record<string, unknown>, k: string, max: number, where = '', optional = false): string => {
  const v = o[k];
  if (optional && (v === undefined || v === null || (typeof v === 'string' && !v.trim()))) return '';
  if (typeof v !== 'string' || !v.trim()) return fail(`${where}"${k}" is missing or empty.`);
  if (v.length > max) return fail(`${where}"${k}" is ${v.length} characters; the most is ${max}.`);
  return v.trim();
};
const int = (o: Record<string, unknown>, k: string, lo: number, hi: number, where = ''): number => {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) return fail(`${where}"${k}" must be a whole number from ${lo} to ${hi}.`);
  return v;
};
const arr = (o: Record<string, unknown>, k: string, lo: number, hi: number, where = ''): unknown[] => {
  const v = o[k];
  if (!Array.isArray(v)) return fail(`${where}"${k}" must be a list.`);
  if (v.length < lo || v.length > hi) return fail(`${where}"${k}" must have ${lo === hi ? lo : `${lo} to ${hi}`} items; it has ${v.length}.`);
  return v;
};
const date = (o: Record<string, unknown>, k: string) => {
  const v = str(o, k, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) fail(`"${k}" must be a date like 2026-12-21.`);
  return v;
};

const SHARPS: Record<string, Key> = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' };
/** Keys as the contract spells them; sharps are accepted and turned into flats. */
export function normKey(v: unknown, where = ''): Key {
  if (typeof v === 'string') {
    const t = v.trim().replace('♭', 'b').replace('♯', '#');
    if ((KEYS as readonly string[]).includes(t)) return t as Key;
    if (SHARPS[t]) return SHARPS[t];
  }
  return fail(`${where}"${String(v)}" is not a key. Use C Db D Eb E F Gb G Ab A Bb B.`);
}
const tempo = (o: Record<string, unknown>, where = '') => int(o, 'tempo', 60, 160, where);
const knownDrill = (id: unknown, where = '') => {
  if (typeof id !== 'string' || !drillById(id)) fail(`${where}drill "${String(id)}" is not in the course map.`);
  return id as string;
};
const chordSym = (s: unknown, where: string) => {
  if (typeof s !== 'string') return fail(`${where}a chord symbol is missing.`);
  const p = parseSymbol(s);
  if (!p) fail(`${where}"${s}" is not a chord symbol the app reads. Write it in ASCII, like Cmaj7, Bm7b5 or G7#11.`);
  return p!;
};
const degreeList = (v: unknown, where: string, k: string): string[] => {
  if (!Array.isArray(v) || !v.length || v.length > 7) return fail(`${where}"${k}" must list 1 to 7 degrees.`);
  for (const d of v) if (!isAllowedDegree(d)) fail(`${where}degree "${String(d)}" is not allowed. Use ${ALLOWED_DEGREES.join(' ')}.`);
  return v as string[];
};

function checkReply(o: Record<string, unknown>): Reply {
  const take = typeof o.take === 'string' ? o.take.slice(0, 40) : fail('"take" is missing (use "" if there was none).');
  const d = o.drill as Record<string, unknown> | undefined;
  if (!d || typeof d !== 'object') fail('"drill" is missing.');
  return {
    take, win: str(o, 'win', 140), fix: str(o, 'fix', 140), try: str(o, 'try', 140), why: str(o, 'why', 140),
    drill: { id: knownDrill(d!.id), key: normKey(d!.key, 'drill: '), tempo: tempo(d!, 'drill: ') },
    note: str(o, 'note', 140, '', true) || undefined,
  };
}

function checkPlan(o: Record<string, unknown>): Plan {
  const warmup = arr(o, 'warmup', 3, 6).map((w, i) => {
    const x = w as Record<string, unknown>;
    if (typeof x?.skill !== 'string' || !skillById(x.skill)) fail(`Warm-up item ${i + 1}: skill "${String(x?.skill)}" is not in the course map.`);
    return { skill: x.skill as string, key: normKey(x.key, `Warm-up item ${i + 1}: `) };
  });
  const drills = arr(o, 'drills', 1, 3).map((w, i) => {
    const x = w as Record<string, unknown>;
    const where = `Drill ${i + 1}: `;
    return { id: knownDrill(x?.id, where), keys: arr(x, 'keys', 1, 12, where).map((k) => normKey(k, where)), tempo: tempo(x, where) };
  });
  const t = o.targets as Record<string, unknown> | undefined;
  const targets = t && typeof t.time_to_voice_ms === 'number' ? { time_to_voice_ms: Math.max(500, Math.min(5000, Math.round(t.time_to_voice_ms))) } : undefined;
  return { week_of: date(o, 'week_of'), focus: str(o, 'focus', 80), unit: int(o, 'unit', 1, 10), warmup, drills, targets, note: str(o, 'note', 140) };
}

function checkPiece(o: Record<string, unknown>): Piece {
  return pieceFromObject(o, `piece-${Date.now().toString(36)}`);
}

function checkNote(o: Record<string, unknown>): NoteBlock {
  const assign = o.assign === undefined ? [] : arr(o, 'assign', 0, 5).map((x, i) => {
    if (typeof x !== 'string' || !x.trim()) return fail(`assign ${i + 1} must be a short text.`);
    if (x.length > 80) return fail(`assign ${i + 1} is ${x.length} characters; the most is 80.`);
    return x.trim();
  });
  return { title: str(o, 'title', 80), body: str(o, 'body', 600), assign, goal: str(o, 'goal', 140, '', true) || undefined };
}

function checkSet(o: Record<string, unknown>): SetBlock {
  const chapter = str(o, 'chapter', 140);
  const m = chapter.match(/Ch(?:apter)?\.?\s*(\d{1,2})/i);
  const keys = arr(o, 'keys', 2, 2).map((k) => normKey(k)) as [Key, Key];
  if (keys[0] === keys[1]) fail('The two keys must be different.');
  if (!isChunkId(o.chunk)) fail(`Chunk "${String(o.chunk)}" is not in the chunk library.`);
  return {
    week_of: date(o, 'week_of'), chapter, chapterN: m ? Number(m[1]) : null, tune: str(o, 'tune', 80),
    chunk: o.chunk as string, phrase_hint: str(o, 'phrase_hint', 280), keys, note: str(o, 'note', 140, '', true),
  };
}

function checkLesson(o: Record<string, unknown>): Lesson {
  const id = str(o, 'id', 48);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail(`"id" must be a slug like "guide-tones-ii-v-i"; got "${id}".`);
  const steps = arr(o, 'steps', 1, 14);
  return {
    id, title: str(o, 'title', 80), unit: int(o, 'unit', 1, 10), chapter: str(o, 'chapter', 140), minutes: int(o, 'minutes', 1, 60),
    key: normKey(o.key), tempo: tempo(o),
    steps: steps.map((s, i) => checkStep(s, i + 1)),
  };
}

function checkStep(raw: unknown, n: number): Step {
  if (!raw || typeof raw !== 'object') return fail(`Step ${n}: not an object.`);
  const s = raw as Record<string, unknown>;
  const t = s.t;
  const where = `Step ${n} (${String(t)}): `;
  for (const k of ['notes', 'midi', 'note_names', 'pitches']) if (k in s) fail(`${where}"${k}" is not accepted. Give chord symbols and degrees; the app works out the notes.`);
  const say = () => str(s, 'say', 280, where);
  switch (t) {
    case 'say': return { t, text: str(s, 'text', 280, where) };
    case 'think': return { t, text: str(s, 'text', 280, where) };
    case 'chord': {
      const c = chordSym(s.symbol, where);
      const build = degreeList(s.build, where, 'build');
      for (const d of build) if (!hasDegree(c, d)) fail(`${where}degree ${d} is not in ${c.display}.`);
      return { t, symbol: s.symbol as string, build, say: say() };
    }
    case 'circle': {
      const show = arr(s, 'show', 1, 12, where).map((k) => normKey(k, where));
      return { t, show, arrows: s.arrows === true, say: say() };
    }
    case 'progression': {
      const { chords, voicing, warn } = progression(s, where, true);
      const bars = arr(s, 'bars', chords.length, chords.length, where).map((b) => {
        if (typeof b !== 'number' || !Number.isInteger(b) || b < 1 || b > 8) fail(`${where}"bars" holds bars per chord, each 1 to 8.`);
        return b as number;
      });
      if (bars.reduce((a, b) => a + b, 0) > 32) fail(`${where}the progression is longer than 32 bars.`);
      return { t, chords, bars, voicing, say: say(), warn };
    }
    case 'play': {
      const kind = s.kind;
      const goal = s.goal === undefined ? null : str(s, 'goal', 140, where);
      if (kind === 'chord') {
        const c = chordSym(s.chord, where);
        const degrees = degreeList(s.degrees ?? s.voicing, where, 'degrees');
        for (const d of degrees) if (!hasDegree(c, d)) fail(`${where}degree ${d} is not in ${c.display}.`);
        return { t, kind, chord: s.chord as string, degrees, goal, say: say() };
      }
      if (kind === 'progression' || kind === 'improv') {
        const { chords, voicing, warn } = progression(s, where, false);
        return { t, kind, chords, voicing, goal, say: say(), warn };
      }
      return fail(`${where}"kind" must be chord, progression or improv.`);
    }
    case 'drill': {
      return { t, id: knownDrill(s.id, where), keys: arr(s, 'keys', 1, 12, where).map((k) => normKey(k, where)), tempo: tempo(s, where) };
    }
    case 'listen': {
      const items = arr(s, 'items', 1, 8, where).map((it, j) => {
        const x = it as Record<string, unknown>;
        const w = `${where}item ${j + 1}: `;
        if ('url' in x || 'link' in x) fail(`${w}links are not used; artist, title and why only.`);
        return { artist: str(x, 'artist', 80, w), title: str(x, 'title', 80, w), why: str(x, 'why', 280, w) };
      });
      return { t, items };
    }
    default:
      return fail(`Step ${n}: "${String(t)}" is not a step type. Use say, chord, circle, progression, play, drill, listen or think.`);
  }
}

/** Chords of a progression, its optional voicing, and a soft warning when the voicing does not fit every chord. */
function progression(s: Record<string, unknown>, where: string, _bars: boolean) {
  const chords = arr(s, 'chords', 1, 32, where).map((c) => { chordSym(c, where); return c as string; });
  if (new Set(chords).size > 12) fail(`${where}more than 12 different chords.`);
  let voicing: string[] | null = null;
  let warn: string | null = null;
  if (s.voicing !== undefined) {
    voicing = degreeList(s.voicing, where, 'voicing');
    const misses = chords.filter((c) => !fitVoicing(parseSymbol(c)!, voicing!));
    if (misses.length) warn = `${voicing.join('-')} does not fit ${[...new Set(misses)].slice(0, 3).map((c) => parseSymbol(c)!.display).join(', ')}; the app voices those its own way.`;
  }
  return { chords, voicing, warn };
}
