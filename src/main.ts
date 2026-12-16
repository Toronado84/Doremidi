import './styles/app.css';
import { app } from './app.ts';
import { initBattery } from './io/battery.ts';
import { h, toast } from './ui/dom.ts';
import { icon } from './ui/icons.ts';
import { mountDiagnostics } from './screens/diagnostics.ts';
import { mountLive } from './screens/live.ts';
import { mountSettings } from './screens/settings.ts';
import { autoConnectMidi } from './screens/shared.ts';

type Mount = (root: HTMLElement) => () => void;
const ROUTES: Record<string, { label: string; icon: Parameters<typeof icon>[0]; mount: Mount }> = {
  live: { label: 'Live', icon: 'live', mount: mountLive },
  diagnostics: { label: 'Diag', icon: 'diag', mount: mountDiagnostics },
  settings: { label: 'Settings', icon: 'settings', mount: mountSettings },
};

const main = h('main', { id: 'main' });
const nav = h('nav', { class: 'rail', 'aria-label': 'Screens' },
  h('span', { class: 'brand' }, 'SECOND EAR'),
  h('span', { class: 'spacer' }),
  Object.entries(ROUTES).map(([id, r]) => h('a', { href: `#/${id}`, 'data-route': id }, icon(r.icon), r.label)),
);

let unmount: (() => void) | null = null;
function route() {
  const id = location.hash.replace(/^#\/?/, '') || 'diagnostics';
  const r = ROUTES[id] ?? ROUTES.diagnostics;
  unmount?.();
  main.replaceChildren();
  unmount = r.mount(main);
  nav.querySelectorAll('a').forEach((a) =>
    a.dataset.route === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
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
