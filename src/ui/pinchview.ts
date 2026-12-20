// Pinch to zoom, drag to move, wheel and double-tap to zoom, on one element. Plain pointer events.
// The view is {z, tx, ty}: zoom relative to "fit" and the offset of the picture's top-left, in CSS px.
export interface View { z: number; tx: number; ty: number }

export function pinchView(el: HTMLElement, get: () => View, set: (v: View) => void, o: { min?: number; max?: number } = {}): () => void {
  const min = o.min ?? 1, max = o.max ?? 8;
  const pts = new Map<number, { x: number; y: number }>();
  let last: { d: number; cx: number; cy: number } | null = null;
  const local = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const zoomAt = (px: number, py: number, k: number) => {
    const v = get(); const z = Math.min(max, Math.max(min, v.z * k)); const r = z / v.z;
    set({ z, tx: px - (px - v.tx) * r, ty: py - (py - v.ty) * r });
  };
  const centre = () => { const a = [...pts.values()]; return { cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 }; };
  const down = (e: PointerEvent) => {
    el.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, local(e));
    last = pts.size === 2 ? centre() : null;
  };
  const move = (e: PointerEvent) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const n = local(e);
    if (pts.size === 1) { const v = get(); set({ ...v, tx: v.tx + n.x - p.x, ty: v.ty + n.y - p.y }); pts.set(e.pointerId, n); return; }
    pts.set(e.pointerId, n);
    if (pts.size === 2 && last) {
      const c = centre();
      const v = get(); set({ ...v, tx: v.tx + c.cx - last.cx, ty: v.ty + c.cy - last.cy });
      zoomAt(c.cx, c.cy, c.d / last.d);
      last = c;
    }
  };
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); last = pts.size === 2 ? centre() : null; };
  const wheel = (e: WheelEvent) => { e.preventDefault(); const p = local(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY / 300)); };
  let tap = 0;
  const dbl = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.detail < 2) return;
    const now = performance.now();
    if (now - tap < 300) { const p = local(e); const v = get(); zoomAt(p.x, p.y, v.z > 1.5 ? 1 / v.z : 2.5); tap = 0; } else tap = now;
  };
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', down); el.addEventListener('pointerdown', dbl);
  el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointerdown', dbl); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
}
