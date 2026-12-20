// The staff view (B5.7): VexFlow, loaded only when it is opened, so it never counts towards the first-load budget.
import { parseHand, timeOf, type Piece, type PNote } from '../core/piece.ts';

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
