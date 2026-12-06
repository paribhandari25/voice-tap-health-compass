// Browser-only microphone analysis. Import only from event handlers / effects.

export interface VoiceFeatures {
  pitch_hz: number | null;
  pitch_variability: number | null;
  loudness_db: number | null;
  pause_pct: number;
  speaking_pace: number | null;
  duration_sec: number;
}

function detectPitch(buf: Float32Array, sampleRate: number): number | null {
  const minLag = Math.floor(sampleRate / 400);
  const maxLag = Math.floor(sampleRate / 70);
  let best = -1;
  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < buf.length; i++) sum += (buf[i] ?? 0) * (buf[i + lag] ?? 0);
    if (sum > best) { best = sum; bestLag = lag; }
  }
  let energy = 0;
  for (const x of buf) energy += x * x;
  if (bestLag < 0 || energy === 0 || best / energy < 0.3) return null;
  return sampleRate / bestLag;
}

export class VoiceRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private frames: { rms: number; pitch: number | null }[] = [];
  private started = 0;
  level = 0;
  private mr: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  /** Resolves after stop() with the in-memory recording for playback only (never uploaded). */
  audio: Promise<Blob | null> = Promise.resolve(null);

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    try {
      this.mr = new MediaRecorder(this.stream);
      this.chunks = [];
      this.mr.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
      this.mr.start();
    } catch { this.mr = null; }
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    src.connect(this.analyser);
    this.frames = [];
    this.started = performance.now();
    const buf = new Float32Array(this.analyser.fftSize);
    this.timer = setInterval(() => {
      if (!this.analyser || !this.ctx) return;
      this.analyser.getFloatTimeDomainData(buf);
      let s = 0;
      for (const x of buf) s += x * x;
      const rms = Math.sqrt(s / buf.length);
      this.level = Math.min(1, rms * 12);
      this.frames.push({ rms, pitch: rms > 0.01 ? detectPitch(buf, this.ctx.sampleRate) : null });
    }, 50);
  }

  stop(wordCount: number): VoiceFeatures {
    if (this.timer) clearInterval(this.timer);
    const mr = this.mr;
    this.audio = new Promise((res) => {
      if (!mr || mr.state === "inactive") return res(null);
      mr.onstop = () => res(this.chunks.length ? new Blob(this.chunks, { type: mr.mimeType }) : null);
      mr.stop();
    });
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    const duration = (performance.now() - this.started) / 1000;
    const sorted = this.frames.map((f) => f.rms).sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
    const threshold = Math.max(0.008, floor * 3);
    const voiced = this.frames.filter((f) => f.rms > threshold);
    const pitches = voiced.map((f) => f.pitch).filter((p): p is number => p !== null);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const pitch = pitches.length ? mean(pitches) : null;
    const sd = pitches.length > 1 && pitch !== null ? Math.sqrt(mean(pitches.map((p) => (p - pitch) ** 2))) : null;
    const loud = voiced.length ? 20 * Math.log10(mean(voiced.map((f) => f.rms))) + 100 : null;
    const pause = this.frames.length ? (1 - voiced.length / this.frames.length) * 100 : 100;
    const minutes = duration / 60;
    return {
      pitch_hz: pitch,
      pitch_variability: sd,
      loudness_db: loud,
      pause_pct: pause,
      speaking_pace: minutes > 0.05 && voiced.length > 0 ? wordCount / minutes : null,
      duration_sec: duration,
    };
  }

  cancel() {
    if (this.timer) clearInterval(this.timer);
    if (this.mr && this.mr.state !== "inactive") this.mr.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
  }
}
