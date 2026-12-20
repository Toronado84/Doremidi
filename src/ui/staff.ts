// The staff view (B5.7): VexFlow, loaded only when it is opened, so it never counts towards the first-load budget.
import { lengthOf, parseHand, timeOf, type Piece, type PNote } from '../core/piece.ts';

const NAMES = ['c', 'c', 'd', 'd', 'e', 'f', 'f', 'g', 'g', 'a', 'a', 'b'];
const SHARP_PC = [false, true, false, true, false, false, true, false, true, false, true, false];
const FLAT_KEYS = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'];

const VALUES: [number, string][] = [[4, 'w'], [3, 'hd'], [2, 'h'], [1.5, 'qd'], [1, 'q'], [0.75, '8d'], [0.5, '8'], [0.25, '16']];
const nearest = (beats: number) => VALUES.reduce((a, b) => (Math.abs(b[0] - beats) < Math.abs(a[0] - beats) ? b : a));

function keyName(midi: number, flats: boolean): { key: string; acc: string } {
  const pc = midi % 12;
  const oct = Math.floor(midi / 12) - 1;
  if (!SHARP_PC[pc]) return { key: `${NAMES[pc]}/${oct}`, acc: '' };
  if (flats) return { key: `${['d', 'e', 'g', 'a', 'b'][[1, 3, 6, 8, 10].indexOf(pc)]}/${oct}`, acc: 'b' };
  return { key: `${NAMES[pc]}/${oct}`, acc: '#' };
}

/** Draw `bars` (1-based numbers) of the right hand, a few to a line. Returns when drawn. */
export async function drawStaff(host: HTMLElement, p: Piece, from: number, to: number, perLine?: number): Promise<Map<number, HTMLElement>> {
  const VF = await import('vexflow');
  host.replaceChildren();
  const inner = document.createElement('div');
  inner.className = 'staff-inner';
  host.append(inner);
  const marks = new Map<number, HTMLElement>();
  const flats = FLAT_KEYS.includes(p.key);
  const width = Math.max(280, host.clientWidth || 360);
  // Bigger notation: drawn at 1.6x, one bar to a line on a phone held upright, two when there is room.
  const S = 1.6;
  const per = perLine ?? (width < 560 ? 1 : 2);
  const lw = Math.floor(width / S);
  const barW = Math.floor((lw - 16) / per);
  const count = to - from + 1;
  const lines = Math.ceil(count / per);
  const LINE = 150;
  const renderer = new VF.Renderer(inner as HTMLDivElement, VF.Renderer.Backends.SVG);
  renderer.resize(width, Math.ceil((lines * LINE + 20) * S));
  const ctx = renderer.getContext();
  ctx.scale(S, S);
  ctx.setFillStyle('#EEF3F1'); ctx.setStrokeStyle('#EEF3F1');
  ctx.setFont('JetBrains Mono, monospace', 11, 'normal');
  const ink = { fillStyle: '#EEF3F1', strokeStyle: '#EEF3F1' };
  for (let i = 0; i < count; i++) {
    const n = from + i;
    const bar = p.bars[n - 1];
    const first = i % per === 0;
    const x = 8 + (i % per) * barW, y = Math.floor(i / per) * LINE + 34;
    const stave = new VF.Stave(x, y, barW);
    if (first) { stave.addClef('treble'); stave.addKeySignature(p.key); }
    const barTime = timeOf(p, bar);
    if (i === 0 || barTime !== timeOf(p, p.bars[n - 2])) stave.addTimeSignature(barTime);
    const [num, den] = barTime.split('/').map(Number);
    stave.setContext(ctx).draw();
    // Bar number and the chords above the bar, in words.
    ctx.fillText(String(n), x + 2, y - 26);
    ctx.setFont('Space Grotesk, sans-serif', 14, 'normal');
    // Chords stay small and quiet: the notes are what is being read. One chord per share of the bar.
    ctx.setFillStyle('#A9B8B5');
    ctx.setFont('Space Grotesk, sans-serif', 11, 'normal');
    const k = Math.max(1, bar.chords.length);
    bar.chords.forEach((c, ci) => ctx.fillText(c, x + 8 + ci * Math.floor((barW - 16) / k), y - 8));
    ctx.setFillStyle('#EEF3F1');
    ctx.setFont('JetBrains Mono, monospace', 11, 'normal');
    const mark = document.createElement('div');
    mark.className = 'scur';
    mark.style.cssText = `left:${Math.round(x * S)}px;top:${Math.round((y - 20) * S)}px;width:${Math.round(barW * S)}px;height:${Math.round((LINE - 36) * S)}px`;
    inner.append(mark);
    marks.set(n, mark);
    let hand: PNote[] = [];
    try { hand = parseHand(bar.rh); } catch { /* the verify screen shows why */ }
    if (!hand.length) continue;
    const notes = hand.map((h) => {
      const [, dur] = nearest(h.beats);
      if (h.rest) { const r = new VF.StaveNote({ keys: ['b/4'], duration: `${dur.replace('d', '')}r`, ...(dur.endsWith('d') ? { dots: 1 } : {}) }); r.setStyle(ink); return r; }
      const ks = h.pitches.map((m) => keyName(m, flats));
      const sn = new VF.StaveNote({ keys: ks.map((k) => k.key), duration: dur.replace('d', ''), clef: 'treble', ...(dur.endsWith('d') ? { dots: 1 } : {}) });
      ks.forEach((k, idx) => { if (k.acc) sn.addModifier(new VF.Accidental(k.acc), idx); });
      if (dur.endsWith('d')) VF.Dot.buildAndAttach([sn], { all: true });
      sn.setStyle(ink);
      return sn;
    });
    const voice = new VF.Voice({ numBeats: num, beatValue: den }).setMode(VF.Voice.Mode.SOFT);
    voice.addTickables(notes);
    stave.setNoteStartX(stave.getNoteStartX() + 14);
    const beams = VF.Beam.generateBeams(notes as never);
    new VF.Formatter().joinVoices([voice]).formatToStave([voice], stave);
    voice.draw(ctx, stave);
    beams.forEach((b) => { b.setStyle(ink); b.setContext(ctx).draw(); });
  }
  return marks;
}

