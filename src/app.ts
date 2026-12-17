// App-wide state: settings, the live MIDI picture, clock and Program Change log.
import { ClockTracker } from './core/clock.ts';
import { Ear } from './core/ear.ts';
import { metronomeGrid, type GridState } from './core/timing.ts';
import type { TimedMidiEvent } from './core/midi-parse.ts';
import { classifyPort, roleOf, type Role, type Settings } from './core/settings.ts';
import { midi } from './io/midi.ts';
import { loadSettings, saveSettings } from './store/db.ts';

export interface LogRow { t: number; e: TimedMidiEvent; role: Role }
export interface PcRow { t: number; at: Date; ch: number; program: number; role: Role }
export interface Held { note: number; ch: number; vel: number; t: number }
/** A raw player note-on or note-off, for drills that time single notes. */
export interface NoteRaw { on: boolean; note: number; vel: number; t: number }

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
  /** Sostenuto (CC66): notes held when it went down keep sounding until it lifts. */
  sostenuto = false;
  readonly sostenutoHeld = new Map<number, Held>();
  counts = { clock: 0, activeSensing: 0, total: 0 };
  /** Messages received per input port (by name), active sensing included. */
  readonly perPort = new Map<string, number>();
  lastPlayerNote: Held | null = null;
  ear!: Ear;
  /** On-screen metronome: start time (performance clock) and tempo, or null when off. */
  metronome: { start: number; bpm: number } | null = null;
  private flushTimer = 0;
  private listeners = new Set<() => void>();
  private noteListeners = new Set<(n: NoteRaw) => void>();
  private settingsListeners = new Set<(s: Settings) => void>();

  async init() {
    this.settings = await loadSettings();
    this.ear = new Ear({ split: this.settings.handSplit, accidentals: this.settings.accidentals, grid: () => this.grid() });
    this.onSettings((s) => { this.ear.opts.split = s.handSplit; this.ear.opts.accidentals = s.accidentals; });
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

  /** Timing grid: the Digitakt clock when it is running, else the metronome. */
  grid(): GridState | null {
    const now = performance.now();
    return this.clock.grid(now) ?? (this.metronome ? metronomeGrid(this.metronome.start, this.metronome.bpm) : null);
  }

  setMetronome(on: boolean) {
    this.metronome = on ? { start: performance.now(), bpm: this.settings.fallbackTempo } : null;
    this.notify();
  }

  /** Player note-ons and note-offs, ungrouped. */
  onNote(fn: (n: NoteRaw) => void): () => void {
    this.noteListeners.add(fn);
    return () => this.noteListeners.delete(fn);
  }

  /** Called on every MIDI event. Listeners should batch their own rendering. */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Notes Alex is sounding now: held keys plus pedal-sustained ones. */
  sounding(): Held[] {
    const m = new Map(this.pedalled);
    this.sostenutoHeld.forEach((v, k) => m.set(k, v));
    this.held.forEach((v, k) => m.set(k, v));
    return [...m.values()].sort((a, b) => a.note - b.note);
  }

  clearLog() {
    this.log.length = 0;
    this.pcLog.length = 0;
    this.counts = { clock: 0, activeSensing: 0, total: 0 };
    this.perPort.clear();
    this.notify();
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  private handle(e: TimedMidiEvent) {
    this.counts.total++;
    if (e.src) {
      const first = !this.perPort.has(e.src);
      this.perPort.set(e.src, (this.perPort.get(e.src) ?? 0) + 1);
      if (first) this.notify(); // so "receiving" shows even for active sensing alone
    }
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
    let role = roleOf(e, this.settings);
    this.ear.push(e, role);
    if (role === 'player' && e.kind === 'noteOn') {
      clearTimeout(this.flushTimer);
      this.flushTimer = window.setTimeout(() => { this.ear.flush(performance.now()); }, 65);
    }
    // The Kawai sends Program Change on ch 1 when its sound is changed, the same
    // channel as Digitakt pattern changes. Straight from the piano (any port other
    // than the L6max rig port) it is the piano, not a pattern. Through the L6max
    // the two cannot be told apart. [T]
    if (e.kind === 'programChange' && role === 'pattern' && e.src && classifyPort(e.src) !== 'preferred') role = 'ignore';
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
    // Listeners run after held/pedalled are updated, so they see the note they were told about.
    queueMicrotask(() => {
      if (e.kind === 'noteOn' || e.kind === 'noteOff') {
        const raw = { on: e.kind === 'noteOn', note: e.note, vel: e.kind === 'noteOn' ? e.vel : 0, t: e.t };
        this.noteListeners.forEach((fn) => fn(raw));
      }
    });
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
    } else if (e.kind === 'cc' && e.cc === 66) {
      const down = e.value >= 64;
      if (down && !this.sostenuto) this.held.forEach((v, k) => this.sostenutoHeld.set(k, v));
      if (!down) this.sostenutoHeld.clear();
      this.sostenuto = down;
    } else if (e.kind === 'cc' && (e.cc === 123 || e.cc === 120)) {
      this.held.clear();
      this.pedalled.clear();
      this.sostenutoHeld.clear();
    }
  }
}

export const app = new App();
