// The circle of fifths: twelve keys, the ones in play lit in teal, an optional
// thread drawn between them in order (each step drawn left to right in time).
import type { Key } from '../core/theory.ts';

const NS = 'http://www.w3.org/2000/svg';
/** Clockwise from the top, in fifths. Flats, as the app spells keys. */
export const FIFTHS: Key[] = ['C', 'G', 'D', 'A', 'E', 'B', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const label = (k: Key) => k.replace(/b$/, '♭');

const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export class Circle {
  readonly svg: SVGSVGElement;
  private nodes = new Map<Key, SVGGElement>();
  private threadLayer: SVGGElement;
  private R = 78;

  constructor(size: 'small' | 'large' = 'large') {
    this.svg = el('svg', { class: `circle5 ${size}`, viewBox: '-100 -100 200 200', role: 'img', 'aria-label': 'Circle of fifths' }) as SVGSVGElement;
    this.svg.append(el('circle', { class: 'c5-ring', r: this.R, cx: 0, cy: 0 }));
    this.threadLayer = el('g', { class: 'c5-threads' }) as SVGGElement;
    this.svg.append(this.threadLayer);
    FIFTHS.forEach((k, i) => {
      const [x, y] = this.at(i);
      const g = el('g', { class: 'c5-key', 'data-key': k }) as SVGGElement;
      g.append(el('circle', { class: 'c5-dot', cx: x, cy: y, r: 15 }));
      const t = el('text', { class: 'c5-lab', x, y: y + 5, 'text-anchor': 'middle' });
      t.textContent = label(k);
      g.append(t);
      this.svg.append(g);
      this.nodes.set(k, g);
    });
  }

  private at(i: number): [number, number] {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return [Math.cos(a) * this.R, Math.sin(a) * this.R];
  }

  /** Light these keys; `now` is the one in focus. With `arrows`, thread them in order. */
  show(keys: Key[], opts: { now?: Key | null; arrows?: boolean } = {}): void {
    for (const [k, g] of this.nodes) {
      g.classList.toggle('on', keys.includes(k));
      g.classList.toggle('now', opts.now === k);
    }
    this.threadLayer.replaceChildren();
    if (!opts.arrows) return;
    keys.slice(1).forEach((k, i) => {
      const [x1, y1] = this.at(FIFTHS.indexOf(keys[i]));
      const [x2, y2] = this.at(FIFTHS.indexOf(k));
      // A chord, pulled toward the centre so neighbours still read as a curve.
      const path = el('path', {
        class: 'thread-line c5-thread', pathLength: 1,
        d: `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${((x1 + x2) * 0.42).toFixed(1)} ${((y1 + y2) * 0.42).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        style: `animation-delay:${i * 120}ms`,
      });
      this.threadLayer.append(path);
    });
  }
}
