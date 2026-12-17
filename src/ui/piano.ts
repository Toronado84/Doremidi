// A dark, focused piano: only the keys around what is being played. Keys light
// up in teal with their degree; tensions glow as rings; clashes and avoid notes
// are amber crosses. Built once per range, then classes change, so CSS
// transitions do the fades (honouring reduced motion).
import { pitchClass } from '../core/notes.ts';

const NS = 'http://www.w3.org/2000/svg';
const BLACK = new Set([1, 3, 6, 8, 10]);
const W = 24;          // white key width
const WH = 132;        // white key height
const BW = 15;         // black key width
const BH = 84;         // black key height
const GAP = 2;

export type KeyState = 'chord' | 'tension' | 'avoid' | 'plain' | 'target';
export interface LitKey { note: number; state: KeyState; degree: string | null }

const isBlack = (n: number) => BLACK.has(pitchClass(n));
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** Called on every Resolve (haptics and UI sound live in main, off by default). */
export const resolveHooks: ((notes: number[]) => void)[] = [];

export class Piano {
  readonly svg: SVGSVGElement;
  private keys = new Map<number, SVGGElement>();
  private lo = 0;
  private hi = 0;
  private rootMarker: SVGTextElement | null = null;
  private line: SVGPathElement | null = null;

  constructor(lo = 48, hi = 72) {
    this.svg = el('svg', { class: 'piano', role: 'img', 'aria-label': 'Keyboard' }) as SVGSVGElement;
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
    const defs = el('defs', {});
    defs.innerHTML = `
      <linearGradient id="litW" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2BC4B4" stop-opacity="0.15"/>
        <stop offset="0.55" stop-color="#2BC4B4" stop-opacity="0.75"/>
        <stop offset="1" stop-color="#7FF0E1"/>
      </linearGradient>
      <linearGradient id="litB" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2BC4B4" stop-opacity="0.35"/>
        <stop offset="1" stop-color="#7FF0E1"/>
      </linearGradient>
      <linearGradient id="restW" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#132A2E"/>
        <stop offset="1" stop-color="#18343A"/>
      </linearGradient>
      <filter id="glow" x="-60%" y="-20%" width="220%" height="140%">
        <feGaussianBlur stdDeviation="6"/>
      </filter>`;
    this.svg.append(defs);
    this.setRange(lo, hi); // C3 to C5 by default
  }

  /**
   * The keyboard stays still. It only grows, by whole octaves, when a note
   * falls outside it, and never shrinks or re-animates while you play.
   */
  fit(notes: number[]): void {
    if (!notes.length) return;
    const lo = Math.min(...notes);
    const hi = Math.max(...notes);
    if (lo >= this.lo && hi <= this.hi) return;
    const newLo = Math.max(21, Math.min(this.lo, lo - (lo % 12)));      // down to a C
    const newHi = Math.min(108, Math.max(this.hi, hi - (hi % 12) + 12)); // up to the next C
    this.setRange(newLo, newHi);
  }

  /** Show exactly this range (between sets, never while playing). */
  show(lo: number, hi: number): void {
    if (lo !== this.lo || hi !== this.hi) this.setRange(lo, hi);
  }

