// The timing field: each onset is a dot placed by its timing error. Loose
// timing scatters like noise; when the last six land inside ±15 ms the dots
// settle onto one clean teal line, and the line draws itself.
import { TIMING_THRESHOLD_MS } from '../core/timing.ts';
import { h } from './dom.ts';

const RANGE = 120; // ms each side
const KEEP = 14;

export class TimingField {
  readonly el: HTMLElement;
  private offsets: number[] = [];
  private dots: HTMLElement;

  constructor() {
    const zoneW = (TIMING_THRESHOLD_MS / RANGE) * 50;
    this.dots = h('div', { class: 'tf-dots' });
    this.el = h('div', { class: 'tfield', role: 'img', 'aria-label': 'Timing: early on the left, late on the right' },
      h('span', { class: 'tf-lab l' }, 'Early'),
      h('div', { class: 'tf-track' },
        h('div', { class: 'tf-zone', style: `left:${50 - zoneW}%;width:${zoneW * 2}%` }),
        h('div', { class: 'tf-axis' }),
        h('div', { class: 'tf-signal' }),
        this.dots),
      h('span', { class: 'tf-lab r' }, 'Late'),
    );
  }

  clear() {
    this.offsets = [];
    this.draw();
  }

  add(offsetMs: number) {
    this.offsets.push(offsetMs);
    if (this.offsets.length > KEEP) this.offsets.shift();
    this.draw();
  }

  private draw() {
    const tight = this.offsets.length >= 6 && this.offsets.slice(-6).every((o) => Math.abs(o) < TIMING_THRESHOLD_MS);
    this.el.classList.toggle('tight', tight);
    this.dots.replaceChildren(
      ...this.offsets.map((o, i) => {
        const x = 50 + (Math.max(-RANGE, Math.min(RANGE, o)) / RANGE) * 48;
        // Scatter grows with the error: noise when loose, a line when tight.
        const seed = Math.sin(i * 91.7 + o * 0.37) * 0.5 + 0.5;
        const spread = tight ? 0 : Math.min(1, Math.abs(o) / 60);
        const y = 50 + (seed - 0.5) * 80 * spread;
        const last = i === this.offsets.length - 1;
        return h('i', {
          class: `${Math.abs(o) < TIMING_THRESHOLD_MS ? 'in' : 'out'}${last ? ' last' : ''}`,
          style: `left:${x}%;top:${y}%;opacity:${(0.3 + (0.7 * (i + 1)) / this.offsets.length).toFixed(2)}`,
        });
      }),
    );
  }
}
