// Actions shared by several screens.
import { app } from '../app.ts';
import { audio } from '../io/audio.ts';
import { midi } from '../io/midi.ts';
import { toast } from '../ui/dom.ts';

export async function connectMidi(): Promise<void> {
  await midi.start(app.settings.midiInputId, app.settings.midiInputName);
  const s = midi.status;
  if (s.state === 'ready' && s.activeId) {
    const name = midi.activeName();
    if (name && (name !== app.settings.midiInputName || s.activeId !== app.settings.midiInputId)) {
      await app.updateSettings({ midiInputId: s.activeId, midiInputName: name });
    }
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
