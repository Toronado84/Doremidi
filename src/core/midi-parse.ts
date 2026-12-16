// Parse raw MIDI bytes into typed events. Pure, no DOM.
// Web MIDI delivers one complete message per event (no running status).

export type MidiEvent =
  | { kind: 'noteOn'; ch: number; note: number; vel: number }
  | { kind: 'noteOff'; ch: number; note: number; vel: number }
  | { kind: 'cc'; ch: number; cc: number; value: number }
  | { kind: 'programChange'; ch: number; program: number }
  | { kind: 'pitchBend'; ch: number; value: number }
  | { kind: 'polyAftertouch'; ch: number; note: number; value: number }
  | { kind: 'channelAftertouch'; ch: number; value: number }
  | { kind: 'clock' }
  | { kind: 'start' }
  | { kind: 'continue' }
  | { kind: 'stop' }
  | { kind: 'songPosition'; beats16th: number }
  | { kind: 'activeSensing' }
  | { kind: 'reset' }
  | { kind: 'other'; bytes: number[] };

/** A parsed event plus its arrival time (ms, performance.now() clock) and source port name. */
export type TimedMidiEvent = MidiEvent & { t: number; src?: string };

/** Channels are reported 1-16, as on the hardware. */
export function parseMidi(data: ArrayLike<number>): MidiEvent {
  const status = data[0] ?? 0;
  if (status >= 0xf0) {
    switch (status) {
      case 0xf8: return { kind: 'clock' };
      case 0xfa: return { kind: 'start' };
      case 0xfb: return { kind: 'continue' };
      case 0xfc: return { kind: 'stop' };
      case 0xfe: return { kind: 'activeSensing' };
      case 0xff: return { kind: 'reset' };
      case 0xf2: return { kind: 'songPosition', beats16th: ((data[2] ?? 0) << 7) | (data[1] ?? 0) };
      default: return { kind: 'other', bytes: Array.from(data) };
    }
  }
  const type = status & 0xf0;
  const ch = (status & 0x0f) + 1;
  const d1 = data[1] ?? 0;
  const d2 = data[2] ?? 0;
  switch (type) {
    case 0x90:
      // A note-on with velocity 0 is a note-off.
      return d2 === 0 ? { kind: 'noteOff', ch, note: d1, vel: 0 } : { kind: 'noteOn', ch, note: d1, vel: d2 };
    case 0x80: return { kind: 'noteOff', ch, note: d1, vel: d2 };
    case 0xb0: return { kind: 'cc', ch, cc: d1, value: d2 };
    case 0xc0: return { kind: 'programChange', ch, program: d1 };
    case 0xe0: return { kind: 'pitchBend', ch, value: ((d2 << 7) | d1) - 8192 };
    case 0xa0: return { kind: 'polyAftertouch', ch, note: d1, value: d2 };
    case 0xd0: return { kind: 'channelAftertouch', ch, value: d1 };
    default: return { kind: 'other', bytes: Array.from(data) };
  }
}

export function hasChannel(e: MidiEvent): e is Extract<MidiEvent, { ch: number }> {
  return 'ch' in e;
}
