// The silent recorder (spec Part M, A3.1). Pure: the clock, storage and wake lock
// are the caller's business, so tests can drive it without a browser.
import { EventBuffer, decode } from './buffer.ts';
import { summarise, type TakeSummary } from './summary.ts';
import { deriveNotes, type Note } from '../teacher/notes.ts';

export type TakeKind = 'drill' | 'loop' | 'piece' | 'free';

export interface Take {
  id: string;
  startedAt: number;
  durationMs: number;
  kind: TakeKind;
  refId?: string;
  key?: string;
  tempo: number;
  speedPct?: number;
  bars?: [number, number];
  /** Where the band's grid sits in this take (loops with the band): ms from take start to bar 1, which is the count-in. */
  grid?: { startMs: number; beatMs: number; countInBars: number; loopBars: number };
  /** The chords of one chorus, for a take over a piece: what the band played. */
  gridChords?: { root: number; quality: 'maj7' | 'm7' | '7' | 'm7b5' }[][];
  mode: 'click' | 'freetime';
  aim?: string;
  handSplit?: number;
  /** Lossless raw MIDI, 16 bytes an event (Part M). Empty once evicted. */
  events: Uint32Array;
  ports: { i: number; id: string; name: string }[];
  markers: { t: number; kind: string; n?: number }[];
  t0: number;
  audioT0?: number;
  settings: { latencyMs: number; jitterFloorMs: number; band: boolean };
  selfReport?: { q: string; a: string }[];
  // --- bookkeeping ---
  /** 'open' while recording (and after a crash, until recovered). */
  status: 'open' | 'closed';
  recovered?: boolean;
  rawEvicted?: boolean;
  /** Bytes of raw events held in `takeEvents` (0 once evicted). */
  rawBytes?: number;
  summary?: TakeSummary;
}

export type TakeInit = Pick<Take, 'kind' | 'tempo' | 'mode'> & Partial<Omit<Take, 'id' | 'startedAt' | 'durationMs' | 'events' | 'ports' | 'markers' | 't0' | 'status' | 'summary'>>;

export interface TakeSink {
  /** Called every flush and on pagehide: the whole take so far, status 'open'. */
  saveOpen(take: Take): Promise<void>;
  /** Called once when a take ends: the final take, plus its notes for the ledger. */
  saveClosed(take: Take, notes: Note[]): Promise<void>;
  /** A take with nothing in it is not kept. */
  discard(id: string): Promise<void>;
}

export const FLUSH_MS = 5000;

export class Recorder {
  private buf: EventBuffer | null = null;
  private take: Omit<Take, 'events' | 'durationMs' | 'summary'> | null = null;
  private portIndex = new Map<string, number>();
  private dirty = false;

  private sink: TakeSink;
  private now: () => number;
  constructor(sink: TakeSink, now: () => number = () => Date.now()) { this.sink = sink; this.now = now; }

  get active(): boolean { return !!this.buf; }
  get id(): string | null { return this.take?.id ?? null; }
  get eventCount(): number { return this.buf?.length ?? 0; }
  get elapsedMs(): number { return this.buf ? Math.max(this.buf.lastMs, 0) : 0; }

  /** `t0` is the start in the MIDI timestamp clock (performance.now()). */
  async start(init: TakeInit, t0: number): Promise<string> {
    if (this.buf) throw new Error('A take is already recording.');
    const startedAt = this.now();
    const id = `take-${startedAt.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.buf = new EventBuffer(t0);
    this.portIndex.clear();
    this.take = {
      settings: { latencyMs: 0, jitterFloorMs: 0, band: false },
      ...init,
      id, startedAt, ports: [], markers: [], t0, status: 'open',
    };
    this.dirty = true;
    await this.flush();
    return id;
  }

  marker(t: number, kind: string, n?: number): void {
    if (!this.take) return;
    this.take.markers.push(n === undefined ? { t, kind } : { t, kind, n });
    this.dirty = true;
  }

  /** One complete message from an input. `ts` is the event's own timeStamp. */
  ingest(ts: number, msg: ArrayLike<number>, portId: string, portName: string): void {
    if (!this.buf || !this.take) return;
    let i = this.portIndex.get(portId);
    if (i === undefined) {
      i = this.portIndex.size;
      this.portIndex.set(portId, i);
      this.take.ports.push({ i, id: portId, name: portName });
    }
    if (this.buf.push(ts, msg, i) === 'stored') this.dirty = true;
  }

  /** Write the take so far. Safe to call at any time; a no-op when nothing changed. */
  async flush(): Promise<void> {
    if (!this.buf || !this.take || !this.dirty) return;
    this.dirty = false;
    await this.sink.saveOpen({ ...this.take, events: this.buf.snapshot(), durationMs: Math.round(this.buf.lastMs), status: 'open' });
  }

  /** Stop a take that holds no events: nothing is kept. Returns true when it was empty. */
  async discardIfEmpty(): Promise<boolean> {
    if (!this.buf || !this.take || this.buf.length > 0) return false;
    const id = this.take.id;
    this.buf = null; this.take = null;
    await this.sink.discard(id);
    return true;
  }

  async stop(endTs: number): Promise<Take | null> {
    if (!this.buf || !this.take) return null;
    const events = this.buf.snapshot();
    const durationMs = Math.max(Math.round(endTs - this.take.t0), Math.round(this.buf.lastMs));
    const summary = summarise(events, durationMs, this.buf.counts);
    const closed: Take = { ...this.take, events, durationMs, status: 'closed', summary };
    this.buf = null; this.take = null;
    await this.sink.saveClosed(closed, deriveNotes(events, durationMs).notes);
    return closed;
  }
}

/** Close a take left open by a crash. At most one flush interval of playing is lost. */
export function recoverTake(open: Take): { take: Take; notes: Note[] } {
  const ev = decode(open.events);
  const durationMs = Math.max(open.durationMs, ev.length ? Math.round(ev[ev.length - 1].t) : 0);
  const summary = summarise(open.events, durationMs);
  return {
    take: { ...open, durationMs, status: 'closed', recovered: true, summary },
    notes: deriveNotes(open.events, durationMs).notes,
  };
}
