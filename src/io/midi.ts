// Web MIDI input. LISTEN-ONLY by design (brief rule 1): this module never reads
// the access object's output map and never sends anything. A Program Change
// reaching the L6max can recall a scene, so the app must not be able to emit one.
// tests/listen-only.test.ts fails the build if output code appears in src.
//
// By default the app listens to EVERY input except the L6max's mixer-control and
// editor ports. That way a direct Kawai NV10S connection works whatever Android
// calls its port [T], and the L6max route works through its "MIDI I/O Port".
import { parseMidi, type TimedMidiEvent } from '../core/midi-parse.ts';
import { choosePort, listenablePorts, type PortInfo } from '../core/settings.ts';

export type ListenMode = 'all' | 'one';

export interface PortView extends PortInfo {
  manufacturer: string;
  state: string;       // 'connected' | 'disconnected'
  connection: string;  // 'open' | 'closed' | 'pending'
  listening: boolean;
  error: string | null;
}

export type MidiStatus =
  | { state: 'unsupported' }
  | { state: 'denied'; message: string }
  | { state: 'idle' }
  | { state: 'ready'; ports: PortView[]; mode: ListenMode; selectedId: string | null; scannedAt: number };

type Listener = (e: TimedMidiEvent) => void;
/** Every message exactly as received (spec M2): the driver's timeStamp, the bytes, the port. */
export type RawListener = (ts: number, data: Uint8Array, portId: string, portName: string) => void;

export class MidiIn {
  private access: MIDIAccess | null = null;
  private attached = new Map<string, MIDIInput>();
  private errors = new Map<string, string>();
  private listeners = new Set<Listener>();
  private rawListeners = new Set<RawListener>();
  private statusListeners = new Set<(s: MidiStatus) => void>();
  private mode: ListenMode = 'all';
  private selectedId: string | null = null;
  private savedName: string | null = null;
  private scannedAt = 0;
  status: MidiStatus = 'requestMIDIAccess' in navigator ? { state: 'idle' } : { state: 'unsupported' };

  onEvent(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Raw bytes for the recorder. Called before parsing so nothing is lost to it. */
  onRaw(fn: RawListener): () => void {
    this.rawListeners.add(fn);
    return () => this.rawListeners.delete(fn);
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

  private allInputs(): MIDIInput[] {
    const out: MIDIInput[] = [];
    // Include ports whatever their reported state: some Android builds report a
    // freshly plugged USB device as 'disconnected' until it is opened. [T]
    this.access?.inputs.forEach((p) => out.push(p));
    return out;
  }

  /**
   * Ask for access (no SysEx) and start listening. Calling it again is a rescan:
   * Chrome on Android does not always notice a device plugged in after the page
   * loaded [T], and a fresh access object picks it up.
   */
  async start(mode: ListenMode, savedId: string | null, savedName: string | null, rescan = false): Promise<void> {
    if (this.status.state === 'unsupported') return;
    this.mode = mode;
    this.selectedId = savedId;
    this.savedName = savedName;
    try {
      if (rescan || !this.access) {
        this.detachAll();
        this.access = await navigator.requestMIDIAccess({ sysex: false });
      }
    } catch (err) {
      this.setStatus({ state: 'denied', message: err instanceof Error ? err.message : String(err) });
      return;
    }
    this.scannedAt = Date.now();
    this.access.onstatechange = () => this.sync();
    this.sync();
  }

  /** Switch between listening to every input and one chosen input. */
  setMode(mode: ListenMode, id: string | null): void {
    this.mode = mode;
    this.selectedId = id;
    this.savedName = this.allInputs().find((p) => p.id === id)?.name ?? null;
    this.sync();
  }

  /** Attach to exactly the ports the mode wants, detach the rest. */
  private sync(): void {
    if (!this.access) return;
    const inputs = this.allInputs();
    const infos = inputs.map((p) => ({ id: p.id, name: p.name ?? `Input ${p.id}` }));
    let wanted: PortInfo[];
    if (this.mode === 'all') {
      wanted = listenablePorts(infos);
    } else {
      const one = choosePort(infos, this.selectedId, this.savedName);
      wanted = one ? [one] : [];
      if (one) this.selectedId = one.id;
    }
    const wantIds = new Set(wanted.map((p) => p.id));
    for (const [id, port] of this.attached) {
      if (!wantIds.has(id) || !inputs.includes(port)) {
        port.onmidimessage = null;
        this.attached.delete(id);
      }
    }
    for (const port of inputs) {
      if (!wantIds.has(port.id) || this.attached.has(port.id)) continue;
      this.attached.set(port.id, port);
      const name = port.name ?? port.id;
      port.onmidimessage = (msg: MIDIMessageEvent) => {
        if (!msg.data) return;
        const ts = msg.timeStamp || performance.now();
        if (this.rawListeners.size) this.rawListeners.forEach((fn) => fn(ts, msg.data!, port.id, name));
        const timed = { ...parseMidi(msg.data), t: msg.timeStamp || performance.now(), src: name } as TimedMidiEvent;
        this.listeners.forEach((fn) => fn(timed));
      };
      // Open explicitly so a failure is visible instead of silent.
      port.open().then(
        () => { this.errors.delete(port.id); this.publish(); },
        (err: unknown) => { this.errors.set(port.id, err instanceof Error ? err.message : String(err)); this.publish(); },
      );
    }
    this.publish();
  }

  private publish(): void {
    const ports: PortView[] = this.allInputs().map((p) => ({
      id: p.id,
      name: p.name ?? `Input ${p.id}`,
      manufacturer: p.manufacturer ?? '',
      state: p.state,
      connection: p.connection,
      listening: this.attached.has(p.id),
      error: this.errors.get(p.id) ?? null,
    }));
    this.setStatus({ state: 'ready', ports, mode: this.mode, selectedId: this.selectedId, scannedAt: this.scannedAt });
  }

  private detachAll(): void {
    for (const port of this.attached.values()) port.onmidimessage = null;
    this.attached.clear();
  }

  /** Names of the ports being listened to, for display. */
  activeNames(): string[] {
    return [...this.attached.values()].map((p) => p.name ?? p.id);
  }
}

export const midi = new MidiIn();
