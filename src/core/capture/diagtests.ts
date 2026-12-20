// The Capability test (M7) and the Timing test (A3.3). Pure.
import { typeName, type Decoded } from './buffer.ts';

export interface CapabilityReport {
  at: number;
  seconds: number;
  /** Message type -> count, active sensing and clock included when seen. */
  types: Record<string, number>;
  velocity: { distinct: number; min: number; max: number };
  releaseVelocity: 'real' | 'default' | 'none';
  sustain: 'none' | 'on-off' | 'continuous';
  sostenuto: boolean;
  soft: boolean;
  modulation: boolean;
  aftertouch: boolean;
  pitchBend: boolean;
  programChange: boolean;
  clock: { seen: boolean; bpm?: number };
  activeSensing: boolean;
  channels: number[];
  ports: string[];
  /** One line each: what is surprising. */
  notes: string[];
  /** What the engine will skip because this piano does not send it. */
  skips: string[];
}

/**
 * `extra` carries what the stored events cannot: active sensing is counted, not stored, and clock
 * is stored once a beat, so the test passes the raw tick times itself.
 */
export function analyseCapability(ev: Decoded[], ports: string[], seconds: number, at = Date.now(), extra: { activeSensing?: boolean; clockTicksMs?: number[] } = {}): CapabilityReport {
  const types: Record<string, number> = {};
  const vel = new Set<number>();
  const rel = new Set<number>();
  const sus = new Set<number>();
  const ch = new Set<number>();
  const clockT: number[] = extra.clockTicksMs ? [...extra.clockTicksMs] : [];
  const ccs = new Set<number>();
  let noteOffs = 0;
  let aft = false, bend = false, pc = false;
  const as = !!extra.activeSensing;
  for (const e of ev) {
    if (e.type !== 0xf8 || !extra.clockTicksMs) types[typeName(e.type)] = (types[typeName(e.type)] ?? 0) + 1;
    if (e.ch >= 0) ch.add(e.ch + 1);
    if (e.type === 0x90 && e.d2 > 0) vel.add(e.d2);
    else if (e.type === 0x80) { noteOffs++; rel.add(e.d2); }
    else if (e.type === 0xb0) { ccs.add(e.d1); if (e.d1 === 64) sus.add(e.d2); }
    else if (e.type === 0xa0 || e.type === 0xd0) aft = true;
    else if (e.type === 0xe0) bend = true;
    else if (e.type === 0xc0) pc = true;
    else if (e.type === 0xf8 && !extra.clockTicksMs) clockT.push(e.t);
  }
  if (extra.clockTicksMs?.length) types[typeName(0xf8)] = extra.clockTicksMs.length;
  if (as) types[typeName(0xfe)] = types[typeName(0xfe)] ?? 1;
  const v = [...vel].sort((a, b) => a - b);
  const realRel = [...rel].some((x) => x !== 0 && x !== 64) && rel.size > 1;
  const releaseVelocity = noteOffs === 0 ? 'none' : realRel ? 'real' : 'default';
  const mid = [...sus].filter((x) => x > 0 && x < 127).length;
  const sustain = sus.size === 0 ? 'none' : mid > 0 || sus.size > 2 ? 'continuous' : 'on-off';
  let bpm: number | undefined;
  if (clockT.length >= 6) {
    const d = clockT.slice(1).map((t, i) => t - clockT[i]).sort((a, b) => a - b);
    const med = d[Math.floor(d.length / 2)];
    if (med > 0) bpm = Math.round(2500 / med * 10) / 10; // 24 ticks a beat: 60000 / (med * 24)
  }
  const channels = [...ch].sort((a, b) => a - b);
  const r: CapabilityReport = {
    at, seconds, types,
    velocity: { distinct: v.length, min: v[0] ?? 0, max: v[v.length - 1] ?? 0 },
    releaseVelocity, sustain, sostenuto: ccs.has(66), soft: ccs.has(67), modulation: ccs.has(1),
    aftertouch: aft, pitchBend: bend, programChange: pc,
    clock: { seen: clockT.length > 0, bpm }, activeSensing: as, channels, ports, notes: [], skips: [],
  };
  if (!v.length) r.notes.push('No notes arrived. Check the connection and play some.');
  if (v.length && v.length < 8) r.notes.push(`Only ${v.length} different velocities arrived. Play some soft and some hard notes, or this piano has coarse touch steps.`);
  if (channels.length > 1) r.notes.push(`Notes arrived on channels ${channels.join(', ')}. The app treats all of them as you.`);
  if (ports.length > 1) r.notes.push(`${ports.length} inputs sent something: ${ports.join(', ')}.`);
  if (r.releaseVelocity !== 'real') r.skips.push('Release velocity: this piano does not send a real one, so finger-lift speed is not analysed.');
  if (r.sustain === 'none') r.skips.push('Sustain pedal: nothing arrived. Press it during the test, or pedal findings are skipped.');
  else if (r.sustain === 'on-off') r.skips.push('Half-pedalling: the sustain pedal sends on and off only, so depth is not analysed.');
  if (!r.aftertouch) r.skips.push('Aftertouch: not sent, so it is not analysed.');
  if (!r.pitchBend) r.skips.push('Pitch bend: not seen, so it is not analysed.');
  if (!r.sostenuto) r.skips.push('Sostenuto (CC66): not seen.');
  return r;
}

