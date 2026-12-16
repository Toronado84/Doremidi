// Text formatting for events and Digitakt patterns. Pure, no DOM.
import type { MidiEvent } from './midi-parse.ts';
import { noteLabel, type NoteNameOptions } from './notes.ts';

/** Digitakt II maps Program Change 0-127 to patterns A01-H16 (16 per bank). [T] */
export function digitaktPattern(program: number): string {
  const bank = String.fromCharCode(65 + Math.floor(program / 16));
  return `${bank}${String((program % 16) + 1).padStart(2, '0')}`;
}

const CC_NAMES: Record<number, string> = {
  1: 'MOD', 7: 'VOLUME', 10: 'PAN', 11: 'EXPR', 64: 'SUSTAIN', 66: 'SOSTENUTO', 67: 'SOFT',
  120: 'ALL SOUND OFF', 121: 'RESET CTRLS', 123: 'ALL NOTES OFF',
};

/** One-line description of an event, in the machine voice. */
export function describe(e: MidiEvent, o: NoteNameOptions = {}): string {
  switch (e.kind) {
    case 'noteOn': return `ON  ${noteLabel(e.note, o)}  VEL ${e.vel}`;
    case 'noteOff': return `OFF ${noteLabel(e.note, o)}`;
    case 'cc': return `CC ${e.cc}${CC_NAMES[e.cc] ? ` ${CC_NAMES[e.cc]}` : ''} = ${e.value}`;
    case 'programChange': return `PROGRAM ${e.program} (${digitaktPattern(e.program)})`;
    case 'pitchBend': return `BEND ${e.value}`;
    case 'polyAftertouch': return `POLY AT ${noteLabel(e.note, o)} = ${e.value}`;
    case 'channelAftertouch': return `AFTERTOUCH ${e.value}`;
    case 'clock': return 'CLOCK';
    case 'start': return 'START';
    case 'continue': return 'CONTINUE';
    case 'stop': return 'STOP';
    case 'songPosition': return `SONG POSITION ${e.beats16th}`;
    case 'activeSensing': return 'ACTIVE SENSING';
    case 'reset': return 'RESET';
    case 'other': return e.bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  }
}

/** Seconds since app start, for log rows: "  12.345". */
export function fmtT(ms: number): string {
  return (ms / 1000).toFixed(3);
}
