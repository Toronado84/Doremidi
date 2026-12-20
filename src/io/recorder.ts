// Browser side of the silent recorder: MIDI in, 5 s flushes, pagehide, wake lock,
// crash recovery. The logic lives in core/capture/recorder.ts.
import { Recorder, type Take, type TakeInit } from '../core/capture/recorder.ts';
import { classifyPort } from '../core/settings.ts';
import { midi } from './midi.ts';
import { setWakeLock } from './wakelock.ts';
import { app } from '../app.ts';
import { recoverOpenTakes, takeSink } from '../store/takes.ts';
import { FLUSH_MS } from '../core/capture/recorder.ts';
import { analyseAndStore } from '../store/analysis.ts';

const rec = new Recorder(takeSink);
const listeners = new Set<() => void>();
let timer = 0;
let wired = false;

const notify = () => listeners.forEach((fn) => fn());

function wire() {
  if (wired) return;
  wired = true;
  // Every message from the listened-to inputs, exactly as received.
  midi.onRaw((ts, data, portId, portName) => {
    if (!rec.active) return;
    // The L6max mixer-control and editor ports are never recorded (M3).
    if (['self', 'avoid'].includes(classifyPort(portName))) return;
    rec.ingest(ts, data, portId, portName);
  });
  const flush = () => { void rec.flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', flush);
}

export const recorder = {
  get active() { return rec.active; },
  get id() { return rec.id; },
  get events() { return rec.eventCount; },
  /** Wall time since Record, for the plain timer. */
  get elapsedMs() { return rec.active ? performance.now() - t0 : 0; },
  onChange(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); },
  marker: (kind: string, n?: number) => rec.marker(performance.now() - t0, kind, n),

  /** `gridAbs` is when bar 1 of the band's grid is heard (performance.now() domain); it becomes `grid.startMs`. */
  async start(init: Partial<TakeInit> & { gridAbs?: number; loopBars?: number } = {}): Promise<void> {
    wire();
    if (rec.active) return;
    t0 = performance.now();
    const { gridAbs, loopBars, ...rest } = init;
    init = rest;
    if (gridAbs !== undefined && init.tempo) init.grid = { startMs: gridAbs - t0, beatMs: 60000 / init.tempo, countInBars: 1, loopBars: loopBars ?? 8 };
    const s = app.settings;
    await rec.start({
      kind: 'free', tempo: s.fallbackTempo, mode: 'freetime', handSplit: s.handSplit,
      ...init,
      settings: { latencyMs: s.latencyMs, jitterFloorMs: s.timing?.floorMs ?? 0, band: !!init.settings?.band },
    }, t0);
    void setWakeLock(true);
    timer = window.setInterval(() => { void rec.flush(); notify(); }, FLUSH_MS);
    notify();
  },

  async stop(): Promise<Take | null> {
    clearInterval(timer);
    if (await rec.discardIfEmpty()) {
      if (!app.settings.standMode) void setWakeLock(false);
      notify();
      return null;
    }
    const t = await rec.stop(performance.now());
    if (!app.settings.standMode) void setWakeLock(false);
    notify();
    // The teacher listens once the take is saved; a failure here never loses the take.
    if (t) void analyseAndStore(t).catch(() => undefined);
    return t;
  },

  /** Boot: close anything a crash left open, and ask the browser not to evict our data. */
  async boot(): Promise<number> {
    wire();
    try { await navigator.storage?.persist?.(); } catch { /* [T] */ }
    return recoverOpenTakes();
  },
};
let t0 = 0;