export function capabilityText(r: CapabilityReport): string {
  const types = Object.entries(r.types).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing';
  return [
    `Second Ear · what my piano sends · ${new Date(r.at).toISOString()} · ${r.seconds} s`,
    `Seen: ${types}`,
    `Velocity: ${r.velocity.distinct} different values (${r.velocity.min}-${r.velocity.max})`,
    `Release velocity: ${r.releaseVelocity}`,
    `Sustain pedal: ${r.sustain}`,
    `Sostenuto ${r.sostenuto ? 'yes' : 'no'} · soft pedal ${r.soft ? 'yes' : 'no'} · modulation ${r.modulation ? 'yes' : 'no'}`,
    `Aftertouch ${r.aftertouch ? 'yes' : 'no'} · pitch bend ${r.pitchBend ? 'yes' : 'no'} · program change ${r.programChange ? 'yes' : 'no'}`,
    `Clock: ${r.clock.seen ? `yes${r.clock.bpm ? `, about ${r.clock.bpm} BPM` : ''}` : 'no'} · active sensing ${r.activeSensing ? 'yes' : 'no'}`,
    `Channels: ${r.channels.join(', ') || 'none'} · inputs: ${r.ports.join(', ') || 'none'}`,
    ...r.notes.map((n) => `Note: ${n}`),
    ...r.skips.map((n) => `Skipped: ${n}`),
  ].join('\n');
}

export interface TimingResult {
  at: number;
  n: number;
  bpm: number;
  /** Standard deviation of onset deviations (ms): the jitter floor for this phone and cable. */
  floorMs: number;
  /** Mean deviation (ms, negative = early): the latency of the whole chain, not scatter. */
  biasMs: number;
}

/**
 * 60 s of steady eighths against the click. Each onset goes to its nearest eighth
 * slot; the spread of what is left, with the average offset removed, is the floor.
 * Returns null when there is too little to judge.
 */
export function timingTest(onsetsMs: number[], bpm: number, firstSlotMs: number, at = Date.now()): TimingResult | null {
  const slot = 30000 / bpm;
  const dev = onsetsMs.map((t) => {
    const k = Math.round((t - firstSlotMs) / slot);
    return t - (firstSlotMs + k * slot);
  });
  if (dev.length < 40) return null;
  const mean = dev.reduce((a, b) => a + b, 0) / dev.length;
  const sd = Math.sqrt(dev.reduce((a, b) => a + (b - mean) ** 2, 0) / (dev.length - 1));
  return { at, n: dev.length, bpm, floorMs: Math.round(sd * 10) / 10, biasMs: Math.round(mean * 10) / 10 };
}
