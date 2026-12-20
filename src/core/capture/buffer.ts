// Lossless MIDI capture (spec Part M). Pure: no DOM, no storage.
//
// A take's `events` is a Uint32Array, four words per event (16 bytes):
//   w0  time since the previous event, in 0.1 ms units (the first is relative to t0)
//   w1  status byte (with channel) in bits 0-7, port index in bits 8-15, flags in bits 16-23
//   w2  data byte 1, raw
//   w3  data byte 2, raw (zero when the message has one data byte)
// Running status is expanded before storage, so every record carries its own status.

export const WORDS = 4;
export const FLAG_CLOCK = 1; // from a clock or transport message
export const FLAG_COUNTED = 2; // reserved
export const TICKS_PER_MS = 10;
/** One clock event is kept per beat (every 24th tick). */
export const CLOCK_PER_BEAT = 24;

/** Data bytes a status byte needs; -1 for SysEx (never stored). */
export function dataLength(status: number): number {
  if (status >= 0xf8) return 0;
  if (status === 0xf0) return -1;
  if (status === 0xf1 || status === 0xf3) return 1;
  if (status === 0xf2) return 2;
  if (status >= 0xf4) return 0; // F4 F5 undefined, F6 tune request, F7 end of SysEx
  const type = status & 0xf0;
  return type === 0xc0 || type === 0xd0 ? 1 : 2;
}

/**
 * Turn a raw byte stream into complete messages, expanding running status.
 * Real-time bytes (F8-FF) may sit anywhere and do not disturb running status.
 * SysEx is skipped to its F7. Stray data bytes with no status are returned as `malformed`.
 */
export function splitStream(bytes: ArrayLike<number>): { messages: number[][]; malformed: number } {
  const messages: number[][] = [];
  let malformed = 0;
  let running = 0;
  let cur: number[] = [];
  let need = 0;
  let inSysex = false;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 0xf8) { messages.push([b]); continue; }
    if (inSysex) { if (b === 0xf7) inSysex = false; continue; }
    if (b & 0x80) {
      cur = [];
      if (b === 0xf7) continue;
      if (b === 0xf0) { inSysex = true; running = 0; continue; }
      if (b >= 0xf0) { running = 0; need = dataLength(b); if (need === 0) { messages.push([b]); continue; } }
      else { running = b; need = dataLength(b); }
      cur = [b];
    } else if (cur.length === 0) {
      if (running) { cur = [running]; need = dataLength(running); cur.push(b); }
      else { malformed++; continue; }
      if (cur.length === need + 1) { messages.push(cur); cur = []; }
    } else {
      cur.push(b);
      if (cur.length === need + 1) { messages.push(cur); cur = []; }
    }
  }
  return { messages, malformed };
}

export interface Ingest {
  /** What happened to the message. */
  result: 'stored' | 'counted' | 'dropped' | 'malformed' | 'skipped';
}

export interface BufferCounts {
  activeSensing: number;
  activeSensingLongestGapMs: number;
  clockTicks: number;
  sysexDropped: number;
  malformed: number;
  dropped: number;
}

export class EventBuffer {
  private data: Uint32Array;
  private n = 0;
  private last: number;
  private clockCount = new Map<number, number>();
  private lastAS = new Map<number, number>();
  readonly counts: BufferCounts = {
    activeSensing: 0, activeSensingLongestGapMs: 0, clockTicks: 0, sysexDropped: 0, malformed: 0, dropped: 0,
  };

  /** `t0` is the take's start in the same clock as the timestamps passed to `push`. */
  readonly t0: number;
  constructor(t0: number, capacityEvents = 4096) {
    this.t0 = t0;
    this.data = new Uint32Array(capacityEvents * WORDS);
    this.last = t0;
  }

  get length(): number { return this.n; }
  /** Timestamp of the last stored event, ms from t0. */
  get lastMs(): number { return this.last - this.t0; }

  private grow() {
    const next = new Uint32Array(this.data.length * 2);
    next.set(this.data);
    this.data = next;
  }