// ---------- the scrolling strip (Play-along) ----------

export interface Strip {
  scale: number;
  width: number;
  height: number;
  /** Where each beat sits, left to right, so the strip can be scrolled to a point in time. */
  anchors: { beat: number; x: number }[];
  bars: { n: number; beat: number; x: number; w: number }[];
  /** The drawn notes, by the beat they start on. */
  notes: { beat: number; els: Element[] }[];
}

/** One line of bars side by side, right hand on a treble staff and/or left hand on a bass staff. Sizes are in CSS px. */
export async function drawStrip(host: HTMLElement, p: Piece, from: number, to: number, hand: 'rh' | 'lh' | 'both', S = 1.5): Promise<Strip> {
  const VF = await import('vexflow');
  host.replaceChildren();
  const flats = FLAT_KEYS.includes(p.key);
  const PPB = 62;                      // logical px per beat
  const hands: ('rh' | 'lh')[] = hand === 'both' ? ['rh', 'lh'] : [hand];
  const ROW = 108, TOP = 36;
  const logicalH = TOP + hands.length * ROW + 10;
  const bars = p.bars.filter((b) => b.n >= from && b.n <= to);
  const widths = bars.map((b, i) => Math.max(96, timeBeats(p, b) * PPB) + (i === 0 ? 70 : 0));
  const total = widths.reduce((a, b) => a + b, 0) + 24;
  const renderer = new VF.Renderer(host as HTMLDivElement, VF.Renderer.Backends.SVG);
  renderer.resize(Math.ceil(total * S), Math.ceil(logicalH * S));
  const ctx = renderer.getContext();
  ctx.scale(S, S);
  ctx.setFillStyle('#EEF3F1'); ctx.setStrokeStyle('#EEF3F1');
  const ink = { fillStyle: '#EEF3F1', strokeStyle: '#EEF3F1' };
  const anchors: Strip['anchors'] = [];
  const outBars: Strip['bars'] = [];
  const notes: Strip['notes'] = [];
  let x = 8, beat = 0;
  bars.forEach((bar, i) => {
    const w = widths[i];
    const len = timeBeats(p, bar);
    const barTime = timeOf(p, bar);
    const [num, den] = barTime.split('/').map(Number);
    outBars.push({ n: bar.n, beat, x, w });
    ctx.setFont('JetBrains Mono, monospace', 11, 'normal');
    ctx.setFillStyle('#6F8481');
    ctx.fillText(String(bar.n), x + 4, 14);
    const barAnchors: { beat: number; x: number }[] = [];
    hands.forEach((hd, row) => {
      const clef = hd === 'rh' ? 'treble' : 'bass';
      const stave = new VF.Stave(x, TOP + row * ROW, w);
      if (i === 0) { stave.addClef(clef); stave.addKeySignature(p.key); }
      if (i === 0 || barTime !== timeOf(p, p.bars[bar.n - 2])) stave.addTimeSignature(barTime);
      stave.setContext(ctx).draw();
      let parsed: PNote[] = [];
      try { parsed = parseHand(hd === 'rh' ? bar.rh : bar.lh); } catch { /* the verify screen shows why */ }
      if (!parsed.length) { anchors.push({ beat, x: stave.getNoteStartX() + 10 }); barAnchors.push({ beat, x: stave.getNoteStartX() + 6 }); return; }
      const vn = parsed.map((hn) => {
        const [, dur] = nearest(hn.beats);
        if (hn.rest) { const r = new VF.StaveNote({ keys: [clef === 'treble' ? 'b/4' : 'd/3'], duration: `${dur.replace('d', '')}r`, clef, ...(dur.endsWith('d') ? { dots: 1 } : {}) }); r.setStyle(ink); return r; }
        const ks = hn.pitches.map((m) => keyName(m, flats));
        const sn = new VF.StaveNote({ keys: ks.map((q) => q.key), duration: dur.replace('d', ''), clef, ...(dur.endsWith('d') ? { dots: 1 } : {}) });
        ks.forEach((q, idx) => { if (q.acc) sn.addModifier(new VF.Accidental(q.acc), idx); });
        if (dur.endsWith('d')) VF.Dot.buildAndAttach([sn], { all: true });
        sn.setStyle(ink);
        return sn;
      });
      const voice = new VF.Voice({ numBeats: num, beatValue: den }).setMode(VF.Voice.Mode.SOFT);
      voice.addTickables(vn);
      stave.setNoteStartX(stave.getNoteStartX() + 12);
      const beams = VF.Beam.generateBeams(vn as never);
      new VF.Formatter().joinVoices([voice]).formatToStave([voice], stave);
      voice.draw(ctx, stave);
      beams.forEach((bm) => { bm.setStyle(ink); bm.setContext(ctx).draw(); });
      let t = beat;
      parsed.forEach((hn, idx) => {
        if (!hn.rest) {
          const el = vn[idx].getSVGElement();
          const ax = vn[idx].getAbsoluteX();
          if (el) {
            if (hd === 'lh') el.classList.add('lh');
            const have = notes.find((q) => Math.abs(q.beat - t) < 1e-6);
            if (have) have.els.push(el); else notes.push({ beat: t, els: [el] });
          }
          if (!anchors.some((q) => Math.abs(q.beat - t) < 1e-6)) anchors.push({ beat: t, x: ax + 8 });
          barAnchors.push({ beat: t, x: ax });
        }
        t += hn.beats;
      });
    });
    // Chord names sit over the beat they start on, small and cool.
    ctx.setFont('Space Grotesk, sans-serif', 13, 'normal'); ctx.setFillStyle('#A9B8B5');
    const kk = Math.max(1, bar.chords.length);
    bar.chords.forEach((c, ci) => {
      const cb = beat + (ci * len) / kk;
      const near = barAnchors.filter((q) => q.beat <= cb + 1e-6).sort((q1, q2) => q2.beat - q1.beat)[0];
      ctx.fillText(c, (near ? near.x : x + 70) - 2, 30);
    });
    ctx.setFillStyle('#EEF3F1');
    beat += len;
    x += w;
  });
  anchors.push({ beat, x: x - 6 });
  anchors.sort((a, b) => a.beat - b.beat);
  for (let i = 1; i < anchors.length; i++) if (anchors[i].x < anchors[i - 1].x + 1) anchors[i].x = anchors[i - 1].x + 1;
  return { scale: S, width: total * S, height: logicalH * S, anchors, bars: outBars, notes };
}

