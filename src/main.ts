import './styles/app.css';
import './styles/kit.css';
import './styles/shell.css';
import { app } from './app.ts';
import { initBattery } from './io/battery.ts';
import { band } from './io/band.ts';
import { h, toast } from './ui/dom.ts';
import { setAskMode, setAskSet } from './ui/ask.ts';
import { openImporter } from './ui/importer.ts';
import { mountDiagnostics } from './screens/diagnostics.ts';
import { mountLive } from './screens/live.ts';
import { mountOnboarding } from './screens/onboarding.ts';
import { mountToday, currentSet, setLine } from './screens/today.ts';
import { mountSettings } from './screens/settings.ts';
import { autoConnectMidi } from './screens/shared.ts';
import { startFps } from './ui/fps.ts';
import { setWakeLock } from './io/wakelock.ts';
import { resolveHooks } from './ui/piano.ts';

import { parseRoute, destinationOf, type Destination, type Route } from './core/routes.ts';
import { buildShell, type DrawerLink, type Shell } from './shell/shell.ts';
import { recorder } from './io/recorder.ts';
import { mountLibrary } from './screens/library.ts';
import { mountYou } from './screens/you.ts';
import { mountTry } from './screens/try.ts';
import { mountPiece } from './screens/piece.ts';
import { mountHear } from './screens/hear.ts';
import { mountDeck } from './screens/deck.ts';
import { mountAlong } from './screens/along.ts';
import { mountTake } from './screens/take.ts';
import { mountData } from './screens/data.ts';
import { openSheet } from './ui/kit/sheet.ts';
import { copyFormats } from './screens/settings.ts';

type Mount = (root: HTMLElement, r: Route) => () => void;
interface Page { title: string; ask: string; mount: Mount }

/** What each route mounts. The old rail's screens move in without behaviour changes (B10). */
function pageFor(r: Route): Page {
  switch (r.dest) {
    case 'today': return { title: 'Today', ask: 'Today', mount: (root) => mountToday(root) };
    case 'play': return r.sub === 'hear'
      ? { title: 'Hear', ask: 'Ear training', mount: (root) => mountHear(root) }
      : r.sub === 'deck'
      ? { title: 'Deck', ask: 'Voicing deck', mount: (root) => mountDeck(root) }
      : r.sub === 'along'
      ? { title: 'Play along', ask: 'Play along', mount: (root, rt) => mountAlong(root, rt.arg) }
      : r.sub === 'piece'
      ? { title: 'Piece', ask: 'Piece', mount: (root, rt) => mountPiece(root, rt.arg) }
      : r.sub === 'loop'
      ? { title: 'Try', ask: 'Try', mount: (root, rt) => mountTry(root, rt.arg) }
      : { title: 'Play', ask: 'Live · free play', mount: (root) => mountLive(root) };
    case 'library': return { title: 'Library', ask: r.sub === 'course' ? 'Woodshed' : r.sub === 'lessons' ? 'Lesson' : 'Library', mount: mountLibrary };
    case 'you': return { title: r.sub === 'takes' ? 'Takes' : 'You', ask: 'Progress', mount: mountYou };
    case 'take': return { title: 'Take', ask: 'Take', mount: (root, rt) => mountTake(root, rt.arg) };
    case 'drawer':
      switch (r.sub) {
        case 'settings': return { title: 'Settings', ask: 'Settings', mount: (root) => mountSettings(root) };
        case 'diagnostics': return { title: 'Diagnostics', ask: 'Diagnostics', mount: (root) => mountDiagnostics(root) };
        case 'data': return { title: 'Data', ask: 'Data', mount: (root) => mountData(root) };
        case 'import': return { title: 'Import', ask: 'Import', mount: (root) => mountData(root, { openImport: true }) };
        case 'kit': return { title: 'Kit', ask: 'Kit', mount: (root) => { const k = () => import('./ui/kit/page.ts').then((m) => m.mountKit(root)); void k(); return () => {}; } };
        default: return { title: 'Settings', ask: 'Settings', mount: (root) => mountSettings(root) };
      }
  }
}

