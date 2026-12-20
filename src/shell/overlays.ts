// The app-wide overlay stack, wired to the real history (B3.6).
import { Overlays } from '../core/overlays.ts';

export const overlays = new Overlays(history, () => location.href);
addEventListener('popstate', () => { overlays.popstate(); });
