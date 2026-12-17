import './styles/app.css';
import { app } from './app.ts';
import { initBattery } from './io/battery.ts';
import { band } from './io/band.ts';
import { h, toast } from './ui/dom.ts';
import { icon } from './ui/icons.ts';
import { setAskMode, setAskSet } from './ui/ask.ts';
import { openImporter } from './ui/importer.ts';
import { mountDiagnostics } from './screens/diagnostics.ts';
import { mountLessons } from './screens/lesson.ts';
import { mountLive } from './screens/live.ts';
import { mountOnboarding } from './screens/onboarding.ts';
import { mountProgress } from './screens/progress.ts';
import { mountToday, currentSet, setLine } from './screens/today.ts';
import { mountWoodshed } from './screens/woodshed.ts';
import { mountSettings } from './screens/settings.ts';
import { autoConnectMidi } from './screens/shared.ts';
import { startFps } from './ui/fps.ts';
import { setWakeLock } from './io/wakelock.ts';
import { resolveHooks } from './ui/piano.ts';

type Mount = (root: HTMLElement, arg: string | null) => () => void;
const ROUTES: Record<string, { label: string; icon: Parameters<typeof icon>[0]; mount: Mount; ask: string }> = {
  today: { label: 'Today', icon: 'today', mount: mountToday, ask: 'Today' },
  play: { label: 'Play', icon: 'play', mount: mountLive, ask: 'Live · free play' },
  progress: { label: 'Progress', icon: 'progress', mount: mountProgress, ask: 'Progress' },
  settings: { label: 'Settings', icon: 'settings', mount: mountSettings, ask: 'Settings' },
  // Reached from other screens, not the rail.
  woodshed: { label: 'Course', icon: 'woodshed', mount: mountWoodshed, ask: 'Woodshed' },
  lessons: { label: 'Lessons', icon: 'woodshed', mount: mountLessons, ask: 'Lesson' },
  diagnostics: { label: 'Diagnostics', icon: 'diag', mount: mountDiagnostics, ask: 'Diagnostics' },
};
const IN_RAIL = ['today', 'play', 'progress', 'settings'];
const ALIAS: Record<string, string> = { live: 'play' };
const PARENT: Record<string, string> = { woodshed: 'today', lessons: 'today', diagnostics: 'settings' };

const main = h('main', { id: 'main' });
const nav = h('nav', { class: 'rail', 'aria-label': 'Screens' },
  h('span', { class: 'brand' }, h('b', {}, '2nd'), h('span', {}, 'Ear')),
  h('span', { class: 'spacer' }),
  IN_RAIL.map((id) => h('a', { href: `#/${id}`, 'data-route': id }, icon(ROUTES[id].icon), ROUTES[id].label)),
);

let unmount: (() => void) | null = null;
function swap() {
  const [raw0, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const raw = raw0 || 'today';
  const id = ROUTES[ALIAS[raw] ?? raw] ? (ALIAS[raw] ?? raw) : 'today';
  const r = ROUTES[id];
  document.body.dataset.route = id;
  setAskMode(r.ask);
  unmount?.();
  main.replaceChildren();
  unmount = r.mount(main, arg ? decodeURIComponent(arg) : null);
  nav.querySelectorAll('a').forEach((a) =>
    a.dataset.route === (PARENT[id] ?? id) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  main.scrollTop = 0;
}

/** Page transitions: View Transitions where the browser has them, else a plain fade. [T] Pixel Chrome support. */
function route() {
  const d = document as Document & { startViewTransition?: (fn: () => void) => unknown };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (d.startViewTransition && !reduce) d.startViewTransition(swap);
  else { swap(); if (!reduce) { main.classList.remove('fadein'); void main.offsetWidth; main.classList.add('fadein'); } }
}

/** A reply shared to the app from Claude (Web Share Target, GET ?text=). */
function sharedText(): string | null {
  const q = new URLSearchParams(location.search);
  const t = [q.get('text'), q.get('title'), q.get('url')].filter(Boolean).join('\n');
  if (!q.has('share')) return null;
  history.replaceState(null, '', location.pathname + location.hash);
  return t || null;
}

function applyLook() {
  const s = app.settings;
  document.documentElement.classList.toggle('stand', s.standMode);
  band.extraMs = s.latencyMs;
}

async function boot() {
  await app.init();
  (window as unknown as { __booted?: boolean }).__booted = true;
  document.getElementById('boot-fail')?.remove();
  applyLook();
  app.onSettings(applyLook);
  // Feel: an 8-12 ms tick and a soft two-note resolve, both off by default.
  resolveHooks.push((notes) => {
    if (app.settings.haptics) navigator.vibrate?.(10);
    if (app.settings.uiSound && notes.length) {
      const top = Math.max(...notes);
      band.chord([top + 12], 0.12);
      setTimeout(() => band.chord([top + 7], 0.3), 110);
    }
  });
  // Stand mode keeps the screen on.
  let stand = app.settings.standMode;
  if (stand) void setWakeLock(true);
  app.onSettings((s) => { if (s.standMode !== stand) { stand = s.standMode; void setWakeLock(stand); } });
  void autoConnectMidi();
  void initBattery();
  registerServiceWorker();
  const shared = sharedText();
  if (!app.settings.onboarded && !shared) {
    document.body.append(main);
    document.body.dataset.route = 'onboarding';
    mountOnboarding(main, () => { document.body.append(main, nav); start(); });
    return;
  }
  document.body.append(main, nav);
  start();
  if (shared) openImporter(shared, () => route());
}

function start() {
  window.addEventListener('hashchange', route);
  swap();
  void currentSet().then((s) => setAskSet(setLine(s))).catch(() => {});
  if (new URLSearchParams(location.search).has('fps')) startFps();
}

function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const next = reg.installing;
      next?.addEventListener('statechange', () => {
        // A new version is waiting and an old one is in control: offer the switch.
        if (next.state === 'installed' && navigator.serviceWorker.controller) {
          const btn = h('button', { class: 'primary', onclick: () => next.postMessage('skipWaiting') }, 'New version · Reload');
          const bar = h('div', { class: 'toast', role: 'status' }, btn);
          document.body.append(bar);
        }
      });
    });
  }).catch(() => toast('Offline mode unavailable'));
  // Reload when a new version takes over, but not on the very first install.
  let reloaded = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });
}

void boot();
