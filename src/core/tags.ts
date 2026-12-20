// Auto-tagging (Stage 8): which known progressions a tune contains, found from its chord symbols.
// Pure. A tune may modulate, so every chunk is tried from all twelve tonics. Nothing is uploaded.
import { CHUNKS, type Chunk } from './chunks.ts';
import { parseSymbol, type ParsedChord } from './symbols.ts';
import type { Piece } from './piece.ts';
import type { Quality } from './theory.ts';

/** The four qualities the chunk library knows; everything else is unknown (null). */
export function qualityOf(c: ParsedChord): Quality | null {
  const d = new Set(c.degrees);
  if (d.has('b3') && d.has('b5') && d.has('b7')) return 'm7b5';
  if (d.has('b3') && !d.has('b5') && !d.has('bb7')) return 'm7';
  if (d.has('3') && d.has('b7') && !d.has('#5')) return '7';
  if (d.has('3') && !d.has('b7') && !d.has('#5')) return 'maj7';
  return null;
}

export interface Tag {
  chunkId: string;
  name: string;
  /** Where it was found: first bar, last bar, and the tonic it was found from (0 to 11). */
  at: { from: number; to: number; tonic: number }[];
}

type Cell = { root: number; q: Quality }[];

/** Each bar as a list of (root, quality) cells; null for a bar with an unknown chord. */
function cellsOf(p: Piece): (Cell | null)[] {
  return p.bars.map((b) => {
    const out: Cell = [];
    for (const s of b.chords) {
      const c = parseSymbol(s);
      const q = c ? qualityOf(c) : null;
      if (!c || !q) return null;
      out.push({ root: c.root, q });
    }
    return out.length ? out : null;
  });
}

const barMatches = (cell: Cell | null, want: Chunk['bars'][number], tonic: number): boolean =>
  !!cell && cell.length === want.length && want.every(([off, q], i) => cell[i].q === q && cell[i].root === (tonic + off) % 12);

export function tagsOf(p: Piece): Tag[] {
  const cells = cellsOf(p);
  const out: Tag[] = [];
  for (const chunk of CHUNKS) {
    const n = chunk.bars.length;
    const at: Tag['at'] = [];
    for (let i = 0; i + n <= cells.length; i++) {
      for (let tonic = 0; tonic < 12; tonic++) {
        if (chunk.bars.every((w, j) => barMatches(cells[i + j], w, tonic))) {
          // keep the first tonic that fits, and do not report overlapping hits of the same chunk
          if (!at.some((a) => a.from <= p.bars[i + n - 1].n && p.bars[i].n <= a.to)) at.push({ from: p.bars[i].n, to: p.bars[i + n - 1].n, tonic });
          break;
        }
      }
    }
    if (at.length) out.push({ chunkId: chunk.id, name: chunk.name, at });
  }
  // A longer chunk hides the shorter ones it contains in the same bars.
  return out.filter((t) => !out.some((o) => o !== t && CHUNKS.find((c) => c.id === o.chunkId)!.bars.length > CHUNKS.find((c) => c.id === t.chunkId)!.bars.length
    && t.at.every((a) => o.at.some((b) => b.from <= a.from && a.to <= b.to))));
}

/** One line for a card: "Major ii-V-I · Turnaround I-vi-ii-V". */
export const tagLine = (tags: Tag[], max = 3) => tags.slice(0, max).map((t) => t.name).join(' · ') + (tags.length > max ? ` · +${tags.length - max}` : '');
