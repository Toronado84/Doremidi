// Spec M10: lossless capture, derived notes, recovery, retention, export, listen-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventBuffer, splitStream, decode, bytesOf, hashEvents, packEvents, unpackEvents, WORDS } from '../src/core/capture/buffer.ts';
import { deriveNotes, clusters } from '../src/core/teacher/notes.ts';
import { Recorder, recoverTake, type Take, type TakeSink } from '../src/core/capture/recorder.ts';
import { summarise, mergeLedger, type LedgerRow } from '../src/core/capture/summary.ts';
import { planRetention } from '../src/core/capture/retention.ts';
import { analyseCapability, timingTest } from '../src/core/capture/diagtests.ts';
import { EXPORTED, LOCAL_ONLY, STORES, freezeRow, thawRow, DB_VERSION } from '../src/store/db.ts';

/** Feed messages [timeMs, bytes] through a buffer and decode them back. */
function capture(msgs: [number, number[]][], t0 = 1000) {
  const b = new EventBuffer(t0);
  for (const [t, m] of msgs) b.push(t0 + t, m, 0);
  return { b, ev: decode(b.snapshot()) };
}
const ON = (n: number, v = 80) => [0x90, n, v];
const OFF = (n: number) => [0x80, n, 64];
const CC = (c: number, v: number) => [0xb0, c, v];

test('round trip: running status, velocity-0 offs, every controller, bend, aftertouch, clock', () => {
  const bytes = [
    0x90, 60, 100, 64, 90, 62, 0, 60, 0,        // running status, note-on vel 0
    0xb0, 64, 127, 66, 30,                      // running status CCs
    0xe0, 0x00, 0x40, 0xd0, 55, 0xa0, 60, 33, 0xc0, 5,
    0xf8, 0x90, 67, 70,                         // real-time byte between messages
    0xf2, 1, 2, 0xfa, 0xfc,
  ];
  const { messages, malformed } = splitStream(bytes);
  assert.equal(malformed, 0);
  assert.deepEqual(messages[0], [0x90, 60, 100]);
  assert.deepEqual(messages[1], [0x90, 64, 90]);
  assert.deepEqual(messages[2], [0x90, 62, 0]);
  assert.deepEqual(messages[4], [0xb0, 64, 127]);
  assert.deepEqual(messages[5], [0xb0, 66, 30]);
  const b = new EventBuffer(0);
  messages.forEach((m, i) => b.push(i * 12.3, m, 2));
  const out = decode(b.snapshot()).map(bytesOf);
  assert.deepEqual(out, messages);
  // Every one of the 128 controller numbers survives, with raw values.
  const all = new EventBuffer(0);
  for (let c = 0; c < 128; c++) all.push(c, CC(c, 127 - c), 0);
  const back = decode(all.snapshot());
  assert.equal(back.length, 128);
  back.forEach((e, c) => { assert.equal(e.d1, c); assert.equal(e.d2, 127 - c); });
  // Packed for export and back.
  assert.deepEqual([...unpackEvents(packEvents(all.snapshot()))], [...all.snapshot()]);
});

test('timestamps: 0.1 ms resolution, the driver time, first event relative to t0', () => {
  const { ev } = capture([[12.34, ON(60)], [100.05, OFF(60)]]);
  assert.ok(Math.abs(ev[0].t - 12.3) < 0.06);
  assert.ok(Math.abs(ev[1].t - 100.1) < 0.1);
  assert.equal(new EventBuffer(0).snapshot().length % WORDS, 0);
});

test('active sensing is counted, never stored; SysEx is dropped and counted; clock is one per beat', () => {
  const b = new EventBuffer(0);
  for (let i = 0; i < 10; i++) b.push(i * 300 + (i === 6 ? 700 : 0), [0xfe], 0);
  assert.equal(b.length, 0);
  assert.equal(b.counts.activeSensing, 10);
  assert.ok(b.counts.activeSensingLongestGapMs >= 1000);
  assert.equal(b.push(5, [0xf0, 1, 2, 0xf7], 0), 'dropped');
  assert.equal(b.counts.sysexDropped, 1);
  assert.equal(b.length, 0);
  for (let i = 0; i < 96; i++) b.push(i * 20, [0xf8], 1);
  assert.equal(b.length, 4);                 // ticks 1, 25, 49, 73
  assert.equal(b.counts.clockTicks, 96);
  assert.equal(decode(b.snapshot())[0].flags & 1, 1);
  assert.equal(b.push(1, [0x90, 200, 1], 0), 'malformed');
  assert.equal(b.counts.malformed, 1);
});

