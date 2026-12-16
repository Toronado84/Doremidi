// The Ear: turns timestamped MIDI into chord and line events, grouped into
// takes. Pure and deterministic (no timers, no DOM): the app calls `flush(now)`
// shortly after note-ons so a 60 ms chord group can close.
import { detectChord, describeDyad, noteRole, degreeIn, type Chord, type NoteRole } from './chords.ts';
import { clashes, type Clash } from './analysis.ts';
import type { TimedMidiEvent } from './midi-parse.ts';
import type { Accidentals } from './notes.ts';
import type { Role } from './settings.ts';
import { place, type GridState, type Placement } from './timing.ts';
import { classifyVoicing, voiceLeading, type Voicing, type VoiceLeading } from './voicing.ts';

export const GROUP_MS = 60;
export const TAKE_GAP_MS = 4000;

export interface ChordEvent {
  kind: 'chord';
  t: number;
  notes: number[];          // player notes sounding, low to high
  vels: number[];           // velocities of the notes struck in this group
  bassNote: number | null;  // backing bass (ch 12)
  chord: Chord | null;
  dyad: string | null;      // when fewer than three pitch classes
  voicing: Voicing | null;
  lead: VoiceLeading | null; // from the previous chord in the take
  place: Placement | null;
  clashes: Clash[];
}

export interface LineEvent {
  kind: 'line';
  t: number;
  note: number;
  vel: number;
  context: Chord | null;     // the chord it was played against
  degree: string | null;
  role: NoteRole | null;
  place: Placement | null;
}

export type EarEvent = ChordEvent | LineEvent;

export interface Take {
  id: string;
  startedAt: number;   // wall clock ms
  start: number;       // performance clock ms
  events: EarEvent[];
}

export interface EarOptions {
  split: number;
  accidentals: Accidentals;
  grid: () => GridState | null;
  wallClock?: () => number;
}

interface Note { note: number; vel: number; t: number }

export class Ear {
  private held = new Map<number, Note>();
  private pedalled = new Map<number, Note>();
  private sostenutoHeld = new Map<number, Note>();
  private sustain = false;
  private sostenuto = false;
  private bass = new Map<number, Note>();
  private backing = new Map<number, Note>();
  private group: { start: number; notes: Note[] } | null = null;
  private lastActivity = -Infinity;
  private takeCount = 0;
  private listeners = new Set<(e: EarEvent, take: Take) => void>();
  takes: Take[] = [];
  lastChord: ChordEvent | null = null;

  opts: EarOptions;
  constructor(opts: EarOptions) {
    this.opts = opts;
  }

