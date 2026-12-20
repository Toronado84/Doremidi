// The staff view (B5.7): VexFlow, loaded only when it is opened, so it never counts towards the first-load budget.
import { parseHand, type Piece, type PNote } from '../core/piece.ts';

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
export async function drawStaff(host: HTMLElement, p: Piece, from: number, to: number, perLine = 2): Promise<void> {
  const VF = await import('vexflow');
  host.replaceChildren();
  const flats = FLAT_KEYS.includes(p.key);
  const width = Math.max(280, host.clientWidth || 360);
  const barW = Math.floor((width - 44) / perLine);
  const count = to - from + 1;
  const lines = Math.ceil(count / perLine);
  const renderer = new VF.Renderer(host as HTMLDivElement, VF.Renderer.Backends.SVG);
  renderer.resize(width, lines * 130 + 20);
  const ctx = renderer.getContext();
  ctx.setFillStyle('#EEF3F1'); ctx.setStrokeStyle('#EEF3F1');
  const [num, den] = p.time.split('/').map(Number);
  for (let i = 0; i < count; i++) {
    const n = from + i;
    const bar = p.bars[n - 1];
    const x = 10 + (i % perLine) * barW, y = Math.floor(i / perLine) * 130 + 10;
    const stave = new VF.Stave(x, y, barW);
    if (i % perLine === 0) stave.addClef('treble');
    if (i === 0) stave.addTimeSignature(p.time);
    stave.setContext(ctx).draw();
    let hand: PNote[] = [];
    try { hand = parseHand(bar.rh); } catch { /* the verify screen shows why */ }
    if (!hand.length) { ctx.fillText(bar.chords.join('  ') || '', x + 40, y + 20); continue; }
    const ink = { fillStyle: '#EEF3F1', strokeStyle: '#EEF3F1' };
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
    new VF.Formatter().joinVoices([voice]).formatToStave([voice], stave);
    voice.draw(ctx, stave);
  }
}
