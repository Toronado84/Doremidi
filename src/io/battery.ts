// Battery drain while hosting USB (Stage 0 open question 5). Chrome on Android
// exposes navigator.getBattery(); the app records the level when it opens so
// the Diagnostics report can show drain per minute of session.

interface BatteryLike { level: number; charging: boolean }

let first: { level: number; t: number } | null = null;
let get: (() => Promise<BatteryLike>) | null = null;

export async function initBattery(): Promise<void> {
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
  if (!nav.getBattery) return;
  get = () => nav.getBattery!();
  const b = await get();
  first = { level: b.level, t: Date.now() };
}

export async function batteryReport(): Promise<string> {
  if (!get || !first) return 'Battery: not available in this browser';
  const b = await get();
  const mins = (Date.now() - first.t) / 60000;
  const drop = (first.level - b.level) * 100;
  const rate = mins >= 5 && !b.charging ? ` · about ${((drop / mins) * 20).toFixed(1)}% per 20-minute session` : '';
  return `Battery: ${Math.round(b.level * 100)}%${b.charging ? ' (charging)' : ''} · ${drop.toFixed(0)}% used in ${mins.toFixed(0)} min since the app opened${rate}`;
}
