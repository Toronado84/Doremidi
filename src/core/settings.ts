// App settings: defaults, channel roles and validation. Pure, no DOM.
import type { Accidentals, Naming } from './notes.ts';
import type { MidiEvent } from './midi-parse.ts';
import type { CapabilityReport, TimingResult } from './capture/diagtests.ts';

export interface ChannelMap {
  bass: number;      // Roland T-8 via Digitakt II MIDI track: the backing root
  synthS1: number;   // Roland S-1
  chords: number;    // Hydrasynth via Digitakt MIDI track: backing chords
  digitone: number;  // Digitone II
  autoChannel: number; // Digitakt Auto Channel: ignored by default
  pattern: number;   // Digitakt Program Change on pattern change
}

export interface Settings {
  schema: 1;
  /** 'all' = every input except the L6max mixer-control and editor ports (default). */
  midiListen: 'all' | 'one';
  midiInputId: string | null;
  midiInputName: string | null;
  channels: ChannelMap;
  ignoreAutoChannel: boolean;
  /** 'auto' = every channel that is not a backing/synth channel counts as Alex. */
  playerChannels: 'auto' | number[];
  handSplit: number;
  audioInputId: string | null;
  audioInputLabel: string | null;
  naming: Naming;
  accidentals: Accidentals;
  sessionMinutes: 2 | 10 | 20 | 30;
  coachDetail: 'short' | 'full';
  fallbackTempo: number;
  coachProjectId: string;
  /** Built-in band volume, 0-1. */
  bandVolume: number;
  /** Alex's page numbers for each Levine chapter, keyed by chapter number. */
  levinePages: Record<string, string>;
  /** Woodshed unit to practise; null = the first unit not yet passed. */
  woodshedUnit: number | null;
  /** Onboarding seen (or skipped). */
  onboarded: boolean;
  /** Extra latency offset from the tap calibration, ms (added to the audio's own figure). [T] */
  latencyMs: number;
  /** Stand mode: bigger type, fewer elements, screen kept on. */
  standMode: boolean;
  /** 8-12 ms ticks on resolve; off by default (Amendment 3). */
  haptics: boolean;
  /** A soft UI tick and a two-note resolve; off by default. */
  uiSound: boolean;
  /** Fewer moving things, flat surfaces, no glow (Part B). Reduced-motion is honoured separately. */
  lowStimulation: boolean;
  /** Focus mode: chrome slides away 3 s after the last touch on Play and in sessions (B3.5). */
  focusMode: boolean;
  /** Feedback detail and check-in preferences from onboarding step 4 (B6.9). */
  feedback: 'short' | 'normal' | 'full';
  askAfterTake: boolean;
  usualTime: 'morning' | 'afternoon' | 'evening' | 'varies';
  /** The check-in on Today: remembered as the default, shared with the planner from Stage 6. */
  energy: 'low' | 'steady' | 'high';
  /** When the last weekly lesson packet was sent (ms), or 0. Stage 6. */
  weekSentAt: number;
  /** Result of the Timing test; null until it has been run. [T] */
  timing: TimingResult | null;
  /** Result of the Capability test ("What does my piano send?"). [T] */
  capability: CapabilityReport | null;
}

export const DEFAULT_SETTINGS: Settings = {
  schema: 1,
  midiListen: 'all',
  midiInputId: null,
  midiInputName: null,
  channels: { bass: 12, synthS1: 13, chords: 14, digitone: 15, autoChannel: 16, pattern: 1 },
  ignoreAutoChannel: true,
  playerChannels: 'auto',
  handSplit: 60,
  audioInputId: null,
  audioInputLabel: null,
  naming: 'scientific',
  accidentals: 'flat',
  sessionMinutes: 20,
  coachDetail: 'short',
  fallbackTempo: 100,
  coachProjectId: '',
  bandVolume: 0.7,
  levinePages: {},
  woodshedUnit: null,
  onboarded: false,
  latencyMs: 0,
  standMode: false,
  haptics: false,
  uiSound: false,
  lowStimulation: false,
  focusMode: true,
  feedback: 'normal',
  askAfterTake: true,
  usualTime: 'varies',
  energy: 'steady',
  weekSentAt: 0,
  timing: null,
  capability: null,
};

export type Role = 'player' | 'bass' | 'chords' | 'synth' | 'pattern' | 'ignore' | 'system';

/**
 * What a channel message means to the app. Roles depend on the message type as
 * well as the channel: the NV10S transmits on ch 1 by default, the same channel
 * the Digitakt uses for pattern Program Changes, so a Program Change on the
 * pattern channel is 'pattern' while notes on it can still be the player.
 */
export function roleOf(e: MidiEvent, s: Settings): Role {
  if (!('ch' in e)) return 'system';
  const c = s.channels;
  if (e.kind === 'programChange') return e.ch === c.pattern ? 'pattern' : 'ignore';
  if (e.ch === c.autoChannel && s.ignoreAutoChannel) return 'ignore';
  if (e.ch === c.bass) return 'bass';
  if (e.ch === c.chords) return 'chords';
  if (e.ch === c.synthS1 || e.ch === c.digitone) return 'synth';
  if (s.playerChannels === 'auto') return 'player';
  return s.playerChannels.includes(e.ch) ? 'player' : 'ignore';
}

const isCh = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 16;

