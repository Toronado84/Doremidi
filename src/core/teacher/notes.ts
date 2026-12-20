// The derived note model (spec M5). Built at read time from the raw events; the
// raw array is never modified. Pure: no DOM, no storage.
import { decode, FLAG_CLOCK, type Decoded } from '../capture/buffer.ts';

export interface Note {
  pitch: number; channel: number; port: number;
  onVel: number;
  /** Release velocity, only when the piano really sends it (not 0 and not the default 64). */
  offVel?: number;
  /** ms from take start. */
  tOn: number;
  tOffFinger: number;
  tOffSounding: number;
  pedalAtOn: { sustain: number; sostenuto: number; soft: number };
  stuck?: boolean;
  retriggered?: boolean;
  hand?: 'L' | 'R';
}

export interface NoteModel {
  notes: Note[];
  /** Note Offs with no matching Note On. */
  orphanOffs: number;
  /** A channel-mode message (120, 121, 123) closed sounding notes. */
  flagged: boolean;
  /** Seconds the sustain pedal was down, and the same as a share of the take. */
  sustainMs: number;
}

interface Open { note: Note; fingerDown: boolean; sostHold: boolean; }

const key = (port: number, ch: number, pitch: number) => (port << 12) | (ch << 8) | pitch;
const chKey = (port: number, ch: number) => (port << 4) | ch;

/** `endMs` closes notes still open. Events flagged as clock or transport are ignored. */
export function deriveNotes(events: Uint32Array | Decoded[], endMs?: number): NoteModel {
  const ev = events instanceof Uint32Array ? decode(events) : events;
  const end = endMs ?? (ev.length ? ev[ev.length - 1].t : 0);
  const notes: Note[] = [];
  const open = new Map<number, Open>();      // finger down or still held by a pedal
  const sustain = new Map<number, number>();  // CC values per port+channel
  const sost = new Map<number, number>();
  const soft = new Map<number, number>();
  const sustainDownAt = new Map<number, number>();
  let orphanOffs = 0;
  let flagged = false;
  let sustainMs = 0;

  const close = (o: Open, t: number) => {
    o.note.tOffSounding = Math.max(t, o.note.tOffFinger);
    open.delete(key(o.note.port, o.note.channel, o.note.pitch));
  };
  /** After a pedal moves, settle notes whose fingers are already up. */
  const settle = (port: number, ch: number, t: number) => {
    const ck = chKey(port, ch);
    const susp = (sustain.get(ck) ?? 0) >= 64;
    const sostDown = (sost.get(ck) ?? 0) >= 64;
    for (const o of [...open.values()]) {
      if (o.fingerDown || o.note.port !== port || o.note.channel !== ch) continue;
      if (!susp && !(sostDown && o.sostHold)) close(o, t);
    }
  };

  for (const e of ev) {
    if (e.flags & FLAG_CLOCK) continue;
    const ck = e.ch >= 0 ? chKey(e.port, e.ch) : 0;
    if (e.type === 0x90 && e.d2 > 0) {
      const k = key(e.port, e.ch, e.d1);
      const prev = open.get(k);
      let retriggered = false;
      if (prev) {
        if (prev.fingerDown) prev.note.tOffFinger = e.t;
        prev.fingerDown = false;
        close(prev, e.t);
        retriggered = true;
      }
      const note: Note = {
        pitch: e.d1, channel: e.ch, port: e.port, onVel: e.d2, tOn: e.t, tOffFinger: e.t, tOffSounding: e.t,
        pedalAtOn: { sustain: sustain.get(ck) ?? 0, sostenuto: sost.get(ck) ?? 0, soft: soft.get(ck) ?? 0 },
      };
      if (retriggered) note.retriggered = true;
      notes.push(note);
      open.set(k, { note, fingerDown: true, sostHold: false });
    } else if (e.type === 0x80 || e.type === 0x90) {
      const o = open.get(key(e.port, e.ch, e.d1));
      if (!o || !o.fingerDown) { orphanOffs++; continue; }
      o.fingerDown = false;
      o.note.tOffFinger = e.t;
      if (e.type === 0x80 && e.d2 !== 0 && e.d2 !== 64) o.note.offVel = e.d2;
      const susp = (sustain.get(ck) ?? 0) >= 64;
      const sostDown = (sost.get(ck) ?? 0) >= 64;
      if (!susp && !(sostDown && o.sostHold)) close(o, e.t);
    } else if (e.type === 0xb0) {
      const v = e.d2;
      if (e.d1 === 64) {
        const wasDown = (sustain.get(ck) ?? 0) >= 64;
        sustain.set(ck, v);
        const down = v >= 64;
        if (down && !wasDown) sustainDownAt.set(ck, e.t);
        if (!down && wasDown) { sustainMs += e.t - (sustainDownAt.get(ck) ?? e.t); sustainDownAt.delete(ck); settle(e.port, e.ch, e.t); }
      } else if (e.d1 === 66) {
        const wasDown = (sost.get(ck) ?? 0) >= 64;
        sost.set(ck, v);
        const down = v >= 64;
        if (down && !wasDown) for (const o of open.values()) if (o.fingerDown && o.note.port === e.port && o.note.channel === e.ch) o.sostHold = true;
        if (!down) { for (const o of open.values()) if (o.note.port === e.port && o.note.channel === e.ch) o.sostHold = false; settle(e.port, e.ch, e.t); }
      } else if (e.d1 === 67) {
        soft.set(ck, v);
      } else if (e.d1 === 120 || e.d1 === 123 || e.d1 === 121) {
        flagged = true;
        if (e.d1 === 121) { sustain.delete(ck); sost.delete(ck); soft.delete(ck); }
        for (const o of [...open.values()]) {
          if (e.d1 === 121 && o.note.channel !== e.ch) continue;
          if (o.fingerDown) o.note.tOffFinger = e.t;
          o.fingerDown = false;
          close(o, e.t);
        }
        if (e.d1 === 121 && sustainDownAt.has(ck)) { sustainMs += e.t - sustainDownAt.get(ck)!; sustainDownAt.delete(ck); }
      }
    }
  }
  for (const o of [...open.values()]) {
    if (o.fingerDown) { o.note.stuck = true; o.note.tOffFinger = end; }
    close(o, end);
  }
  for (const t of sustainDownAt.values()) sustainMs += end - t;
  return { notes, orphanOffs, flagged, sustainMs };
}

/** Onset clusters (A3.4): notes within `windowMs` of the cluster's first note form one onset. */
export interface Cluster { t: number; notes: Note[]; /** last minus first onset, ms */ spread: number }
export function clusters(notes: Note[], windowMs = 35): Cluster[] {
  const sorted = [...notes].sort((a, b) => a.tOn - b.tOn);
  const out: Cluster[] = [];
  for (const n of sorted) {
    const c = out[out.length - 1];
    if (c && n.tOn - c.t <= windowMs) { c.notes.push(n); c.spread = n.tOn - c.t; }
    else out.push({ t: n.tOn, notes: [n], spread: 0 });
  }
  return out;
}
