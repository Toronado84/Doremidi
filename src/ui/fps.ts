// Frame-rate readout (Amendment 3: 60 fps on the Pixel 6 during playback).
// Counts animation frames: frames in the last second, and the longest gap.
import { h } from './dom.ts';

export interface FpsMeter { el: HTMLElement; stop(): void; read(): { fps: number; worstMs: number } }

export function fpsMeter(): FpsMeter {
  const el = h('span', { class: 'chip fps mono', title: 'Frames per second, longest frame' }, '— fps');
  const times: number[] = [];
  let raf = 0;
  let last = 0;
  let fps = 0, worst = 0;
  const tick = (t: number) => {
    times.push(t);
    while (times.length && times[0] < t - 1000) times.shift();
    if (t - last > 250) {
      last = t;
      fps = times.length;
      worst = 0;
      for (let i = 1; i < times.length; i++) worst = Math.max(worst, times[i] - times[i - 1]);
      el.textContent = `${fps} fps · ${Math.round(worst)} ms`;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return { el, stop: () => cancelAnimationFrame(raf), read: () => ({ fps, worstMs: worst }) };
}

/** A fixed readout over every screen (?fps in the address). */
export function startFps(): void {
  const m = fpsMeter();
  m.el.classList.add('fps-float');
  document.body.append(m.el);
}
