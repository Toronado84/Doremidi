import './styles/app.css';
import { app } from './app.ts';
import { initBattery } from './io/battery.ts';
import { h, toast } from './ui/dom.ts';
import { icon } from './ui/icons.ts';
import { mountDiagnostics } from './screens/diagnostics.ts';
import { mountLive } from './screens/live.ts';
import { mountProgress } from './screens/progress.ts';
import { mountWoodshed } from './screens/woodshed.ts';
import { mountSettings } from './screens/settings.ts';
import { autoConnectMidi } from './screens/shared.ts';

type Mount = (root: HTMLElement) => () => void;
const ROUTES: Record<string, { label: string; icon: Parameters<typeof icon>[0]; mount: Mount }> = {
  play: { label: 'Play', icon: 'play', mount: mountLive },
  woodshed: { label: 'Woodshed', icon: 'woodshed', mount: mountWoodshed },
  progress: { label: 'Progress', icon: 'progress', mount: mountProgress },
  settings: { label: 'Settings', icon: 'settings', mount: mountSettings },
  // Reached from Settings, not the rail.
  diagnostics: { label: 'Diagnostics', icon: 'diag', mount: mountDiagnostics },
};
const IN_RAIL = ['play', 'woodshed', 'progress', 'settings'];
const ALIAS: Record<string, string> = { live: 'play' };

const main = h('main', { id: 'main' });
const nav = h('nav', { class: 'rail', 'aria-label': 'Screens' },
  h('span', { class: 'brand' }, h('b', {}, '2nd'), h('span', {}, 'Ear')),
  h('span', { class: 'spacer' }),
  IN_RAIL.map((id) => h('a', { href: `#/${id}`, 'data-route': id }, icon(ROUTES[id].icon), ROUTES[id].label)),
);

let unmount: (() => void) | null = null;
function route() {
  const raw = location.hash.replace(/^#\/?/, '') || 'play';
  const id = ROUTES[ALIAS[raw] ?? raw] ? (ALIAS[raw] ?? raw) : 'play';
  const r = ROUTES[id];
  document.body.dataset.route = id;
  unmount?.();
  main.replaceChildren();
  unmount = r.mount(main);
  nav.querySelectorAll('a').forEach((a) =>
    a.dataset.route === (id === 'diagnostics' ? 'settings' : id) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  main.scrollTop = 0;
}

async function boot() {
  await app.init();
  (window as unknown as { __booted?: boolean }).__booted = true;
  document.getElementById('boot-fail')?.remove();
  document.body.append(main, nav);
  window.addEventListener('hashchange', route);
  route();
  void autoConnectMidi();
  void initBattery();
  registerServiceWorker();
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