test('derived notes: velocity-0 off, orphan off, retrigger, stuck', () => {
  const { ev } = capture([[0, ON(60)], [100, [0x90, 60, 0]], [200, OFF(61)], [300, ON(62)], [400, ON(62)], [500, OFF(62)], [600, ON(64)]]);
  const m = deriveNotes(ev, 1000);
  assert.equal(m.orphanOffs, 1);
  const n60 = m.notes[0];
  assert.equal(n60.tOffFinger, 100);
  const [a, b] = m.notes.filter((n) => n.pitch === 62);
  assert.equal(a.tOffFinger, 400);             // closed at the retrigger instant
  assert.ok(b.retriggered);
  const stuck = m.notes.find((n) => n.pitch === 64)!;
  assert.ok(stuck.stuck);
  assert.equal(stuck.tOffSounding, 1000);
});

test('derived notes: sustain extends the sound, not the finger', () => {
  const { ev } = capture([[0, CC(64, 127)], [100, ON(60)], [300, OFF(60)], [900, CC(64, 0)], [1000, ON(62)], [1100, OFF(62)]]);
  const m = deriveNotes(ev, 2000);
  assert.equal(m.notes[0].pedalAtOn.sustain, 0 + 127);
  assert.equal(m.notes[0].tOffFinger, 300);
  assert.equal(m.notes[0].tOffSounding, 900);
  assert.equal(m.notes[1].tOffSounding, 1100);
  assert.ok(m.sustainMs >= 900);
});

test('derived notes: sostenuto holds only notes already down', () => {
  const { ev } = capture([[0, ON(60)], [100, CC(66, 127)], [200, ON(64)], [300, OFF(60)], [400, OFF(64)], [800, CC(66, 0)]]);
  const m = deriveNotes(ev, 2000);
  const n60 = m.notes.find((n) => n.pitch === 60)!;
  const n64 = m.notes.find((n) => n.pitch === 64)!;
  assert.equal(n60.tOffSounding, 800);
  assert.equal(n64.tOffSounding, 400);
});

test('derived notes: All Notes Off and All Sound Off close sounding notes and flag the take', () => {
  for (const cc of [123, 120]) {
    const { ev } = capture([[0, ON(60)], [50, ON(64)], [500, CC(cc, 0)]]);
    const m = deriveNotes(ev, 5000);
    assert.ok(m.flagged);
    assert.ok(m.notes.every((n) => !n.stuck && n.tOffSounding === 500));
  }
});

test('onset clusters: a chord is one onset with a spread', () => {
  const { ev } = capture([[0, ON(60)], [12, ON(64)], [20, ON(67)], [400, ON(62)]]);
  const c = clusters(deriveNotes(ev, 1000).notes);
  assert.equal(c.length, 2);
  assert.equal(c[0].notes.length, 3);
  assert.equal(c[0].spread, 20);
});

test('losslessness: deriving anything leaves the stored array untouched', () => {
  const { b } = capture([[0, ON(60)], [100, CC(64, 127)], [200, OFF(60)], [300, CC(1, 9)], [400, [0xe0, 1, 2]]]);
  const events = b.snapshot();
  const before = hashEvents(events);
  deriveNotes(events); summarise(events, 1000); decode(events);
  assert.equal(hashEvents(events), before);
  // Every controller, bend and the lot are still in there for a metric invented next month.
  assert.equal(decode(events).length, 5);
});

class MemSink implements TakeSink {
  open: Take | null = null; closed: Take | null = null; notes: unknown[] = [];
  async saveOpen(t: Take) { this.open = t; }
  async saveClosed(t: Take, n: unknown[]) { this.closed = t; this.notes = n; this.open = null; }
  async discard() { this.open = null; }
}