let shell: Shell;
let lastDest: Destination = 'today';
let unmount: (() => void) | null = null;
function swap() {
  let r = parseRoute(location.hash);
  // The kit page is hidden from production: it needs ?kit in the address.
  if (r.dest === 'drawer' && r.sub === 'kit' && !(import.meta.env.DEV || new URLSearchParams(location.search).has('kit'))) r = parseRoute('#/today');
  // Old routes redirect (kept for one release). replaceState does not raise hashchange.
  if (r.redirected && location.hash !== `#/${r.canonical}`) history.replaceState(history.state, '', `#/${r.canonical}`);
  const page = pageFor(r);
  const dest = destinationOf(r, lastDest);
  if (r.dest !== 'drawer' && r.dest !== 'take') lastDest = dest;
  document.body.dataset.route = r.dest === 'drawer' ? (r.sub ?? 'settings') : r.dest === 'library' && r.sub === 'course' ? 'woodshed' : r.dest === 'library' && r.sub === 'lessons' ? 'lessons' : r.dest;
  setAskMode(page.ask);
  unmount?.();
  shell.main.replaceChildren();
  unmount = page.mount(shell.main, r);
  shell.setRoute(dest, page.title);
  shell.main.scrollTop = 0;
}

/** Page transitions: View Transitions where the browser has them, else a plain 120 ms fade. [T] Pixel Chrome support. */
function route() {
  const d = document as Document & { startViewTransition?: (fn: () => void) => { finished?: Promise<unknown>; ready?: Promise<unknown>; updateCallbackDone?: Promise<unknown> } };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || app.settings.lowStimulation;
  if (d.startViewTransition && !reduce) {
    // A newer navigation skips the older transition; that is not an error.
    const vt = d.startViewTransition(swap);
    for (const p of [vt.finished, vt.ready, vt.updateCallbackDone]) p?.catch(() => {});
  }
  else { swap(); if (!reduce) { shell.main.classList.remove('fadein'); void shell.main.offsetWidth; shell.main.classList.add('fadein'); } }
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
    startShell();
    window.removeEventListener('hashchange', route);
    document.body.dataset.route = 'onboarding';
    unmount?.();
    shell.main.replaceChildren();
    mountOnboarding(shell.main, () => { document.body.dataset.route = ''; start(); });
    return;
  }
  start();
  if (shared) openImporter(shared, () => route());
}

function drawerLinks(): DrawerLink[] {
  return [
    { id: 'settings', label: 'Settings', icon: 'settings', href: '#/drawer/settings' },
    { id: 'diagnostics', label: 'Diagnostics', icon: 'diag', href: '#/drawer/diagnostics' },
    { id: 'import', label: 'Import', icon: 'import', run: () => openImporter('', () => route()) },
    { id: 'data', label: 'Export and import data', icon: 'data', href: '#/drawer/data' },
    { id: 'calibrate', label: 'Calibrate again', icon: 'calibrate', run: () => { void app.updateSettings({ onboarded: false }).then(() => location.reload()); } },
    { id: 'formats', label: 'Copy block formats', icon: 'copy', run: () => void copyFormats() },
    { id: 'about', label: 'About', icon: 'info', run: () => openSheet({ title: 'Second Ear', eyebrow: 'About', detent: 'auto', body: [
      h('p', {}, 'A jazz piano practice coach. It listens to your piano and never sends a note back.'),
      h('p', { class: 'mono dim' }, `Build ${__BUILD__}`),
      h('p', { class: 'hint' }, 'No network after the first load. Your takes, pieces and scans stay on this phone unless you tap a share action.')] }) },
  ];
}

function startShell() {
  if (shell) return;
  shell = buildShell(drawerLinks());
  recorder.onChange(() => shell.setRecording(recorder.active));
  void recorder.boot().then((n) => { if (n) toast(`${n === 1 ? 'A take was' : `${n} takes were`} recovered`, { label: 'See', onclick: () => { location.hash = '#/you/takes'; } }); }).catch(() => {});
  (window as unknown as { __shell?: Shell }).__shell = shell;
}

function start() {
  startShell();
  window.removeEventListener('hashchange', route);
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