  private setRange(lo: number, hi: number): void {
    this.lo = lo;
    this.hi = hi;
    for (const g of this.keys.values()) g.remove();
    this.keys.clear();
    this.clearResolve();
    this.rootMarker?.remove();
    this.rootMarker = null;
    const whitesLayer = el('g', { class: 'whites' });
    const blacksLayer = el('g', { class: 'blacks' });
    let x = 0;
    const xs = new Map<number, number>();
    for (let n = lo; n <= hi; n++) {
      if (isBlack(n)) continue;
      xs.set(n, x);
      x += W;
    }
    for (let n = lo; n <= hi; n++) {
      const black = isBlack(n);
      const kx = black ? (xs.get(n - 1) ?? 0) + W - BW / 2 : xs.get(n)!;
      const w = black ? BW : W - GAP;
      const hgt = black ? BH : WH;
      const g = el('g', { class: `key ${black ? 'black' : 'white'}`, 'data-note': n }) as SVGGElement;
      g.append(
        el('rect', { class: 'halo', x: kx - 2, y: hgt * 0.35, width: w + 4, height: hgt * 0.65, rx: 8, filter: 'url(#glow)' }),
        el('rect', { class: 'body', x: kx, y: 0, width: w, height: hgt, rx: black ? 4 : 6 }),
      );
      const cx = kx + w / 2;
      const cy = hgt - (black ? 16 : 20);
      const mark = el('g', { class: 'mark' });
      mark.append(
        el('circle', { class: 'dotc', cx, cy, r: black ? 6.5 : 8.5 }),
        el('path', { class: 'cross', d: `M${cx - 5} ${cy - 5} L${cx + 5} ${cy + 5} M${cx + 5} ${cy - 5} L${cx - 5} ${cy + 5}` }),
      );
      const deg = el('text', { class: 'deg', x: cx, y: cy - (black ? 14 : 18), 'text-anchor': 'middle' });
      g.append(mark, deg);
      if (n % 12 === 0) {
        const lab = el('text', { class: 'cname', x: cx, y: WH - 4, 'text-anchor': 'middle' });
        lab.textContent = `C${Math.floor(n / 12) - 1}`;
        g.append(lab);
      }
      (black ? blacksLayer : whitesLayer).append(g);
      this.keys.set(n, g);
    }
    this.svg.querySelectorAll('.whites, .blacks').forEach((e) => e.remove());
    this.svg.append(whitesLayer, blacksLayer);
    this.svg.setAttribute('viewBox', `-4 -4 ${x + 6} ${WH + 26}`);
  }

  /**
   * Resolve (Design System v2): the notes snap onto their keys and a thin teal
   * line draws through them, left to right. Stays until the next resolve or clear.
   */
  resolve(notes: number[]): void {
    this.line?.remove();
    this.line = null;
    const pts = [...notes].sort((a, b) => a - b).map((n) => {
      const g = this.keys.get(n);
      const c = g?.querySelector('.dotc');
      if (!g || !c) return null;
      g.classList.remove('snap');
      void (g as unknown as HTMLElement).getBoundingClientRect?.();
      g.classList.add('snap');
      return [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))] as const;
    }).filter((p): p is readonly [number, number] => !!p);
    if (pts.length < 2) return;
    resolveHooks.forEach((fn) => fn(notes));
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const path = el('path', { class: 'resolve-line', d, pathLength: 1 }) as SVGPathElement;
    this.svg.append(path);
    this.line = path;
  }

  clearResolve(): void {
    this.line?.remove();
    this.line = null;
    for (const g of this.keys.values()) g.classList.remove('snap');
  }

  /** Light the given keys; `rootPc` adds an R under the root when the bass supplies it. */
  render(lit: LitKey[], rootPc: number | null): void {
    const byNote = new Map(lit.map((k) => [k.note, k]));
    for (const [n, g] of this.keys) {
      const k = byNote.get(n);
      g.classList.toggle('lit', !!k && k.state !== 'target');
      g.classList.toggle('s-target', k?.state === 'target');
      g.classList.toggle('s-chord', k?.state === 'chord');
      g.classList.toggle('s-tension', k?.state === 'tension');
      g.classList.toggle('s-avoid', k?.state === 'avoid');
      g.classList.toggle('s-plain', k?.state === 'plain');
      const deg = g.querySelector('.deg')!;
      deg.textContent = k?.degree ?? '';
    }
    this.rootMarker?.remove();
    this.rootMarker = null;
    if (rootPc !== null) {
      for (let n = this.lo; n <= this.hi; n++) {
        if (pitchClass(n) !== rootPc) continue;
        const body = this.keys.get(n)?.querySelector('.body');
        if (!body) break;
        const x = Number(body.getAttribute('x')) + Number(body.getAttribute('width')) / 2;
        const t = el('text', { class: 'root-r', x, y: WH + 18, 'text-anchor': 'middle' }) as SVGTextElement;
        t.textContent = 'R';
        this.svg.append(t);
        this.rootMarker = t;
        break;
      }
    }
  }
}
