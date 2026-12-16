// Audio input from the L6max (USB Audio Interface > Stereo mix) or any mic.
// [T] Whether Chrome on Android exposes the L6max as a stereo input is untested.
// The Diagnostics screen shows what the browser actually delivered (channel
// count, sample rate, processing flags) so Alex can answer that on the phone.

export interface AudioDevice { id: string; label: string }

export interface Levels {
  /** Per channel, dBFS. One entry for mono, two for stereo. */
  peakDb: number[];
  rmsDb: number[];
}

export interface TrackReport {
  label: string;
  channelCount: number | null;
  sampleRate: number | null;
  echoCancellation: boolean | string | null;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
  contextChannels: number;
}

const toDb = (v: number) => (v > 1e-6 ? 20 * Math.log10(v) : -120);

export class AudioIn {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analysers: AnalyserNode[] = [];
  private buf: Float32Array<ArrayBuffer> = new Float32Array(2048);
  report: TrackReport | null = null;

  get running(): boolean {
    return !!this.stream;
  }

  async devices(): Promise<AudioDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    // Labels are blank until permission has been granted once.
    return all
      .filter((d) => d.kind === 'audioinput')
      .map((d, i) => ({ id: d.deviceId, label: d.label || `Audio input ${i + 1}` }));
  }

  async start(deviceId: string | null): Promise<TrackReport> {
    this.stop();
    const constraints: MediaStreamConstraints = {
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        channelCount: { ideal: 2 },
        sampleRate: { ideal: 48000 },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    };
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    const track = this.stream.getAudioTracks()[0];
    const set = track.getSettings();
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const n = Math.max(1, Math.min(2, src.channelCount));
    const split = this.ctx.createChannelSplitter(n);
    src.connect(split);
    this.analysers = [];
    for (let i = 0; i < n; i++) {
      const a = this.ctx.createAnalyser();
      a.fftSize = 2048;
      split.connect(a, i);
      this.analysers.push(a);
    }
    const report: TrackReport = {
      label: track.label,
      channelCount: set.channelCount ?? null,
      sampleRate: set.sampleRate ?? this.ctx.sampleRate,
      echoCancellation: set.echoCancellation ?? null,
      noiseSuppression: (set as MediaTrackSettings & { noiseSuppression?: boolean }).noiseSuppression ?? null,
      autoGainControl: (set as MediaTrackSettings & { autoGainControl?: boolean }).autoGainControl ?? null,
      contextChannels: src.channelCount,
    };
    this.report = report;
    return report;
  }

  /** Read current levels. Call from requestAnimationFrame. */
  levels(): Levels | null {
    if (!this.analysers.length) return null;
    const peakDb: number[] = [];
    const rmsDb: number[] = [];
    for (const a of this.analysers) {
      a.getFloatTimeDomainData(this.buf);
      let peak = 0;
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) {
        const v = this.buf[i];
        const abs = Math.abs(v);
        if (abs > peak) peak = abs;
        sum += v * v;
      }
      peakDb.push(toDb(peak));
      rmsDb.push(toDb(Math.sqrt(sum / this.buf.length)));
    }
    return { peakDb, rmsDb };
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    void this.ctx?.close();
    this.ctx = null;
    this.analysers = [];
    this.report = null;
  }
}

export const audio = new AudioIn();