test('crash recovery: a take cut off mid-way keeps all but the last 5 s', async () => {
  const sink = new MemSink();
  let clock = 0;
  const r = new Recorder(sink, () => 1_700_000_000_000 + clock);
  await r.start({ kind: 'free', tempo: 100, mode: 'freetime' }, 0);
  const flushEvery = 5000;
  let lastFlush = 0;
  for (let t = 0; t <= 12_300; t += 250) {
    clock = t;
    r.ingest(t, ON(60 + ((t / 250) % 12)), 'p1', 'NV10S');
    r.ingest(t + 100, OFF(60 + ((t / 250) % 12)), 'p1', 'NV10S');
    if (t - lastFlush >= flushEvery) { await r.flush(); lastFlush = t; }
  }
  // The phone dies here: no stop(). Only the sink's open copy survives.
  assert.ok(sink.open && sink.open.status === 'open');
  const { take, notes } = recoverTake(sink.open!);
  assert.ok(take.recovered && take.status === 'closed');
  assert.ok(take.summary);
  assert.ok(12_300 - take.durationMs <= flushEvery + 250, `lost ${12_300 - take.durationMs} ms`);
  assert.ok(notes.length > 30);
});

test('a take closes with a summary: counts, histograms, controllers, ports', async () => {
  const sink = new MemSink();
  const r = new Recorder(sink);
  await r.start({ kind: 'drill', tempo: 90, mode: 'click' }, 0);
  r.ingest(0, ON(60, 100), 'a', 'NV10S'); r.ingest(10, ON(64, 12), 'a', 'NV10S');
  r.ingest(500, CC(64, 127), 'a', 'NV10S'); r.ingest(900, CC(64, 0), 'a', 'NV10S');
  r.ingest(950, [0xe0, 0, 80], 'a', 'NV10S'); r.ingest(1000, [0xfe], 'a', 'NV10S');
  r.ingest(20, [0xfa], 'b', 'Digitakt');
  const t = (await r.stop(2000))!;
  assert.equal(t.ports.length, 2);
  const s = t.summary!;
  assert.equal(s.onsets, 2);
  assert.equal(s.softOnsets, 1);
  assert.equal(s.velHist[100], 1);
  assert.equal(s.pitchHist[64], 1);
  assert.equal(s.clusters, 1);
  assert.equal(s.controllers['64'].changes, 2);
  assert.equal(s.activeSensing, 1);
  assert.ok(s.bend);
  assert.ok(s.pedalShare > 0.15 && s.pedalShare < 0.25);
  assert.ok(sink.closed);
});

test('note ledger: one row per key, mean and spread merge across takes', () => {
  const rows = new Map<number, LedgerRow>();
  const mk = (pitch: number, v: number) => ({ pitch, onVel: v } as never);
  mergeLedger(rows, [mk(60, 60), mk(60, 80), mk(10, 50)], 1);
  mergeLedger(rows, [mk(60, 100)], 2);
  const r = rows.get(60)!;
  assert.equal(r.onsets, 3);
  assert.equal(Math.round(r.velMean), 80);
  assert.equal(r.lastPlayed, 2);
  assert.ok(!rows.has(10), 'below the keyboard');
});

