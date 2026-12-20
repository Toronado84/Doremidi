// A8.6 MusicXML import: a second route into pieces. A small hand-written XML reader (no dependency),
// a mapper to the PIECE model, and a zip reader for compressed .mxl (DecompressionStream, no dependency).
// Pure: bytes and strings in, a Piece out. Nothing is saved here.
import { barBeats, checkStructure, pieceFromObject, PieceError, type Piece } from './piece.ts';
import { KEYS, type Key } from './theory.ts';

// ---------- a tiny XML reader ----------
export interface XNode { name: string; attrs: Record<string, string>; kids: XNode[]; text: string }

const ENT: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&apos;': "'" };
const unescape = (s: string) => s.replace(/&(lt|gt|amp|quot|apos);/g, (m) => ENT[m]);

export function parseXml(src: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, kids: [], text: '' };
  const stack: XNode[] = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(src))) {
    if (++n > 2_000_000) throw new PieceError('That file is too large to read.');
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) {
      if (stack.length < 2 || top.name !== m[2]) throw new PieceError('The XML is not well formed.');
      stack.pop();
    } else if (m[3]) {
      const node: XNode = { name: m[3], attrs: {}, kids: [], text: '' };
      for (const a of (m[4] ?? '').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[a[1]] = unescape(a[2] ?? a[3] ?? '');
      top.kids.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined) top.text += unescape(m[6]);
  }
  if (stack.length !== 1) throw new PieceError('The XML is not well formed (a tag is never closed).');
  return root.kids[0] ?? bad('The file has no content.');
}
const bad = (m: string): never => { throw new PieceError(m); };
const kid = (n: XNode, name: string) => n.kids.find((k) => k.name === name);
const kids = (n: XNode, name: string) => n.kids.filter((k) => k.name === name);
const val = (n: XNode | undefined, name: string) => kid(n ?? { name: '', attrs: {}, kids: [], text: '' }, name)?.text.trim() ?? '';

// ---------- zip (.mxl) ----------
const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

export interface ZipEntry { name: string; method: number; compSize: number; offset: number }
export function zipEntries(b: Uint8Array): ZipEntry[] {
  let e = b.length - 22;
  while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
  if (e < 0) throw new PieceError('That is not a zip file.');
  const count = u16(b, e + 10);
  let p = u32(b, e + 16);
  const out: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (u32(b, p) !== 0x02014b50) throw new PieceError('The zip index is damaged.');
    const nameLen = u16(b, p + 28), extra = u16(b, p + 30), comment = u16(b, p + 32);
    out.push({ name: new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen)), method: u16(b, p + 10), compSize: u32(b, p + 20), offset: u32(b, p + 42) });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

export async function zipRead(b: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const o = entry.offset;
  if (u32(b, o) !== 0x04034b50) throw new PieceError('The zip entry is damaged.');
  const start = o + 30 + u16(b, o + 26) + u16(b, o + 28);
  const data = b.subarray(start, start + entry.compSize);
  if (entry.method === 0) return data;
  if (entry.method !== 8) throw new PieceError('That zip uses a compression the app cannot read.');
  if (typeof DecompressionStream === 'undefined') throw new PieceError('This browser cannot unzip a .mxl. Export an uncompressed .musicxml instead.');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Bytes of a .musicxml, .xml or .mxl file to its XML text. */
export async function xmlTextOf(bytes: Uint8Array): Promise<string> {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const es = zipEntries(bytes);
    const container = es.find((x) => x.name === 'META-INF/container.xml');
    let target = es.find((x) => /\.(musicxml|xml)$/i.test(x.name) && !x.name.startsWith('META-INF/'));
    if (container) {
      const rf = parseXml(new TextDecoder().decode(await zipRead(bytes, container)));
      const path = kid(kid(rf, 'rootfiles') ?? rf, 'rootfile')?.attrs['full-path'];
      const hit = es.find((x) => x.name === path);
      if (hit) target = hit;
    }
    if (!target) throw new PieceError('That .mxl has no score inside it.');
    return new TextDecoder().decode(await zipRead(bytes, target));
  }
  return new TextDecoder().decode(bytes);
}

