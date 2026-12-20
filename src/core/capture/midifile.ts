// M9 Share as .mid: a hand-written Standard MIDI File, format 0, 480 ticks per quarter, tempo from the take.
// It holds what was played (notes, sustain pedal), nothing else. No dependency. Pure.
import { decode } from './buffer.ts';
import { deriveNotes } from '../teacher/notes.ts';

export const TPQ = 480;

const vlq = (n: number): number[] => {
  let v = Math.max(0, Math.round(n));
  const out = [v & 0x7f];
  while ((v >>= 7) > 0) out.unshift((v & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];

interface Ev { tick: number; order: number; bytes: number[] }

/** `events` is the take's raw array; `bpm` the take's tempo (60 when it has none). */
export function toMidiFile(events: Uint32Array, durationMs: number, bpm: number): Uint8Array {
  const tempo = bpm > 0 ? bpm : 60;
  const tick = (ms: number) => Math.round((ms / 1000) * (tempo / 60) * TPQ);
  const evs: Ev[] = [];
  for (const n of deriveNotes(events, durationMs).notes) {
    const ch = n.channel & 15;
    evs.push({ tick: tick(n.tOn), order: 1, bytes: [0x90 | ch, n.pitch & 127, Math.max(1, Math.min(127, n.onVel))] });
    evs.push({ tick: Math.max(tick(n.tOn) + 1, tick(n.tOffFinger)), order: 0, bytes: [0x80 | ch, n.pitch & 127, 0] });
  }
  for (const e of decode(events)) if (e.type === 0xb0 && e.d1 === 64) evs.push({ tick: tick(e.t), order: 2, bytes: [0xb0 | (e.ch & 15), 64, e.d2 & 127] });
  evs.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const track: number[] = [];
  const mpq = Math.round(60_000_000 / tempo);
  track.push(0, 0xff, 0x51, 3, (mpq >> 16) & 255, (mpq >> 8) & 255, mpq & 255);
  track.push(0, 0xff, 0x58, 4, 4, 2, 24, 8);
  let at = 0;
  for (const e of evs) { track.push(...vlq(e.tick - at), ...e.bytes); at = e.tick; }
  track.push(...vlq(Math.max(0, tick(durationMs) - at)), 0xff, 0x2f, 0);
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, ...u32(6), ...u16(0), ...u16(1), ...u16(TPQ), 0x4d, 0x54, 0x72, 0x6b, ...u32(track.length), ...track]);
}
