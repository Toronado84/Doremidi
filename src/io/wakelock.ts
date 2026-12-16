// Screen Wake Lock, re-acquired when the app comes back to the foreground
// (Chrome drops the lock whenever the page is hidden).

let sentinel: WakeLockSentinel | null = null;
let wanted = false;
const listeners = new Set<(on: boolean) => void>();

export const wakeLockSupported = () => 'wakeLock' in navigator;
export const wakeLockOn = () => !!sentinel && !sentinel.released;

function notify() {
  listeners.forEach((fn) => fn(wakeLockOn()));
}

async function acquire() {
  if (!wakeLockSupported() || document.visibilityState !== 'visible') return;
  try {
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener('release', notify);
  } catch {
    sentinel = null;
  }
  notify();
}

export async function setWakeLock(on: boolean): Promise<void> {
  wanted = on;
  if (on) await acquire();
  else {
    await sentinel?.release();
    sentinel = null;
    notify();
  }
}

export function onWakeLock(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

document.addEventListener('visibilitychange', () => {
  if (wanted && document.visibilityState === 'visible' && !wakeLockOn()) void acquire();
});
