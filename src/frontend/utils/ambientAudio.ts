/**
 * Wave 5B: Procedural Rainy Istanbul Night & Kahvehane Tea-Glass Ambient Soundscape Engine.
 * - Zero audio file downloads (100% Web Audio API synthesis).
 * - Zero Math.random() (uses deterministic Mulberry32 PRNG for rain noise buffer).
 * - Default OFF until explicitly enabled by the user in AI Voice Studio; persisted in localStorage.
 */

const STORAGE_ENABLED_KEY = "tao_ambient_audio_on_v1";
const STORAGE_VOLUME_KEY = "tao_ambient_audio_vol_v1";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class KahvehaneAmbientEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private clinkTimer: number | null = null;
  private enabled = false;
  private volume = 0.28;
  private clinkStep = 0;
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== "undefined") {
      try {
        this.enabled = window.localStorage.getItem(STORAGE_ENABLED_KEY) === "1";
        const storedVol = window.localStorage.getItem(STORAGE_VOLUME_KEY);
        if (storedVol !== null) {
          const rawVol = Number(storedVol);
          if (Number.isFinite(rawVol) && rawVol >= 0.05 && rawVol <= 1) {
            this.volume = rawVol;
          }
        }
      } catch {
        // ignore storage restrictions
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    try {
      window.localStorage.setItem(STORAGE_ENABLED_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
    if (next) {
      this.start();
    } else {
      this.stop();
    }
    this.notify();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      window.localStorage.setItem(STORAGE_VOLUME_KEY, String(this.volume));
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.35, this.ctx.currentTime, 0.08);
    }
    this.notify();
  }

  /** Safe to call on first user gesture if user previously enabled ambient sound. */
  public resumeIfEnabled(): void {
    if (this.enabled && !this.rainSource) {
      this.start();
    }
  }

  private start(): void {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this.rainSource) return;

    const ctx = this.ctx;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(
      Math.max(0.001, this.volume * 0.35),
      ctx.currentTime + 0.6
    );
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Deterministic 3-second looping pink-filtered Istanbul night rain texture
    const sampleRate = ctx.sampleRate;
    const bufferLen = sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferLen, sampleRate);
    const channel = buffer.getChannelData(0);
    const rng = mulberry32(20261127);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = rng() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      // Smooth loop edge fade over first/last 512 samples
      const edge =
        i < 512 ? i / 512 : i > bufferLen - 512 ? (bufferLen - i) / 512 : 1;
      channel[i] = (b0 + b1 + b2 + white * 0.06) * 0.35 * edge;
    }

    const rain = ctx.createBufferSource();
    rain.buffer = buffer;
    rain.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 1350;
    bandpass.Q.value = 0.65;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.55;

    rain.connect(bandpass);
    bandpass.connect(rainGain);
    rainGain.connect(master);
    rain.start();
    this.rainSource = rain;

    // 2. Subtle warm Istanbul street hum (74 Hz low-pass triangle)
    const drone = ctx.createOscillator();
    drone.type = "triangle";
    drone.frequency.value = 74;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 140;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.09;
    drone.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(master);
    drone.start();
    this.droneOsc = drone;

    // 3. Occasional subtle porcelain tea-glass clink resonance (deterministic cadence)
    this.clinkTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain) return;
      this.clinkStep = (this.clinkStep + 1) % 6;
      if (this.clinkStep !== 0 && this.clinkStep !== 4) return;
      this.triggerTeaGlassClink();
    }, 3400);
  }

  private triggerTeaGlassClink(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = this.clinkStep === 0 ? [2860, 4190] : [3120, 4480];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + idx * 0.012);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.012);
      gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.012 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.012 + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.012);
      osc.stop(now + idx * 0.012 + 0.18);
    });
  }

  public stop(): void {
    if (this.clinkTimer !== null) {
      window.clearInterval(this.clinkTimer);
      this.clinkTimer = null;
    }
    try {
      this.rainSource?.stop();
    } catch {
      // ignore
    }
    try {
      this.droneOsc?.stop();
    } catch {
      // ignore
    }
    this.rainSource = null;
    this.droneOsc = null;
    this.masterGain?.disconnect();
    this.masterGain = null;
  }
}

export const ambientAudio = new KahvehaneAmbientEngine();