const timeBeats = (p: Piece, b: Piece['bars'][number]) => lengthOf(p, b);

// ---------- the whole score (Part A) ----------

export interface ScoreDraw {
  scale: number;
  perLine: number;
  width: number;
  height: number;
  /** Each bar's box in CSS px, inside the drawn score. */
  rects: Map<number, { x: number; y: number; w: number; h: number }>;
}

/** The whole piece as systems of 1 to 4 bars: treble and bass together when any bar has a left hand. */
export async function drawScore(host: HTMLElement, p: Piece, o: { scale: number; width: number }): Promise<ScoreDraw> {
  const VF = await import('vexflow');
  host.replaceChildren();
  const S = o.scale;
  const flats = FLAT_KEYS.includes(p.key);
  const hasLh = p.bars.some((b) => b.lh.trim() !== '');
  const lw = o.width / S, EXTRA = 64, MIN = 96;
  const perLine = Math.max(1, Math.min(4, Math.floor((lw - 16 - EXTRA) / MIN)));
  const unit = (lw - 16 - EXTRA) / perLine;
  const TOP = 40, GAP = 100, SYS = hasLh ? 270 : 150;
  const lines = Math.ceil(p.bars.length / perLine);
  const renderer = new VF.Renderer(host as HTMLDivElement, VF.Renderer.Backends.SVG);
  const H = lines * SYS + 20;
  renderer.resize(Math.ceil(o.width), Math.ceil(H * S));
  const ctx = renderer.getContext();
  ctx.scale(S, S);
  const ink = { fillStyle: '#EEF3F1', strokeStyle: '#EEF3F1' };
  const rects: ScoreDraw['rects'] = new Map();
  p.bars.forEach((bar, i) => {
    const line = Math.floor(i / perLine), col = i % perLine;
    const w = unit + (col === 0 ? EXTRA : 0);
    const x = col === 0 ? 8 : 8 + EXTRA + unit * col;
    const yT = line * SYS + TOP, yB = yT + GAP;
    rects.set(bar.n, { x: x * S, y: (yT - 34) * S, w: w * S, h: ((hasLh ? yB + 80 : yT + 80) - (yT - 34)) * S });
    const barTime = timeOf(p, bar);
    const [num, den] = barTime.split('/').map(Number);
    ctx.setFont('JetBrains Mono, monospace', 11, 'normal'); ctx.setFillStyle('#6F8481');
    ctx.fillText(String(bar.n), x + 3, yT - 22);
    ctx.setFont('Space Grotesk, sans-serif', 11, 'normal'); ctx.setFillStyle('#A9B8B5');
    const k = Math.max(1, bar.chords.length);
    bar.chords.forEach((c, ci) => ctx.fillText(c, x + (col === 0 ? EXTRA : 8) + ci * Math.floor((w - (col === 0 ? EXTRA : 8) - 6) / k), yT - 8));
    ctx.setFillStyle('#EEF3F1');
    const staves: [string, number, string][] = [['treble', yT, bar.rh]];
    if (hasLh) staves.push(['bass', yB, bar.lh]);
    const drawn = staves.map(([clef, y, src]) => {
      const stave = new VF.Stave(x, y, w);
      if (col === 0) { stave.addClef(clef); stave.addKeySignature(p.key); }
      if (i === 0 || barTime !== timeOf(p, p.bars[i - 1])) stave.addTimeSignature(barTime);
      stave.setContext(ctx).draw();
      let parsed: PNote[] = [];
      try { parsed = parseHand(src); } catch { /* the verify screen shows why */ }
      if (parsed.length) {
        const vn = parsed.map((hn) => {
          const [, dur] = nearest(hn.beats);
          if (hn.rest) { const r = new VF.StaveNote({ keys: [clef === 'treble' ? 'b/4' : 'd/3'], duration: `${dur.replace('d', '')}r`, clef, ...(dur.endsWith('d') ? { dots: 1 } : {}) }); r.setStyle(ink); return r; }
          const ks = hn.pitches.map((m) => keyName(m, flats));
          const sn = new VF.StaveNote({ keys: ks.map((q) => q.key), duration: dur.replace('d', ''), clef, ...(dur.endsWith('d') ? { dots: 1 } : {}) });
          ks.forEach((q, idx) => { if (q.acc) sn.addModifier(new VF.Accidental(q.acc), idx); });
          if (dur.endsWith('d')) VF.Dot.buildAndAttach([sn], { all: true });
          sn.setStyle(ink);
          return sn;
        });
        const voice = new VF.Voice({ numBeats: num, beatValue: den }).setMode(VF.Voice.Mode.SOFT);
        voice.addTickables(vn);
        const beams = VF.Beam.generateBeams(vn as never);
        new VF.Formatter().joinVoices([voice]).formatToStave([voice], stave);
        voice.draw(ctx, stave);
        beams.forEach((bm) => { bm.setStyle(ink); bm.setContext(ctx).draw(); });
      }
      return stave;
    });
    if (hasLh) {
      const [a, b] = drawn;
      if (col === 0) new VF.StaveConnector(a, b).setType(VF.StaveConnector.type.BRACE).setContext(ctx).draw();
      new VF.StaveConnector(a, b).setType(VF.StaveConnector.type.SINGLE_LEFT).setContext(ctx).draw();
      new VF.StaveConnector(a, b).setType(VF.StaveConnector.type.SINGLE_RIGHT).setContext(ctx).draw();
    }
  });
  return { scale: S, perLine, width: o.width, height: H * S, rects };
}
