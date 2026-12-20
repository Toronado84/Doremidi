// SECOND-EAR-TAKE v1 (spec A9.1): one take, app to Claude. The numbers come from the engine; Claude
// never hears audio. At most 20,000 characters; trimmed by priority until it fits.
import type { Take } from '../capture/recorder.ts';
import type { Analysis } from './types.ts';
import type { Debrief } from './debrief.ts';

export const BLOCK_LIMIT = 20000;

const ymd = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export interface TakeBlockOpts {
  history?: Analysis[];
  /** The question Alex typed, if any (becomes `ask`). */
  question?: string;
}

export function takeBlock(take: Take, a: Analysis, d: Debrief, o: TakeBlockOpts = {}): string {
  const issues = a.findings.filter((f) => f.kind !== 'info');
  const body: Record<string, unknown> = {
    take: {
      id: take.id, date: ymd(take.startedAt), kind: take.kind, ref: take.refId ?? null, key: take.key ?? null, tempo: take.tempo,
      ...(take.speedPct ? { speedPct: take.speedPct } : {}), ...(take.bars ? { bars: take.bars } : {}), ...(take.aim ? { aim: take.aim } : {}), jitterMs: a.floorMs,
    },
    headline: d.headline.text,
    findings: issues.map((f) => ({
      id: f.id, metric: f.metric, ...(f.scope.bars ? { bars: f.scope.bars } : {}), ...(f.scope.hand ? { hand: f.scope.hand } : {}),
      value: f.value, unit: f.unit, ...(f.pm !== undefined ? { pm: f.pm } : {}), n: f.n, conf: f.confidence,
      ...(f.when ? { when: f.when.text, hits: `${f.when.hit.n}/${f.when.hit.of} vs ${f.when.rest.n}/${f.when.rest.of}` } : {}),
      ...(f.type ? { type: f.type } : {}), ...(f.plateau ? { plateau: true } : {}), ...(f.kind === 'strength' ? { strength: true } : {}),
    })),
    ...(a.metrics.pedal && (a.metrics.pedal.presses || a.metrics.pedal.sostenuto || a.metrics.pedal.soft) ? { pedal: a.metrics.pedal } : {}),
    ...(a.metrics.improv ? { improv: { notes: a.metrics.improv.n, ctStrong: a.metrics.improv.ctStrong, guide: a.metrics.improv.guide, approach: a.metrics.improv.approach, extensions: a.metrics.improv.extensions, outside: a.metrics.improv.outside, rhythm: a.metrics.improv.rhythm, startBeat: a.metrics.improv.startBeat.hist, space: a.metrics.improv.space, motifs: a.metrics.improv.motif.repeated, contour: a.metrics.improv.contour } } : {}),
    bars: a.bars.map((b) => ({ n: b.bar, off: b.offMs, wrong: b.wrong, vel: b.vel })),
    history: (o.history ?? []).slice(-4).map((h) => ({ date: ymd(h.startedAt), ref: h.refId ?? null, off: h.metrics.offAbs, ct: h.metrics.guideShare === null ? null : Math.round(h.metrics.guideShare * 100) / 100 })),
    tendencies: [],
    tried: [],
    ...(take.selfReport?.length ? { selfReport: take.selfReport } : {}),
    ...(o.question?.trim() ? { ask: o.question.trim().slice(0, 300) } : {}),
  };
  const render = () => `SECOND-EAR-TAKE v1\n${JSON.stringify(body)}`;
  // Trim by priority: history, then bars, then the least important findings.
  let text = render();
  for (const step of [
    () => { (body.history as unknown[]).length = Math.min((body.history as unknown[]).length, 2); },
    () => { body.history = []; },
    () => { body.bars = (body.bars as { n: number }[]).filter((_, i) => i < 8); },
    () => { body.bars = []; },
    () => { (body.findings as unknown[]).length = Math.min((body.findings as unknown[]).length, 4); },
  ]) { if (text.length <= BLOCK_LIMIT) break; step(); text = render(); }
  return text;
}

/** The packet shared to Second Ears: a short header and the block. */
export function takePacket(take: Take, a: Analysis, d: Debrief, o: TakeBlockOpts = {}): string {
  return [
    `SECOND EAR PACKET v1 · take · ${ymd(take.startedAt)} · take ${take.id}`,
    'Please review as my jazz teacher.',
    '',
    o.question?.trim() ? `Question: ${o.question.trim()}` : 'Question: what is the most likely cause, and what one exercise next?',
    '',
    takeBlock(take, a, d, o),
  ].join('\n');
}
