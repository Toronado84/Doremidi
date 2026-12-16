// Web MIDI input. LISTEN-ONLY by design (brief rule 1): this module never reads
// `access.outputs` and never calls `send()`. A Program Change reaching the L6max
// can recall a scene, so the app must not be able to emit one. A unit test
// (tests/listen-only.test.ts) fails the build if output code appears anywhere in src.
import { parseMidi, type TimedMidiEvent } from '../core/midi-parse.ts';
import { choosePort, type PortInfo } from '../core/settings.ts';

export type MidiStatus =
  | { state: 'unsupported' }
  | { state: 'denied'; message: string }
  | { state: 'idle' }
  | { state: 'ready'; ports: PortInfo[]; activeId: string | null };

type Listener = (e: TimedMidiEvent) => void;

export class MidiIn {
  private access: MIDIAccess | null = null;
  private active: MIDIInput | null = null;
  private listeners = new Set<Listener>();
  private statusListeners = new Set<(s: MidiStatus) => void>();
  status: MidiStatus = 'requestMIDIAccess' in navigator ? { state: 'idle' } : { state: 'unsupported' };

  onEvent(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: (s: MidiStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  private setStatus(s: MidiStatus) {
    this.status = s;
    this.statusListeners.forEach((fn) => fn(s));
  }

  ports(): PortInfo[] {
    if (!this.access) return [];
    const out: PortInfo[] = [];
    this.access.inputs.forEach((p) => {
      if (p.state === 'connected') out.push({ id: p.id, name: p.name ?? `Input ${p.id}` });
    });
    return out;
  }

  /** Ask for access (no SysEx) and attach to the saved or best-guess input. */
  async start(savedId: string | null, savedName: string | null): Promise<void> {
    if (this.status.state === 'unsupported') return;
    try {
      this.access ??= await navigator.requestMIDIAccess({ sysex: false });
    } catch (err) {
      this.setStatus({ state: 'denied', message: err instanceof Error ? err.message : String(err) });
      return;
    }
    // Hot-plug: re-pick when a cable goes in or out. [T] Android may report
    // reconnects as a new port id; we fall back to matching by name.
    this.access.onstatechange = () => {
      const keep = this.active && this.active.state === 'connected' ? this.active.id : savedId;
      this.attach(choosePort(this.ports(), keep, this.active?.name ?? savedName)?.id ?? null);
    };
    this.attach(choosePort(this.ports(), savedId, savedName)?.id ?? null);
  }

  /** Listen to exactly one input. Pass null to detach. */
  attach(id: string | null): void {
    if (this.active && this.active.id !== id) {
      this.active.onmidimessage = null;
      this.active = null;
    }
    if (id && this.access && !this.active) {
      const port = this.access.inputs.get(id) ?? null;
      if (port) {
        this.active = port;
        port.onmidimessage = (msg: MIDIMessageEvent) => {
          if (!msg.data) return;
          const e = parseMidi(msg.data);
          // msg.timeStamp shares the performance.now() time origin.
          const timed = { ...e, t: msg.timeStamp || performance.now() } as TimedMidiEvent;
          this.listeners.forEach((fn) => fn(timed));
        };
      }
    }
    this.setStatus({ state: 'ready', ports: this.ports(), activeId: this.active?.id ?? null });
  }

  activeName(): string | null {
    return this.active?.name ?? null;
  }
}

export const midi = new MidiIn();