/** Merge stored or imported settings over the defaults, dropping anything invalid. */
export function normaliseSettings(raw: unknown): Settings {
  const s: Settings = structuredClone(DEFAULT_SETTINGS);
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  if (r.midiListen === 'all' || r.midiListen === 'one') s.midiListen = r.midiListen;
  s.midiInputId = str(r.midiInputId);
  s.midiInputName = str(r.midiInputName);
  // A remembered single port that can never carry the rig sends us back to 'all'.
  if (s.midiListen === 'one' && s.midiInputName && ['self', 'avoid'].includes(classifyPort(s.midiInputName))) {
    s.midiListen = 'all';
    s.midiInputId = null;
    s.midiInputName = null;
  }
  s.audioInputId = str(r.audioInputId);
  s.audioInputLabel = str(r.audioInputLabel);
  if (r.channels && typeof r.channels === 'object') {
    const ch = r.channels as Record<string, unknown>;
    for (const k of Object.keys(s.channels) as (keyof ChannelMap)[]) if (isCh(ch[k])) s.channels[k] = ch[k] as number;
  }
  if (typeof r.ignoreAutoChannel === 'boolean') s.ignoreAutoChannel = r.ignoreAutoChannel;
  if (r.playerChannels === 'auto') s.playerChannels = 'auto';
  else if (Array.isArray(r.playerChannels)) {
    const list = [...new Set(r.playerChannels.filter(isCh))].sort((a, b) => a - b);
    s.playerChannels = list.length ? list : 'auto';
  }
  if (Number.isInteger(r.handSplit) && (r.handSplit as number) >= 21 && (r.handSplit as number) <= 108) s.handSplit = r.handSplit as number;
  if (r.naming === 'scientific' || r.naming === 'elektron') s.naming = r.naming;
  if (r.accidentals === 'flat' || r.accidentals === 'sharp') s.accidentals = r.accidentals;
  if (r.sessionMinutes === 2 || r.sessionMinutes === 10 || r.sessionMinutes === 20 || r.sessionMinutes === 30) s.sessionMinutes = r.sessionMinutes;
  if (r.coachDetail === 'short' || r.coachDetail === 'full') s.coachDetail = r.coachDetail;
  if (typeof r.fallbackTempo === 'number' && r.fallbackTempo >= 40 && r.fallbackTempo <= 240) s.fallbackTempo = Math.round(r.fallbackTempo);
  if (typeof r.coachProjectId === 'string') s.coachProjectId = r.coachProjectId.trim().slice(0, 200);
  if (typeof r.bandVolume === 'number' && r.bandVolume >= 0 && r.bandVolume <= 1) s.bandVolume = r.bandVolume;
  if (r.levinePages && typeof r.levinePages === 'object') {
    for (const [k, v] of Object.entries(r.levinePages as Record<string, unknown>)) {
      if (/^\d{1,2}$/.test(k) && typeof v === 'string') s.levinePages[k] = v.slice(0, 12);
    }
  }
  for (const k of ['onboarded', 'standMode', 'haptics', 'uiSound', 'lowStimulation', 'focusMode', 'askAfterTake'] as const) if (typeof r[k] === 'boolean') s[k] = r[k] as boolean;
  if (typeof r.latencyMs === 'number' && Math.abs(r.latencyMs) <= 400) s.latencyMs = Math.round(r.latencyMs);
  if (r.feedback === 'short' || r.feedback === 'normal' || r.feedback === 'full') s.feedback = r.feedback;
  if (typeof r.weekSentAt === 'number' && r.weekSentAt >= 0) s.weekSentAt = r.weekSentAt;
  if (r.energy === 'low' || r.energy === 'steady' || r.energy === 'high') s.energy = r.energy;
  if (r.usualTime === 'morning' || r.usualTime === 'afternoon' || r.usualTime === 'evening' || r.usualTime === 'varies') s.usualTime = r.usualTime;
  if (r.timing && typeof r.timing === 'object' && typeof (r.timing as TimingResult).floorMs === 'number') s.timing = r.timing as TimingResult;
  if (r.capability && typeof r.capability === 'object' && typeof (r.capability as CapabilityReport).seconds === 'number') s.capability = r.capability as CapabilityReport;
  if (Number.isInteger(r.woodshedUnit) && (r.woodshedUnit as number) >= 1 && (r.woodshedUnit as number) <= 10) s.woodshedUnit = r.woodshedUnit as number;
  return s;
}

/**
 * Port-name heuristics. [T] Android's exact names are untested.
 * 'self' is Android's own "USB Peripheral Port": it exists when the PHONE is the
 * USB device (as when plugged into a computer). It never carries the piano, and
 * seeing it alone means the phone is not hosting the USB connection.
 */
export type PortClass = 'preferred' | 'avoid' | 'self' | 'neutral';
export function classifyPort(name: string): PortClass {
  const n = name.toLowerCase();
  if (n.includes('usb peripheral port')) return 'self';
  if (n.includes('mixer control') || n.includes('l6 editor') || n.includes('for l6')) return 'avoid';
  if (n.includes('midi i/o port')) return 'preferred';
  return 'neutral';
}

export interface PortInfo { id: string; name: string }

/** Pick the input to use: the saved one, else an "MIDI I/O Port", else the first non-avoided port. */
export function choosePort(ports: PortInfo[], savedId: string | null, savedName: string | null): PortInfo | null {
  if (!ports.length) return null;
  return (
    ports.find((p) => savedId && p.id === savedId) ??
    ports.find((p) => savedName && p.name === savedName) ??
    ports.find((p) => classifyPort(p.name) === 'preferred') ??
    ports.find((p) => classifyPort(p.name) === 'neutral') ??
    null
  );
}

/** Every port worth listening to in 'all' mode: everything but the L6max control ports. */
export function listenablePorts(ports: PortInfo[]): PortInfo[] {
  return ports.filter((p) => classifyPort(p.name) === 'preferred' || classifyPort(p.name) === 'neutral');
}