  /** `msg` is one complete message (status byte first). `ts` is the driver's timeStamp in ms. */
  push(ts: number, msg: ArrayLike<number>, port: number): Ingest['result'] {
    const status = msg[0];
    if (!msg.length || !(status & 0x80)) { this.counts.malformed++; return 'malformed'; }
    if (status === 0xf0) { this.counts.sysexDropped++; return 'dropped'; }
    const need = dataLength(status);
    if (need < 0 || msg.length < need + 1) { this.counts.malformed++; return 'malformed'; }
    const d1 = need > 0 ? msg[1] : 0;
    const d2 = need > 1 ? msg[2] : 0;
    if (d1 > 0x7f || d2 > 0x7f) { this.counts.malformed++; return 'malformed'; }
    if (status === 0xfe) {
      this.counts.activeSensing++;
      const prev = this.lastAS.get(port);
      if (prev !== undefined) this.counts.activeSensingLongestGapMs = Math.max(this.counts.activeSensingLongestGapMs, ts - prev);
      this.lastAS.set(port, ts);
      return 'counted';
    }
    let flags = 0;
    if (status === 0xf8) {
      this.counts.clockTicks++;
      const c = (this.clockCount.get(port) ?? 0) + 1;
      this.clockCount.set(port, c);
      if ((c - 1) % CLOCK_PER_BEAT !== 0) return 'counted';
      flags |= FLAG_CLOCK;
    } else if (status >= 0xfa && status <= 0xfc) flags |= FLAG_CLOCK;
    if (this.n * WORDS + WORDS > this.data.length) this.grow();
    const delta = Math.max(0, Math.round((ts - this.last) * TICKS_PER_MS));
    const o = this.n * WORDS;
    this.data[o] = delta;
    this.data[o + 1] = (status | ((port & 0xff) << 8) | (flags << 16)) >>> 0;
    this.data[o + 2] = d1;
    this.data[o + 3] = d2;
    this.n++;
    if (ts > this.last) this.last = ts;
    return 'stored';
  }

  /** A copy of the events so far. */
  snapshot(): Uint32Array { return this.data.slice(0, this.n * WORDS); }
}

export interface Decoded {
  /** ms from the start of the take. */
  t: number;
  status: number;
  /** Status without channel. */
  type: number;
  /** 0-15 for channel messages, else -1. */
  ch: number;
  port: number;
  flags: number;
  d1: number;
  d2: number;
}

/** Read-only view of the stored array. */
export function decode(events: Uint32Array): Decoded[] {
  const out: Decoded[] = [];
  let ticks = 0;
  for (let i = 0; i + WORDS <= events.length; i += WORDS) {
    ticks += events[i];
    const w1 = events[i + 1];
    const status = w1 & 0xff;
    out.push({
      t: ticks / TICKS_PER_MS,
      status,
      type: status >= 0xf0 ? status : status & 0xf0,
      ch: status >= 0xf0 ? -1 : status & 0x0f,
      port: (w1 >>> 8) & 0xff,
      flags: (w1 >>> 16) & 0xff,
      d1: events[i + 2],
      d2: events[i + 3],
    });
  }
  return out;
}

/** The raw bytes of a decoded event, for the raw view and for replay. */
export function bytesOf(e: Decoded): number[] {
  const need = dataLength(e.status);
  return need <= 0 ? [e.status] : need === 1 ? [e.status, e.d1] : [e.status, e.d1, e.d2];
}

const NAMES: Record<number, string> = {
  0x80: 'Note Off', 0x90: 'Note On', 0xa0: 'Key Pressure', 0xb0: 'Control Change', 0xc0: 'Program Change',
  0xd0: 'Channel Pressure', 0xe0: 'Pitch Bend', 0xf1: 'MTC Quarter Frame', 0xf2: 'Song Position', 0xf3: 'Song Select',
  0xf6: 'Tune Request', 0xf8: 'Clock', 0xfa: 'Start', 0xfb: 'Continue', 0xfc: 'Stop', 0xfe: 'Active Sensing', 0xff: 'System Reset',
};
export function typeName(type: number): string { return NAMES[type] ?? `0x${type.toString(16).toUpperCase()}`; }

/** Hex of the stored bytes, e.g. "90 3C 64". */
export function hex(e: Decoded): string {
  return bytesOf(e).map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/** A cheap order-sensitive hash, for the losslessness test. */
export function hashEvents(events: Uint32Array): number {
  let h = 2166136261;
  for (let i = 0; i < events.length; i++) { h ^= events[i]; h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// --- JSON-safe packing for export ---
export function packEvents(events: Uint32Array): string {
  const bytes = new Uint8Array(events.buffer, events.byteOffset, events.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unpackEvents(b64: string): Uint32Array {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new Uint32Array(bytes.buffer, 0, Math.floor(bytes.length / 4));
}