// ---------- mapping ----------
const KIND: Record<string, string> = {
  major: '', minor: 'm', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', 'half-diminished': 'm7b5', 'diminished-seventh': 'dim7', diminished: 'dim',
  augmented: 'aug', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'm9', 'suspended-fourth': 'sus4',
  'dominant-13th': '13', 'minor-11th': 'm11', 'major-minor': 'mMaj7', 'augmented-seventh': 'aug7', 'dominant-11th': '9sus4', 'major-13th': 'maj13', 'minor-13th': 'm13',
};
const ALTER = (a: string) => (a === '1' ? '#' : a === '-1' ? 'b' : '');
const FIFTHS_MAJOR: Key[] = ['C', 'G', 'D', 'A', 'E', 'B', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F']; // index = fifths mod 12
export const keyFromFifths = (f: number, minor: boolean): Key => {
  const major = FIFTHS_MAJOR[((f % 12) + 12) % 12];
  void minor; // a minor key is written as its relative major, as the numerals use the major
  return major;
};

function chordOf(h: XNode): string {
  const root = kid(h, 'root');
  const step = val(root, 'root-step');
  if (!step) return '';
  const kn = kid(h, 'kind');
  const kind = kn?.text.trim() ?? 'major';
  const text = kn?.attrs.text;
  const suffix = kind in KIND ? KIND[kind] : text ?? bad(`Chord kind "${kind}" is not one the app knows.`);
  const bass = kid(h, 'bass');
  return `${step}${ALTER(val(root, 'root-alter'))}${suffix}${bass ? `/${val(bass, 'bass-step')}${ALTER(val(bass, 'bass-alter'))}` : ''}`;
}

const fmt = (b: number): string => {
  const r = Math.round(b * 1000) / 1000;
  for (const d of [3, 6, 12]) { const x = r * d; if (Math.abs(x - Math.round(x)) < 0.002 && Math.abs(r * 2 - Math.round(r * 2)) > 0.01) return `${Math.round(x)}/${d}`; }
  return String(r).replace(/^0\./, '.');
};

interface Ev { staff: number; voice: number; pitches: string[]; beats: number; rest: boolean; tie: boolean }

/** The measures of the first part, as bars. Throws PieceError with a one-line reason. */
export function pieceFromMusicXml(xml: string, id: string, now = Date.now()): Piece {
  const doc = parseXml(xml);
  if (doc.name !== 'score-partwise') bad(doc.name === 'score-timewise' ? 'This is a timewise MusicXML file; the app reads partwise files. Export again as partwise.' : 'This is not a MusicXML score.');
  const part = kid(doc, 'part') ?? bad('The score has no parts.');
  const title = val(kid(doc, 'work'), 'work-title') || val(kid(doc, 'movement-title') ? doc : undefined, 'movement-title') || 'Untitled';
  let firstTime = '', div = 1, time = '4/4', key: Key = 'C', tempo = 100, minor = false, voicesSeen = false, staves = 1;
  const bars: Piece['bars'] = [];
  const barTimes: string[] = [];
  const repeats: { bar: number; dir: 'forward' | 'backward' }[] = [];
  const endingAt: { bar: number; num: string; type: string }[] = [];
  let hasNotes = false, hasChords = false;

  kids(part, 'measure').forEach((m, i) => {
    const n = i + 1;
    const attrs = kid(m, 'attributes');
    if (attrs) {
      if (kid(attrs, 'divisions')) div = Number(val(attrs, 'divisions')) || div;
      const t = kid(attrs, 'time');
      if (t) { time = `${val(t, 'beats')}/${val(t, 'beat-type')}`; if (!firstTime) firstTime = time; }
      const k = kid(attrs, 'key');
      if (k) { minor = val(k, 'mode') === 'minor'; key = keyFromFifths(Number(val(k, 'fifths')) || 0, minor); }
      if (kid(attrs, 'staves')) staves = Number(val(attrs, 'staves')) || 1;
    }
    for (const s of kids(m, 'sound')) if (s.attrs.tempo) tempo = Math.round(Number(s.attrs.tempo)) || tempo;
    for (const d of kids(m, 'direction')) { const s = kid(d, 'sound'); if (s?.attrs.tempo) tempo = Math.round(Number(s.attrs.tempo)) || tempo; }
    for (const b of kids(m, 'barline')) {
      const r = kid(b, 'repeat'); if (r) repeats.push({ bar: n, dir: r.attrs.direction === 'backward' ? 'backward' : 'forward' });
      const e = kid(b, 'ending'); if (e) endingAt.push({ bar: n, num: e.attrs.number ?? '1', type: e.attrs.type ?? 'start' });
    }
    const chords: string[] = [];
    const evs: Ev[] = [];
    let last: Ev | null = null;
    for (const c of m.kids) {
      if (c.name === 'harmony') { const ch = chordOf(c); if (ch) { chords.push(ch); hasChords = true; } }
      else if (c.name === 'note') {
        const dur = Number(val(c, 'duration')) / div;
        const rest = !!kid(c, 'rest');
        const px = kid(c, 'pitch');
        const pitch = px ? `${val(px, 'step')}${ALTER(val(px, 'alter'))}${val(px, 'octave')}` : '';
        if (!rest && !pitch && !kid(c, 'unpitched')) continue;
        const staff = Number(val(c, 'staff')) || 1, voice = Number(val(c, 'voice')) || 1;
        const tie = kids(c, 'tie').some((t) => t.attrs.type === 'stop');
        if (kid(c, 'chord') && last && !last.rest) { last.pitches.push(pitch); continue; }
        if (kid(c, 'grace')) continue;
        last = { staff, voice, pitches: pitch ? [pitch] : [], beats: dur, rest, tie };
        evs.push(last);
        if (!rest) hasNotes = true;
      }
    }
    const hand = (staff: number): string => {
      const mine = evs.filter((e) => e.staff === staff);
      if (!mine.length) return '';
      const lowest = Math.min(...mine.map((e) => e.voice));
      if (mine.some((e) => e.voice !== lowest)) voicesSeen = true;
      return mine.filter((e) => e.voice === lowest).map((e) => `${e.tie ? '~' : ''}${e.rest ? 'r' : e.pitches.length > 1 ? `[${e.pitches.join(' ')}]` : e.pitches[0]}/${fmt(e.beats)}`).join(' ');
    };
    const bar: Piece['bars'][number] = { n, chords, rh: hand(1), lh: staves > 1 ? hand(2) : '', conf: 'sure' };
    const len = barBeats(time);
    if (n === 1 && bar.rh) { const sum = evs.filter((e) => e.staff === 1).reduce((a, e) => a + e.beats, 0); if (sum < len - 0.02) bar.pickup = true; }
    // A measure in a different time signature from the piece's first keeps its own.
    barTimes.push(time);
    bars.push(bar);
  });
  const base = firstTime || '4/4';
  bars.forEach((b, i) => { if (barTimes[i] !== base) b.time = barTimes[i]; });
  if (!bars.length) bad('The score has no measures.');
  if (bars.length > 64) bad(`The score has ${bars.length} bars; the app takes up to 64 in a piece.`);
  if (voicesSeen) bars.forEach((b) => { b.conf = 'check'; });

  // Repeats and endings become a play order, then sections and a roadmap.
  const order = playOrder(bars.length, repeats, endingAt);
  const runs: [number, number][] = [];
  for (const b of order) { const r = runs[runs.length - 1]; if (r && r[1] === b - 1) r[1] = b; else runs.push([b, b]); }
  const names = new Map<string, string>();
  const roadmap = runs.map((r) => { const k = r.join('-'); if (!names.has(k)) names.set(k, String.fromCharCode(65 + names.size)); return names.get(k)!; });
  const sections: Piece['sections'] = {};
  for (const [k, nm] of names) sections[nm] = k.split('-').map(Number) as [number, number];
  const endings: Piece['endings'] = {};
  const ends = endingAt.filter((e) => e.type === 'start');
  ends.forEach((e) => { const stop = endingAt.find((x) => x.bar >= e.bar && x.num === e.num && x.type !== 'start'); endings[e.num] = Array.from({ length: (stop?.bar ?? e.bar) - e.bar + 1 }, (_, j) => e.bar + j); });

  const kind = hasNotes ? (staves > 1 ? 'score' : hasChords ? 'lead' : 'score') : 'chart';
  const piece = pieceFromObject({ title: title.slice(0, 80), kind, key, time: base, tempo: Math.max(40, Math.min(240, tempo)), feel: 'straight', source: 'musicxml', sections, roadmap, bars, endings, notes: minor ? 'Minor key: shown as its relative major.' : undefined }, id, now);
  checkStructure(piece);
  return piece;
}

/** Bars in the order they are played, following repeat signs and first/second endings. */
export function playOrder(n: number, repeats: { bar: number; dir: 'forward' | 'backward' }[], endings: { bar: number; num: string; type: string }[]): number[] {
  const skip = (bar: number, pass: number) => {
    // A bar inside an ending that is not this pass is skipped.
    for (const e of endings) if (e.type === 'start') {
      const stop = endings.find((x) => x.bar >= e.bar && x.num === e.num && x.type !== 'start')?.bar ?? e.bar;
      if (bar >= e.bar && bar <= stop && !e.num.split(/[ ,]+/).includes(String(pass))) return true;
    }
    return false;
  };
  const out: number[] = [];
  let start = 1, pass = 1, bar = 1, guard = 0, lastBack = 0;
  const has = (b: number, dir: 'forward' | 'backward') => repeats.some((r) => r.bar === b && r.dir === dir);
  while (bar <= n && guard++ < 500) {
    if (has(bar, 'forward') && bar > lastBack) { start = bar; pass = 1; }
    if (!skip(bar, pass)) out.push(bar);
    if (has(bar, 'backward')) {
      if (pass === 1) { pass = 2; lastBack = Math.max(lastBack, bar); bar = start; continue; }
    }
    bar++;
  }
  return out;
}

export { KEYS };
