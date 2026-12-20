// Haptics are off by default (B7): 5 ms on slider detents, 12 ms on Resolve, 8 ms on bottom bar change.
import { app } from '../../app.ts';

export function haptic(ms: number): void {
  const s = app.settings;
  if (!s?.haptics || s.lowStimulation) return;
  navigator.vibrate?.(ms);
}
