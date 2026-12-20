// Bottom sheets and confirm sheets (B5.5). Every sheet pushes a history entry, so the
// system back gesture closes it first. Content scrolls inside; the handle stays.
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { overlays } from '../../shell/overlays.ts';
import { button } from './controls.ts';

export type Detent = 'peek' | 'half' | 'full' | 'auto';
export interface SheetOpts {
  title: string;
  eyebrow?: string;
  body: Node | (Node | string)[];
  detent?: Detent;
  onClose?: () => void;
  /** aria-label override. */
  label?: string;
}
export interface SheetApi { el: HTMLElement; close(): void }

let openCount = 0;

export function openSheet(o: SheetOpts): SheetApi {
  const prevFocus = document.activeElement as HTMLElement | null;
  const scrim = h('div', { class: 'scrim' });
  const closeBtn = h('button', { type: 'button', class: 'btn icon quiet', 'aria-label': 'Close' }, icon('close'));
  const handle = h('div', { class: 'sheet-handle', 'aria-hidden': 'true' });
  const body = h('div', { class: 'sheet-body' }, ...(Array.isArray(o.body) ? o.body : [o.body]));
  const el = h('section', { class: `ksheet detent-${o.detent ?? 'auto'}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': o.label ?? o.title },
    handle,
    h('header', { class: 'sheet-head' }, h('div', {}, o.eyebrow ? h('div', { class: 'eyebrow' }, o.eyebrow) : null, h('h2', {}, o.title)), closeBtn),
    body);
  document.body.append(scrim, el);
  document.body.classList.add('has-sheet');
  openCount++;
  closeBtn.focus();

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    el.classList.add('out'); scrim.classList.add('out');
    setTimeout(() => { el.remove(); scrim.remove(); }, 260);
    if (--openCount <= 0) document.body.classList.remove('has-sheet');
    prevFocus?.focus?.();
    o.onClose?.();
  };
  const entry = overlays.push(finish);
  const close = () => { if (closed) return; entry.release(); finish(); };
  closeBtn.addEventListener('click', close);
  scrim.addEventListener('click', close);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  // Drag the handle down to dismiss, up to enlarge.
  let y0 = 0, dy = 0, drag = false;
  handle.addEventListener('pointerdown', (e) => { drag = true; y0 = e.clientY; dy = 0; handle.setPointerCapture(e.pointerId); el.style.transition = 'none'; });
  handle.addEventListener('pointermove', (e) => { if (!drag) return; dy = e.clientY - y0; el.style.transform = `translate(var(--sx, 0), ${Math.max(0, dy)}px)`; });
  const up = () => {
    if (!drag) return; drag = false;
    el.style.transition = ''; el.style.transform = '';
    if (dy > 80) close();
    else if (dy < -60) el.classList.replace(el.className.match(/detent-\w+/)![0], 'detent-full');
  };
  handle.addEventListener('pointerup', up);
  handle.addEventListener('pointercancel', up);
  return { el, close };
}

export interface ConfirmOpts {
  /** Names the action: "Clear this take". */
  title: string;
  /** Says what changes: "This removes its raw events. The summary stays." */
  line: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** A destructive confirm is Secondary with amber text; the safe choice is the Primary. */
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}
export function confirmSheet(o: ConfirmOpts): SheetApi {
  const sheet: SheetApi = openSheet({
    title: o.title, detent: 'auto',
    body: [
      h('p', {}, o.line),
      h('div', { class: 'sheet-actions two' },
        button(o.cancelLabel ?? 'Keep it', { kind: o.destructive ? 'primary' : 'secondary', onclick: () => sheet.close() }),
        button(o.confirmLabel, { kind: o.destructive ? 'secondary' : 'primary', destructive: o.destructive, onclick: async () => { sheet.close(); await o.onConfirm(); } })),
    ],
  });
  return sheet;
}
