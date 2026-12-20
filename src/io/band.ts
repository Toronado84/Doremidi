// The built-in band: ride, bass and soft keys, synthesised on the phone with
// Web Audio and played through its speaker or headphones. Never MIDI: the
// listen-only rule stands. The grid is shifted by the output latency so the
// beat you hear is the beat you are judged against. [T] Pixel output latency,
// worse on Bluetooth headphones: use a cable or the phone speaker.
import { bandVoicing, bassPcs, type ChordSpec } from '../core/theory.ts';

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

export interface ReplayNote { note: number; at: number; dur: number; vel: number }

class Band {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private live: AudioNode[] = [];
  volume = 0.7;

  /** Must first be called from a tap (browsers start audio only on a gesture). */
  ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.master!.gain.value = this.volume;
    void this.ctx.resume();
    return this.ctx;
  }

  /** Seconds between scheduling a sound and hearing it. */
  /** Tap calibration offset in ms, from Settings (onboarding step 2). [T] */
  extraMs = 0;

  latency(): number {
    const c = this.ctx;
    if (!c) return 0;
    return (c.baseLatency || 0) + ((c as AudioContext & { outputLatency?: number }).outputLatency || 0);
  }

  /** performance.now() at which audio scheduled for context time `t` is heard. */
  heardAt(t: number): number {
    const c = this.ctx!;
    return performance.now() + (t - c.currentTime + this.latency()) * 1000 + this.extraMs;
  }

  get playing() { return this.timer !== 0; }

  /**
   * Loop the changes, one chord per bar, after a one-bar count-in.
   * Returns the performance.now() time when bar 1 (the count-in) is heard,
   * which is the grid start for timing.
   */
  /** Each entry is one bar: a chord, or two chords of two beats each. */
  start(chords: (ChordSpec | ChordSpec[])[], bpm: number, opts: { comp?: boolean; /** Whole beats in each bar of `chords` (default 4; a 7/8 bar rounds to 4). The count-in is always 4. */ lengths?: number[] } = {}): number {
    const c = this.ensure();
    this.stop();
    const beat = 60 / bpm;
    const t0 = c.currentTime + 0.15;
    const gridStart = this.heardAt(t0);
    let nextBeat = 0;
    let prevVoicing: number[] | null = null;
    const bars = chords.map((b) => (Array.isArray(b) ? b : [b]));
    const voicings = bars.map((bar) => bar.map((ch) => (prevVoicing = bandVoicing(ch, prevVoicing))));
    const lens = bars.map((_, i) => Math.max(1, Math.round(opts.lengths?.[i] ?? 4)));
    // Where each beat falls: -1 is the count-in bar; then bar i of the loop, which may be shorter or longer than four beats.
    let barIdx = -1, beatInBar = 0, barLen = 4;
    const tick = () => {
      const horizon = c.currentTime + 0.2;
      while (t0 + nextBeat * beat < horizon) {
        const t = t0 + nextBeat * beat;
        const b = beatInBar;
        if (barIdx < 0) {
          this.click(t, b === 0);
        } else {
          const i = barIdx % bars.length;
          const half = bars[i].length > 1 && b >= barLen / 2 ? 1 : 0;
          const ch = bars[i][half];
          const v = voicings[i][half];
          this.ride(t, b === 0 ? 0.5 : 0.4);
          if (b % 2 === 1) { this.ride(t + beat * 2 / 3, 0.28); this.hat(t); }
          const bp = bassPcs(ch, half === 1);
          if (b === 0) this.bass(bp.beat1, t, beat * 1.9);
          if (b === 2 && barLen >= 4) this.bass(bp.beat3, t, beat * 1.9);
          if (opts.comp !== false) {
            if (b === 0 || (b === Math.ceil(barLen / 2) && half)) this.keys(v, t, beat * 0.9, 0.22);
            if (b === 1 || (b === 3 && half)) this.keys(v, t + beat * 2 / 3, beat * 0.5, 0.16);
          }
        }
        nextBeat++;
        if (++beatInBar >= barLen) { beatInBar = 0; barIdx++; barLen = lens[barIdx % bars.length]; }
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
    return gridStart;
  }

  /** `n` clicks at `bpm`; returns when the first is heard (performance clock). For calibration. */
  clicks(n: number, bpm: number): number {
    const c = this.ensure();
    this.stop();
    const t0 = c.currentTime + 0.3;
    for (let i = 0; i < n; i++) this.click(t0 + (i * 60) / bpm, i % 4 === 0);
    return this.heardAt(t0);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    for (const n of this.live) { try { (n as AudioScheduledSourceNode).stop?.(); } catch { /* already stopped */ } }
    this.live = [];
  }

  /** Replay notes (ms from 0) at a rate (0.5 = half speed), with a soft ride on the beats. */
  replay(notes: ReplayNote[], opts: { rate: number; bpm: number; bars: number; root?: number }): number {
    const c = this.ensure();
    this.stop();
    const t0 = c.currentTime + 0.1;
    const beat = 60 / (opts.bpm * opts.rate);
    for (let b = 0; b < opts.bars * 4; b++) this.ride(t0 + b * beat, b % 4 === 0 ? 0.3 : 0.2);
    if (opts.root !== undefined) {
      this.bass(opts.root, t0, beat * 1.9);
      this.bass((opts.root + 7) % 12, t0 + beat * 2, beat * 1.9);
    }
    for (const n of notes) this.keys([n.note], t0 + n.at / 1000 / opts.rate, Math.max(0.15, n.dur / 1000 / opts.rate), 0.12 + (n.vel / 127) * 0.25);
    const end = Math.max(opts.bars * 4 * beat, ...notes.map((n) => (n.at + n.dur) / 1000 / opts.rate));
    return end * 1000;
  }

  /**
   * Hear a recorded take back (spec M9): every note at its own time, velocity and its
   * sounding length (so the pedal is heard). A piano-like voice, Web Audio only; never MIDI.
   * Returns the length in ms. `from` starts part-way in (ms); `rate` 0.5 is half speed.
   */
  playTake(notes: { note: number; at: number; dur: number; vel: number }[], opts: { rate?: number; from?: number } = {}): number {
    const c = this.ensure();
    this.stop();
    const rate = opts.rate ?? 1, from = opts.from ?? 0;
    const t0 = c.currentTime + 0.08;
    let end = 0;
    for (const n of notes) {
      if (n.at + n.dur < from) continue;
      const at = Math.max(0, n.at - from) / 1000 / rate;
      const dur = Math.max(0.12, (n.at + n.dur - Math.max(n.at, from)) / 1000 / rate);
      this.keys([n.note], t0 + at, Math.min(dur, 12), 0.06 + (n.vel / 127) * 0.3);
      end = Math.max(end, at + dur);
    }
    return end * 1000;
  }

  /** One block chord, for "Listen" and target previews. */
  chord(notes: number[], seconds = 1.4): void {
    const c = this.ensure();
    this.keys(notes, c.currentTime + 0.03, seconds, 0.25);
  }

  // ---------- voices ----------
  private track<T extends AudioScheduledSourceNode>(n: T, stopAt: number): T {
    n.stop(stopAt);
    this.live.push(n);
    n.onended = () => { this.live = this.live.filter((x) => x !== n); };
    return n;
  }

  private env(t: number, peak: number, decay: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.master!);
    return g;
  }

  private ride(t: number, level: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const bp = c.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = 9500;
    bp.gain.value = 8;
    src.connect(hp).connect(bp).connect(this.env(t, level * 0.35, 0.45));
    src.start(t);
    this.track(src, t + 0.5);
  }

  private hat(t: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 9000;
    src.connect(hp).connect(this.env(t, 0.08, 0.05));
    src.start(t);
    this.track(src, t + 0.08);
  }

  private click(t: number, accent: boolean) {
    const o = this.ctx!.createOscillator();
    o.frequency.value = accent ? 1760 : 1320;
    o.connect(this.env(t, 0.25, 0.05));
    o.start(t);
    this.track(o, t + 0.07);
  }

  private bass(pc: number, t: number, dur: number) {
    const c = this.ctx!;
    const n = 36 + ((pc - 0 + 12) % 12); // C2 to B2
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz(n < 40 ? n + 12 : n);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    o.connect(lp).connect(this.env(t, 0.5, Math.min(dur, 1.2)));
    o.start(t);
    this.track(o, t + dur + 0.05);
  }

  /** A soft electric-piano tone: sine plus a quickly fading bell partial. */
  private keys(notes: number[], t: number, dur: number, level: number) {
    const c = this.ctx!;
    for (const n of notes) {
      const f = hz(n);
      const a = c.createOscillator();
      a.frequency.value = f;
      a.connect(this.env(t, level * 0.5, dur + 0.4));
      const b = c.createOscillator();
      b.frequency.value = f * 4;
      b.connect(this.env(t, level * 0.08, 0.25));
      a.start(t);
      b.start(t);
      this.track(a, t + dur + 0.5);
      this.track(b, t + 0.3);
    }
  }
}

export const band = new Band();
