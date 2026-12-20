// Every sheet, the drawer and the Teacher panel push a history entry, so the
// system back gesture closes them before it leaves the screen (spec B3.6). Pure
// apart from the injected `History` and the `popstate` hook: no DOM.

export interface HistoryLike {
  pushState(state: unknown, title: string, url?: string): void;
  back(): void;
  go(delta: number): void;
}

export interface OverlayHandle {
  /** The owner closed it by itself: drop its history entry without calling its `close`. */
  release(): void;
}

interface Entry { id: number; close: () => void }

export class Overlays {
  private stack: Entry[] = [];
  private next = 1;
  /** popstate events we caused ourselves and must not treat as a back gesture. */
  private ignore = 0;
  private after: (() => void)[] = [];
  private hist: HistoryLike;
  private href: () => string;

  constructor(hist: HistoryLike, href: () => string) { this.hist = hist; this.href = href; }

  get depth(): number { return this.stack.length; }

  /** Register an overlay that is opening. `close` runs when the back gesture (or `closeTop`) dismisses it. */
  push(close: () => void): OverlayHandle {
    const id = this.next++;
    this.stack.push({ id, close });
    this.hist.pushState({ overlay: id }, '', this.href());
    return {
      release: () => {
        const i = this.stack.findIndex((e) => e.id === id);
        if (i < 0) return;
        // Released out of order (a sheet under a sheet): go back past the ones above too.
        const above = this.stack.length - 1 - i;
        this.stack.splice(i, 1);
        if (above === 0) { this.ignore++; this.hist.back(); }
        else this.stack.splice(i, above).forEach((e) => e.close());
      },
    };
  }

  /** The browser's `popstate`. Returns true when it closed an overlay. */
  popstate(): boolean {
    if (this.ignore > 0) {
      this.ignore--;
      if (this.ignore === 0) { const f = this.after.splice(0); f.forEach((fn) => fn()); }
      return true;
    }
    const top = this.stack.pop();
    if (!top) return false;
    top.close();
    if (this.stack.length === 0) { const f = this.after.splice(0); f.forEach((fn) => fn()); }
    return true;
  }

  /** Close the top overlay as if the back gesture had been used. */
  closeTop(): void {
    if (this.stack.length) this.hist.back();
  }

  /** Close everything, then run `then` once the history has settled (for a link inside the drawer). */
  closeAllThen(then: () => void): void {
    const n = this.stack.length;
    if (!n) { then(); return; }
    const rest = this.stack.splice(0).reverse();
    this.ignore = 1; // go(-n) raises one popstate
    this.after.push(then);
    this.hist.go(-n);
    rest.forEach((e) => e.close());
  }
}
