// Stage 7 (A12.7, A8.6): PIECE validators, the hand tokenizer, MusicXML import, layers. Fixtures are synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { importBlocks } from '../src/core/blocks.ts';
import { barsToCheck, checkAll, parseHand, pieceFromObject, type Piece } from '../src/core/piece.ts';
import { pieceFromMusicXml, playOrder, xmlTextOf, parseXml } from '../src/core/musicxml.ts';
import { layerNotes, playBars } from '../src/core/layers.ts';
import { coachFormats } from '../src/core/formats.ts';

const good = fs.readFileSync(new URL('./fixtures/piece-synthetic.txt', import.meta.url), 'utf8');
const base = () => JSON.parse(good.slice(good.indexOf('{')));
const block = (o: unknown) => `SECOND-EAR-PIECE v1\n${JSON.stringify(o)}`;
const parse = (o: unknown) => importBlocks(block(o))[0];

test('a good PIECE block parses, and bars that check out are verified', () => {
  const r = importBlocks(good)[0];
  assert.ok(r.ok && r.type === 'PIECE');
  const p = (r as { data: Piece }).data;
  assert.equal(p.bars.length, 4);
  assert.deepEqual(p.bars.map((b) => b.verified), [true, false, true, true]);
  assert.deepEqual(barsToCheck(p), [2], 'only the bar marked check waits for Alex');
});

