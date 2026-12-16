// Actions shared by several screens.
import { app } from '../app.ts';
import { audio } from '../io/audio.ts';
import { midi } from '../io/midi.ts';
import { toast } from '../ui/dom.ts';

/** Ask for MIDI access (or rescan) and listen as Settings says. */
export async function connectMidi(rescan = false): Promise<void> {
  const s = app.settings;
  await midi.start(s.midiListen, s.midiInputId, s.midiInputName, rescan);
  const st = midi.status;
  if (rescan && st.state === 'ready') {
    toast(st.ports.length ? `Found ${st.ports.length} MIDI input${st.ports.length > 1 ? 's' : ''}` : 'Still no MIDI inputs');
  }
}

/** Connect MIDI at launch only if permission was already granted (no surprise prompt). */
export async function autoConnectMidi(): Promise<void> {
  try {
    const p = await navigator.permissions.query({ name: 'midi' as PermissionName });
    if (p.state === 'granted') await connectMidi();
  } catch {
    // permissions.query('midi') unsupported: wait for the button.
  }
}

/** Change what the app listens to and remember it. */
export async function setListen(mode: 'all' | 'one', id: string | null): Promise<void> {
  midi.setMode(mode, id);
  const st = midi.status;
  const name = st.state === 'ready' ? st.ports.find((p) => p.id === id)?.name ?? null : null;
  await app.updateSettings({ midiListen: mode, midiInputId: mode === 'one' ? id : null, midiInputName: mode === 'one' ? name : null });
}

export async function startAudio(): Promise<void> {
  try {
    await audio.start(app.settings.audioInputId);
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    toast(
      name === 'NotAllowedError' ? 'Microphone permission refused'
      : name === 'OverconstrainedError' || name === 'NotFoundError' ? 'That audio input is not connected'
      : 'Audio input failed to start',
    );
  }
}
