// App-wide state: settings, the live MIDI picture, clock and Program Change log.
import { ClockTracker } from './core/clock.ts';
import type { TimedMidiEvent } from './core/midi-parse.ts';
import { roleOf, type Role, type Settings } from './core/settings.ts';
import { midi } from './io/midi.ts';
import { loadSettings, saveSettings } from './store/db.ts';

export interface LogRow { t: number; e: TimedMidiEvent; role: Role }
export interface PcRow { t: number; at: Date; ch: number; program: number; role: Role }
export interface Held { note: number; ch: number; vel: number; t: number }

const LOG_MAX = 300;
const PC_MAX = 200;

class App {
  settings!: Settings;
  readonly clock = new ClockTracker();
  readonly log: LogRow[] = [];
  readonly pcLog: PcRow[] = [];
  /** Player notes physically held down. */
  readonly held = new Map<number, Held>();
  /** Player notes released while the pedal was down, still sounding. */
  readonly pedalled = new Map<number, Held>();
  /** Backing bass notes sounding on the bass channel. */
  readonly bass = new Map<number, Held>();
  sustain = false;
  counts = { clock: 0, activeSensing: 0, total: 0 };
  lastPlayerNote: Held | null = null;
  private listeners = new Set<() => void>();
  private settingsListeners = new Set<(s: Settings) => void>();

  async init() {
    this.settings = await loadSettings();
    midi.onEvent((e) => this.handle(e));
  }

  async updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    await saveSettings(this.settings);
    this.settingsListeners.forEach((fn) => fn(this.settings));
  }

  onSettings(fn: (s: Settings) => void): () => void {
    this.settingsListeners.add(fn);
    return () => this.settingsListeners.delete(fn);
  }

  /** Called on every MIDI event. Listeners should batch their own rendering. */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Notes Alex is sounding now: held keys plus pedal-sustained ones. */
  sounding(): Held[] {
    const m = new Map(this.pedalled);
    this.held.forEach((v, k) => m.set(k, v));
    return [...m.values()].sort((a, b) => a.note - b.note);
  }

  clearLog() {
    this.log.length = 0;
    this.pcLog.length = 0;
    this.counts = { clock: 0, activeSensing: 0, total: 0 };
    this.notify();
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  private handle(e: TimedMidiEvent) {
    this.counts.total++;
    switch (e.kind) {
      case 'clock':
        this.counts.clock++;
        this.clock.tick(e.t);
        return; // too frequent to log or to re-render on
      case 'activeSensing':
        this.counts.activeSensing++;
        return;
      case 'start': this.clock.start(); break;
      case 'continue': this.clock.continue(); break;
      case 'stop': this.clock.stop(); break;
    }
    const role = roleOf(e, this.settings);
    if (e.kind === 'programChange') {
      this.pcLog.unshift({ t: e.t, at: new Date(), ch: e.ch, program: e.program, role });
      if (this.pcLog.length > PC_MAX) this.pcLog.pop();
    }
    if (role === 'player') this.trackPlayer(e);
    if (role === 'bass') {
      if (e.kind === 'noteOn') this.bass.set(e.note, { note: e.note, ch: e.ch, vel: e.vel, t: e.t });
      if (e.kind === 'noteOff') this.bass.delete(e.note);
    }
    this.log.unshift({ t: e.t, e, role });
    if (this.log.length > LOG_MAX) this.log.pop();
    this.notify();
  }

  private trackPlayer(e: TimedMidiEvent) {
    if (e.kind === 'noteOn') {
      const h = { note: e.note, ch: e.ch, vel: e.vel, t: e.t };
      this.held.set(e.note, h);
      this.pedalled.delete(e.note);
      this.lastPlayerNote = h;
    } else if (e.kind === 'noteOff') {
      const h = this.held.get(e.note);
      this.held.delete(e.note);
      if (this.sustain && h) this.pedalled.set(e.note, h);
    } else if (e.kind === 'cc' && e.cc === 64) {
      // Sustain pedal. The NV10S sends continuous values; treat >= 64 as down.
      this.sustain = e.value >= 64;
      if (!this.sustain) this.pedalled.clear();
    } else if (e.kind === 'cc' && (e.cc === 123 || e.cc === 120)) {
      this.held.clear();
      this.pedalled.clear();
    }
  }
}

export const app = new App();
