// A Try (A6.1): the same loop, the same key, at the tempo the debrief chose, for about two minutes.
// It is an ordinary loop with the recorder on, so its take gets its own debrief and joins the history.
import { runSession } from './woodshed.ts';
import { DAILY_PLAY, type SessionPlan } from '../core/session.ts';
import { isKey } from '../core/theory.ts';
import { chunkById } from '../core/chunks.ts';
import { loadMastery } from '../store/woodshed.ts';
import { band } from '../io/band.ts';
import { h } from '../ui/dom.ts';
import { emptyState } from '../ui/kit/controls.ts';

/** arg: `<chunk>/<key>/<tempo>[/<speedPct>[/<aim>]]` */
export function mountTry(root: HTMLElement, arg: string | null): () => void {
  const [chunk, key, tempo, speed] = (arg ?? '').split('/');
  const ch = chunkById(chunk ?? '');
  if (!ch || !isKey(key ?? '') || !(+tempo >= 40)) {
    root.append(h('div', { class: 'page' }, emptyState('That exercise is not a loop this app can start.')));
    return () => undefined;
  }
  let stop: (() => void) | null = null;
  let alive = true;
  void loadMastery().then((m) => {
    if (!alive) return;
    document.body.dataset.session = '1';
    const plan: SessionPlan = { unit: 1, minutes: 2, segments: [{ kind: 'play', minutes: 2, items: [{ skill: 'try', key: key as never, drill: DAILY_PLAY, tempo: Math.round(+tempo), chunk: ch.id, record: false, speedPct: +speed > 0 ? +speed : undefined }] }] };
    stop = runSession(root, plan, m, () => { delete document.body.dataset.session; history.length > 1 ? history.back() : (location.hash = '#/you/takes'); }, { label: `Try · ${ch.name}`, standalone: true, nextHint: () => 'Open the debrief to see whether it worked.' });
  });
  return () => { alive = false; stop?.(); band.stop(); delete document.body.dataset.session; };
}