  onEvent(fn: (e: EarEvent, take: Take) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get take(): Take | null {
    return this.takes[this.takes.length - 1] ?? null;
  }

  /** Notes the player is sounding: held keys plus pedal- and sostenuto-held ones. */
  sounding(): number[] {
    const s = new Set<number>([...this.held.keys(), ...this.pedalled.keys(), ...this.sostenutoHeld.keys()]);
    return [...s].sort((a, b) => a - b);
  }

  bassNote(): number | null {
    return this.bass.size ? Math.min(...this.bass.keys()) : null;
  }

  backingNotes(): number[] {
    return [...this.backing.keys()].sort((a, b) => a - b);
  }

  /** The chord the backing implies right now (ch 14 chords over the ch 12 bass). */
  backingChord(): Chord | null {
    const notes = this.backingNotes();
    const bass = this.bassNote();
    if (!notes.length && bass === null) return null;
    return detectChord({ notes, bassNote: bass, accidentals: this.opts.accidentals });
  }

  push(e: TimedMidiEvent, role: Role): void {
    if (role === 'bass' || role === 'chords') {
      const m = role === 'bass' ? this.bass : this.backing;
      if (e.kind === 'noteOn') m.set(e.note, { note: e.note, vel: e.vel, t: e.t });
      else if (e.kind === 'noteOff') m.delete(e.note);
      return;
    }
    if (role !== 'player') return;
    if (this.group && e.t - this.group.start > GROUP_MS) this.close();
    switch (e.kind) {
      case 'noteOn': {
        const n = { note: e.note, vel: e.vel, t: e.t };
        if (!this.group) {
          this.maybeNewTake(e.t);
          this.group = { start: e.t, notes: [] };
        }
        this.group.notes.push(n);
        this.held.set(e.note, n);
        this.pedalled.delete(e.note);
        this.lastActivity = e.t;
        break;
      }
      case 'noteOff': {
        const n = this.held.get(e.note);
        this.held.delete(e.note);
        if (this.sustain && n) this.pedalled.set(e.note, n);
        this.lastActivity = e.t;
        break;
      }
      case 'cc':
        if (e.cc === 64) {
          this.sustain = e.value >= 64;
          if (!this.sustain) this.pedalled.clear();
        } else if (e.cc === 66) {
          const down = e.value >= 64;
          if (down && !this.sostenuto) this.held.forEach((v, k) => this.sostenutoHeld.set(k, v));
          if (!down) this.sostenutoHeld.clear();
          this.sostenuto = down;
        } else if (e.cc === 120 || e.cc === 123) {
          this.held.clear(); this.pedalled.clear(); this.sostenutoHeld.clear();
        }
        break;
    }
  }

  /** Close the pending chord group once its 60 ms window has passed. */
  flush(now: number): void {
    if (this.group && now - this.group.start >= GROUP_MS) this.close();
  }

  private maybeNewTake(t: number) {
    const quiet = t - this.lastActivity > TAKE_GAP_MS && this.sounding().length === 0;
    if (!this.take || quiet) {
      const wall = (this.opts.wallClock ?? Date.now)();
      const d = new Date(wall);
      const pad = (v: number) => String(v).padStart(2, '0');
      this.takeCount++;
      const id = `t${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}-${pad(this.takeCount)}`;
      this.takes.push({ id, startedAt: wall, start: t, events: [] });
      if (this.takes.length > 20) this.takes.shift();
      this.lastChord = null;
    }
  }

  private close() {
    const g = this.group;
    this.group = null;
    if (!g || !this.take) return;
    const grid = this.opts.grid();
    const where = grid ? place(g.start, grid) : null;
    const chordish = g.notes.length >= 2 || g.notes.some((n) => n.note < this.opts.split);
    if (chordish) {
      const notes = [...new Set([...this.sounding(), ...g.notes.map((n) => n.note)])].sort((a, b) => a - b);
      const bassNote = this.bassNote();
      const chord = detectChord({ notes, bassNote, accidentals: this.opts.accidentals });
      const ev: ChordEvent = {
        kind: 'chord',
        t: g.start,
        notes,
        vels: g.notes.map((n) => n.vel),
        bassNote,
        chord,
        dyad: chord ? null : describeDyad(notes, this.opts.accidentals),
        voicing: chord ? classifyVoicing(chord, notes) : null,
        lead: chord && this.lastChord?.chord ? voiceLeading({ chord: this.lastChord.chord, notes: this.lastChord.notes }, { chord, notes }) : null,
        place: where,
        clashes: clashes({ player: notes, bass: bassNote === null ? [] : [bassNote], chords: this.backingNotes() }),
      };
      if (chord) this.lastChord = ev;
      this.emit(ev);
    } else {
      const n = g.notes[0];
      const context = this.backingChord() ?? this.lastChord?.chord ?? null;
      this.emit({
        kind: 'line',
        t: n.t,
        note: n.note,
        vel: n.vel,
        context,
        degree: degreeIn(context, n.note),
        role: context ? noteRole(context, n.note % 12) : null,
        place: where,
      });
    }
  }

  private emit(ev: EarEvent) {
    const take = this.take!;
    take.events.push(ev);
    if (take.events.length > 400) take.events.shift();
    this.listeners.forEach((fn) => fn(ev, take));
  }
}