test('tokenizer: notes, rests, chords, ties, thirds', () => {
  const n = parseHand('E5/1 r/.5 [C4 E4 G4]/2 ~Bb4/1/3');
  assert.equal(n.length, 4);
  assert.deepEqual(n[0].pitches, [76]);
  assert.ok(n[1].rest && n[1].beats === 0.5);
  assert.deepEqual(n[2].pitches, [60, 64, 67]);
  assert.ok(n[3].tie && Math.abs(n[3].beats - 1 / 3) < 1e-9 && n[3].pitches[0] === 70);
  assert.throws(() => parseHand('E5/1 hello/2'), /can't read/);
});

test('validator: durations that do not add to the bar flag that bar, with the reason', () => {
  const o = base(); o.bars[0].rh = 'E5/1 G5/1';
  const p = importBlocks(block(o))[0];
  assert.ok(p.ok);
  const c = checkAll((p as { data: Piece }).data)[0];
  assert.ok(c.flagged && /adds up to 2 beats; a bar of 4\/4 has 4/.test(c.issues[0]), c.issues.join());
});

test('validator: a pitch off the keyboard flags the bar', () => {
  const o = base(); o.bars[0].rh = 'C9/4';
  const c = checkAll((importBlocks(block(o))[0] as { data: Piece }).data)[0];
  assert.ok(c.flagged && /off the keyboard/.test(c.issues.join()));
});

test('validator: a chord that does not parse flags the bar', () => {
  const o = base(); o.bars[2].chords = ['Hmaj7'];
  const c = checkAll((importBlocks(block(o))[0] as { data: Piece }).data)[2];
  assert.ok(c.flagged && /doesn't parse/.test(c.issues.join()));
});

test('validator: a missing bar number is refused with one line', () => {
  const o = base(); o.bars.splice(1, 1);
  const r = parse(o);
  assert.ok(!r.ok && /Bar numbers must run 1, 2, 3/.test(r.error));
  assert.ok(!r.ok && r.raw.startsWith('SECOND-EAR-PIECE v1'));
});

test('validator: sections, endings and the roadmap must point at real bars', () => {
  const a = base(); a.sections.A = [1, 9];
  assert.ok(!parse(a).ok && /runs bars 1 to 9/.test((parse(a) as { error: string }).error));
  const b = base(); b.roadmap = ['A', 'Z'];
  assert.match((parse(b) as { error: string }).error, /section "Z"/);
  const c = base(); c.endings = { 1: [12] };
  assert.match((parse(c) as { error: string }).error, /bar 12/);
});

test('validator: unmarked bars default to check, never to sure', () => {
  const o = base(); delete o.bars[0].conf;
  const p = (importBlocks(block(o))[0] as { data: Piece }).data;
  assert.equal(p.bars[0].conf, 'check');
  assert.equal(p.bars[0].verified, false);
});

test('a pickup bar may be short; a long piece is refused with a reason', () => {
  const o = base(); o.bars[0].rh = 'E5/1'; o.bars[0].pickup = true;
  assert.equal(checkAll((importBlocks(block(o))[0] as { data: Piece }).data)[0].flagged, false);
  const big = base(); big.bars = Array.from({ length: 70 }, (_, i) => ({ n: i + 1, chords: ['C'], conf: 'sure' })); big.sections = { A: [1, 70] };
  assert.match((parse(big) as { error: string }).error, /most the app takes in one block is 64/);
  const part = base(); part.part = '1/3';
  assert.match((parse(part) as { error: string }).error, /part 1\/3/);
});

test('chart pieces need no notes', () => {
  const o = { title: 'Changes', kind: 'chart', key: 'F', time: '4/4', tempo: 100, bars: [{ n: 1, chords: ['Fmaj7'], conf: 'sure' }, { n: 2, chords: ['Gm7', 'C7'], conf: 'sure' }] };
  const p = (parse(o) as { data: Piece }).data;
  assert.equal(p.sections.A[1], 2);
  assert.deepEqual(barsToCheck(p), []);
});

test('privacy: no fixture in the repo is a photographed piece, and PIECE examples are marked synthetic', () => {
  for (const f of fs.readdirSync(new URL('./fixtures/', import.meta.url))) {
    const t = fs.readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');
    if (t.includes('SECOND-EAR-PIECE')) assert.match(t, /Synthetic|made-up|synthetic/i, `${f} must be synthetic or public domain`);
  }
});

// ---------- MusicXML ----------
const xml = (measures: string, extra = '') => `<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "x" "y"><score-partwise><work><work-title>Synthetic XML</work-title></work><part-list><score-part id="P1"/></part-list><part id="P1">${measures}</part>${extra}</score-partwise>`;
const note = (step: string, oct: number, dur: number, extra = '') => `<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration>${extra}</note>`;
const harmony = (step: string, kind: string) => `<harmony><root><root-step>${step}</root-step></root><kind>${kind}</kind></harmony>`;
const attrs = `<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>`;

test('MusicXML: chords, notes, ties and rests map to a piece that validates', () => {
  const m1 = `<measure number="1">${attrs}<direction><sound tempo="96"/></direction>${harmony('C', 'major-seventh')}${note('E', 5, 2)}${note('G', 5, 1)}<note><rest/><duration>1</duration></note></measure>`;
  const m2 = `<measure number="2">${harmony('D', 'minor-seventh')}${note('D', 5, 2, '<tie type="start"/>')}${note('D', 5, 2, '<tie type="stop"/>')}</measure>`;
  const p = pieceFromMusicXml(xml(m1 + m2), 'p1');
  assert.equal(p.title, 'Synthetic XML');
  assert.equal(p.source, 'musicxml');
  assert.equal(p.tempo, 96);
  assert.equal(p.kind, 'lead');
  assert.deepEqual(p.bars[0].chords, ['Cmaj7']);
  assert.equal(p.bars[0].rh, 'E5/2 G5/1 r/1');
  assert.equal(p.bars[1].rh, 'D5/2 ~D5/2');
  assert.deepEqual(barsToCheck(p), [], 'MusicXML bars are exact, so none wait');
});

test('MusicXML: two staves become right and left hand; flats and sharps come through', () => {
  const m = `<measure number="1"><attributes><divisions>1</divisions><key><fifths>-1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves></attributes>
    <note><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch><duration>4</duration><staff>1</staff></note><backup><duration>4</duration></backup>
    <note><pitch><step>F</step><octave>2</octave></pitch><duration>4</duration><staff>2</staff></note></measure>`;
  const p = pieceFromMusicXml(xml(m), 'p2');
  assert.equal(p.kind, 'score');
  assert.equal(p.key, 'F');
  assert.equal(p.bars[0].rh, 'Bb4/4');
  assert.equal(p.bars[0].lh, 'F2/4');
});

test('MusicXML: a repeat sign unrolls into a roadmap; first and second endings are honoured', () => {
  assert.deepEqual(playOrder(4, [{ bar: 1, dir: 'forward' }, { bar: 4, dir: 'backward' }], []), [1, 2, 3, 4, 1, 2, 3, 4]);
  const ends = [{ bar: 3, num: '1', type: 'start' }, { bar: 3, num: '1', type: 'stop' }, { bar: 4, num: '2', type: 'start' }, { bar: 4, num: '2', type: 'stop' }];
  assert.deepEqual(playOrder(4, [{ bar: 1, dir: 'forward' }, { bar: 3, dir: 'backward' }], ends), [1, 2, 3, 1, 2, 4]);
  const m = (n: number, inner = '') => `<measure number="${n}">${n === 1 ? attrs : ''}${inner}${harmony('C', 'major')}<note><rest/><duration>4</duration></note></measure>`;
  const p = pieceFromMusicXml(xml(m(1, '<barline><repeat direction="forward"/></barline>') + m(2) + m(3, '<barline><repeat direction="backward"/></barline>')), 'p3');
  assert.equal(playBars(p).join(), '1,2,3,1,2,3');
  assert.deepEqual(p.roadmap, ['A', 'A']);
});

test('MusicXML: a chord kind the app does not know is refused with the name; a timewise file is explained', () => {
  const m = `<measure number="1">${attrs}${harmony('C', 'neapolitan')}<note><rest/><duration>4</duration></note></measure>`;
  assert.throws(() => pieceFromMusicXml(xml(m), 'x'), /neapolitan/);
  assert.throws(() => pieceFromMusicXml('<score-timewise></score-timewise>', 'x'), /timewise/);
  assert.throws(() => pieceFromMusicXml('<score-partwise><part>', 'x'), /not well formed/);
});

test('MusicXML: a second voice in a staff is dropped and the bar is flagged for Alex', () => {
  const m = `<measure number="1">${attrs}${note('C', 5, 4, '<voice>1</voice>')}<backup><duration>4</duration></backup>${note('E', 4, 4, '<voice>2</voice>')}</measure>`;
  const p = pieceFromMusicXml(xml(m), 'v');
  assert.equal(p.bars[0].rh, 'C5/4');
  assert.deepEqual(barsToCheck(p), [1]);
});

test('compressed .mxl: the zip is read with no dependency', async () => {
  const inner = xml(`<measure number="1">${attrs}${note('C', 5, 4)}</measure>`);
  const container = `<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>`;
  // A zip built by hand around deflate-raw data.
  const files = [['META-INF/container.xml', container], ['score.xml', inner]].map(([name, text]) => ({ name, comp: zlib.deflateRawSync(Buffer.from(text)), size: Buffer.byteLength(text) }));
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const f of files) {
    const nm = Buffer.from(f.name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(f.comp.length, 18); lh.writeUInt32LE(f.size, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(f.comp.length, 20); ch.writeUInt32LE(f.size, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, f.comp); central.push(ch, nm); off += 30 + nm.length + f.comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  const zip = new Uint8Array(Buffer.concat([...parts, cd, end]));
  const text = await xmlTextOf(zip);
  assert.equal(parseXml(text).name, 'score-partwise');
  assert.equal(pieceFromMusicXml(text, 'z').bars[0].rh, 'C5/4');
});

// ---------- layers (A8.4) ----------
const piece = () => (importBlocks(good)[0] as { data: Piece }).data;
test('layers: bones are roots and guide tones; shells add nothing above; melody is the right hand only', () => {
  const p = piece();
  const bones = layerNotes(p, 'bones', 120);
  const first = bones.filter((n) => n.at === 0).map((n) => n.note).sort((a, b) => a - b);
  assert.equal(first[0] % 12, 0, 'root of Cmaj7 first');
  assert.deepEqual(first.slice(1).map((n) => n % 12).sort((a, b) => a - b), [4, 11], 'the 3rd and 7th');
  const mel = layerNotes(p, 'melody', 120);
  assert.ok(mel.every((n) => n.note >= 60));
  assert.equal(mel[0].note, 76);
  assert.ok(layerNotes(p, 'together', 120).length > mel.length);
});

test('layers: a tie lengthens the note instead of striking it again; a range plays only those bars', () => {
  const p = piece();
  const mel = layerNotes(p, 'melody', 120, [4, 4]);
  const a4 = mel.filter((n) => n.note === 69);
  assert.equal(a4.length, 2, 'once per pass of the section, not twice per pass');
  assert.ok(a4.every((n) => n.dur > 900), 'tied A4 sounds for 2 beats');
});

test('the formats file documents PIECE', () => assert.match(coachFormats(), /## PIECE/));