test('retention: 90 days or 200 takes, whichever is longer; 40 MB cap evicts oldest first', () => {
  const day = 86_400_000;
  const now = 1_800_000_000_000;
  const old = Array.from({ length: 5 }, (_, i) => ({ id: `old${i}`, startedAt: now - (100 + i) * day, rawBytes: 1000 }));
  // Few takes: all kept even when old (the last 200 protect them).
  assert.deepEqual(planRetention(old, now), []);
  // Many takes: beyond the 200 newest AND older than 90 days go.
  const many = Array.from({ length: 205 }, (_, i) => ({ id: `t${i}`, startedAt: now - (95 + i) * day, rawBytes: 1000 }));
  assert.equal(planRetention(many, now).length, 5);
  // Recent takes are kept past 200 when they are inside 90 days.
  const recent = Array.from({ length: 250 }, (_, i) => ({ id: `r${i}`, startedAt: now - i * 0.2 * day, rawBytes: 1000 }));
  assert.equal(planRetention(recent, now).length, 0);
  // Cap: 3 takes of 20 MB with a 40 MB cap: the oldest goes.
  const mb = 1024 * 1024;
  const big = [{ id: 'a', startedAt: now - 3 * day, rawBytes: 20 * mb }, { id: 'b', startedAt: now - 2 * day, rawBytes: 20 * mb }, { id: 'c', startedAt: now - day, rawBytes: 20 * mb }];
  assert.deepEqual(planRetention(big, now), ['a']);
  // Evicted rows already have no raw bytes, and are never counted again.
  assert.deepEqual(planRetention([{ id: 'x', startedAt: 0, rawBytes: 0 }], now), []);
});

test('export: raw events and ledger travel, scans and audioRefs never do', () => {
  assert.ok(DB_VERSION >= 3);
  for (const s of ['takes', 'takeEvents', 'noteLedger', 'pieces', 'findings', 'tendencies', 'interventions', 'goals', 'notebook'] as const) {
    assert.ok((EXPORTED as readonly string[]).includes(s), `${s} is exported`);
  }
  for (const s of ['scans', 'audioRefs']) {
    assert.ok(!(EXPORTED as readonly string[]).includes(s), `${s} is not exported`);
    assert.ok((LOCAL_ONLY as readonly string[]).includes(s));
    assert.ok((STORES as readonly string[]).includes(s));
  }
  const events = new Uint32Array([1, 0x90 | (3 << 8), 60, 100, 5, 0x80, 60, 0]);
  const frozen = JSON.parse(JSON.stringify(freezeRow('takeEvents', { id: 'x', events })));
  const thawed = thawRow('takeEvents', frozen) as { id: string; events: Uint32Array };
  assert.deepEqual([...thawed.events], [...events]);
});

test('capability report says what the piano does and does not send', () => {
  const msgs: [number, number[]][] = [];
  for (let v = 10; v < 120; v += 3) msgs.push([v * 10, [0x90, 60, v]], [v * 10 + 5, [0x80, 60, 64]]);
  msgs.push([2000, CC(64, 127)], [2100, CC(64, 0)]);
  const r = analyseCapability(capture(msgs).ev, ['NV10S'], 20, 0);
  assert.ok(r.velocity.distinct > 30);
  assert.equal(r.sustain, 'on-off');
  assert.equal(r.releaseVelocity, 'default');
  assert.ok(r.skips.some((s) => /Release velocity/.test(s)));
  assert.ok(r.skips.some((s) => /Half-pedalling/.test(s)));
  const half = analyseCapability(capture([[0, CC(64, 40)], [10, CC(64, 90)], [20, CC(64, 0)]]).ev, ['x'], 20, 0);
  assert.equal(half.sustain, 'continuous');
});

test('timing test: the spread of eighths is the jitter floor; steady bias is not', () => {
  const bpm = 120, slot = 250;
  const steady = Array.from({ length: 200 }, (_, i) => 1000 + i * slot + 30);          // 30 ms late, no scatter
  assert.equal(timingTest(steady, bpm, 1000)!.floorMs, 0);
  assert.equal(timingTest(steady, bpm, 1000)!.biasMs, 30);
  const noisy = Array.from({ length: 200 }, (_, i) => 1000 + i * slot + (i % 2 ? 6 : -6));
  const f = timingTest(noisy, bpm, 1000)!.floorMs;
  assert.ok(f > 5.5 && f < 6.5);
  assert.equal(timingTest(steady.slice(0, 10), bpm, 1000), null);
});

test('the recorder never touches outputs (listen-only)', () => {
  for (const f of ['src/io/recorder.ts', 'src/store/takes.ts', 'src/core/capture/recorder.ts']) {
    const code = readFileSync(f, 'utf8');
    assert.ok(!/MIDIOutput|\.outputs\b|\.send\(/.test(code), f);
  }
});
