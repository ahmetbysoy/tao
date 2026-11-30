/**
 * TODO-VIS-015 (v2): 5-Room Adaptive Procedural Ambient Soundscape Engine
 * + Automatic -8dB Voice Ducking (voiceBus) + Zero-Battery Visibility Suspend.
 * - Zero audio file downloads (100% Web Audio API synthesis).
 * - Deterministic Mulberry32 PRNG for buffers & cadence.
 * - Default OFF until explicitly enabled by the user; persisted in localStorage.
 */

import type { NavTab } from "../components/BottomNav";
import { voiceBus } from "./voiceBus";

const STORAGE_ENABLED_KEY = "tao_ambient_audio_on_v1";
const STORAGE_VOLUME_KEY = "tao_ambient_audio_vol_v1";

export const AMBIENT_CROSSFADE_MS = 600;
export const AMBIENT_CROSSFADE_TAU_S = AMBIENT_CROSSFADE_MS / 3000; // 0.20s -> ~95% in 600ms
export const DUCK_GAIN_RATIO = 0.4; // 20*log10(0.4) = -7.96 dB (~ -8dB)
export const DUCK_ATTACK_MS = 180;
export const DUCK_ATTACK_TAU_S = DUCK_ATTACK_MS / 3000; // 0.06s -> ~95% in 180ms
export const DUCK_RELEASE_MS = 450;
export const DUCK_RELEASE_TAU_S = DUCK_RELEASE_MS / 3000; // 0.15s -> ~95% in 450ms
const MASTER_GAIN_SCALE = 0.35;

export interface RoomAmbientProfile {
  id: NavTab;
  roomCode: string;
  labelTr: string;
  descriptionTr: string;
  accentHex: string;
  noiseFilterType: BiquadFilterType;
  noiseFreqHz: number;
  noiseQ: number;
  noiseGain: number;
  droneFreqHz: number;
  droneFilterHz: number;
  droneSineGain: number;
  droneTriGain: number;
  pulseRateHz: number;
  pulseDepth: number;
  /** 5-band normalized spectral signature [sub, low, mid, hiMid, air] for meter readout. */
  bandSignature: readonly [number, number, number, number, number];
}

export const ROOM_AMBIENT_PROFILES: Record<NavTab, RoomAmbientProfile> = {
  market: {
    id: "market",
    roomCode: "ODA 01",
    labelTr: "Sunucu Odası & Veri Akışı",
    descriptionTr: "Düşük kontrollü sunucu uğultusu + uzaktan veri tıkırtısı",
    accentHex: "#38bdf8",
    noiseFilterType: "bandpass",
    noiseFreqHz: 620,
    noiseQ: 1.4,
    noiseGain: 0.24,
    droneFreqHz: 60,
    droneFilterHz: 112,
    droneSineGain: 0.12,
    droneTriGain: 0.015,
    pulseRateHz: 0.4,
    pulseDepth: 0,
    bandSignature: [0.58, 0.44, 0.34, 0.52, 0.26],
  },
  traders: {
    id: "traders",
    roomCode: "ODA 02",
    labelTr: "İstanbul Yağmuru & Çay Ocağı",
    descriptionTr: "Gece yağmuru + sıcak alt uğultu + çay bardağı & tavla tıkırtısı",
    accentHex: "#f59e0b",
    noiseFilterType: "bandpass",
    noiseFreqHz: 1350,
    noiseQ: 0.65,
    noiseGain: 0.55,
    droneFreqHz: 74,
    droneFilterHz: 140,
    droneSineGain: 0.02,
    droneTriGain: 0.09,
    pulseRateHz: 0.5,
    pulseDepth: 0,
    bandSignature: [0.46, 0.72, 0.84, 0.68, 0.52],
  },
  fitil: {
    id: "fitil",
    roomCode: "ODA 03",
    labelTr: "Arena Gerilim Nabzı & Kıvılcım",
    descriptionTr: "Düşük arena bas nabzı + aktif 10sn turda kıvılcım cızırtısı",
    accentHex: "#fb7185",
    noiseFilterType: "bandpass",
    noiseFreqHz: 2450,
    noiseQ: 1.15,
    noiseGain: 0.18,
    droneFreqHz: 48,
    droneFilterHz: 96,
    droneSineGain: 0.04,
    droneTriGain: 0.17,
    pulseRateHz: 1.25,
    pulseDepth: 0.055,
    bandSignature: [0.92, 0.76, 0.42, 0.56, 0.48],
  },
  debts: {
    id: "debts",
    roomCode: "ODA 04",
    labelTr: "Ahşap Kasa Yankısı & Duvar Saati",
    descriptionTr: "Derin kasa akustiği + dakik mekanik duvar saati tıkırtısı",
    accentHex: "#eab308",
    noiseFilterType: "bandpass",
    noiseFreqHz: 360,
    noiseQ: 0.9,
    noiseGain: 0.2,
    droneFreqHz: 55,
    droneFilterHz: 95,
    droneSineGain: 0.13,
    droneTriGain: 0.02,
    pulseRateHz: 0.5,
    pulseDepth: 0,
    bandSignature: [0.7, 0.58, 0.64, 0.34, 0.2],
  },
  replay: {
    id: "replay",
    roomCode: "ODA 05",
    labelTr: "Analog Teyp & Projektör Alt Tonu",
    descriptionTr: "Yumuşak analog teyp hışırtısı + 16mm projektör motoru",
    accentHex: "#38bdf8",
    noiseFilterType: "bandpass",
    noiseFreqHz: 3200,
    noiseQ: 0.48,
    noiseGain: 0.16,
    droneFreqHz: 98,
    droneFilterHz: 155,
    droneSineGain: 0.08,
    droneTriGain: 0.015,
    pulseRateHz: 0.6,
    pulseDepth: 0,
    bandSignature: [0.34, 0.42, 0.54, 0.72, 0.86],
  },
};

export const AMBIENT_ROOM_ORDER: readonly NavTab[] = [
  "market",
  "traders",
  "fitil",
  "debts",
  "replay",
];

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

function playEnvTone(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  f0: number,
  f1: number,
  peak: number,
  attack: number,
  decay: number,
  delay = 0
): void {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + decay);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(t0);
  osc.stop(t0 + decay + 0.015);
}

interface AmbientGraph {
  roomBus: GainNode;
  duckGain: GainNode;
  masterGain: GainNode;
  analyser: AnalyserNode;
  freqBins: Uint8Array<ArrayBuffer>;
  rainSource: AudioBufferSourceNode;
  noiseFilter: BiquadFilterNode;
  noiseGain: GainNode;
  droneSineOsc: OscillatorNode;
  droneTriOsc: OscillatorNode;
  droneSineGain: GainNode;
  droneTriGain: GainNode;
  droneFilter: BiquadFilterNode;
  pulseLfo: OscillatorNode;
  pulseDepthGain: GainNode;
  sparkBuffer: AudioBuffer;
}

export interface AmbientTelemetrySnapshot {
  enabled: boolean;
  volume: number;
  room: NavTab;
  ducked: boolean;
  duckTargetGain: number;
  fitilActive: boolean;
  suspendedByHidden: boolean;
  contextState: AudioContextState | "uninitialized";
  crossfadeMs: number;
}

class KahvehaneAmbientEngine {
  private ctx: AudioContext | null = null;
  private g: AmbientGraph | null = null;
  private accentTimer: number | null = null;
  private enabled = false;
  private volume = 0.28;
  private currentRoom: NavTab = "market";
  private ducked = false;
  private fitilActive = false;
  private suspendedByHidden = false;
  private accentStep = 0;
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

    voiceBus.subscribe((voiceState) => this.setVoiceDucking(voiceState.speaking));

    if (typeof document !== "undefined") {
      this.suspendedByHidden = Boolean(document.hidden);
      document.addEventListener("visibilitychange", () =>
        this.syncVisibility(Boolean(document.hidden))
      );
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  public getRoom(): NavTab {
    return this.currentRoom;
  }

  public getRoomProfile(room: NavTab = this.currentRoom): RoomAmbientProfile {
    return ROOM_AMBIENT_PROFILES[room] ?? ROOM_AMBIENT_PROFILES.market;
  }

  public isDucked(): boolean {
    return this.ducked;
  }

  public getDuckTargetGain(): number {
    return this.ducked ? DUCK_GAIN_RATIO : 1;
  }

  public isFitilActive(): boolean {
    return this.fitilActive;
  }

  public isSuspendedByHidden(): boolean {
    return this.suspendedByHidden;
  }

  public getTelemetrySnapshot(): AmbientTelemetrySnapshot {
    return {
      enabled: this.enabled,
      volume: this.volume,
      room: this.currentRoom,
      ducked: this.ducked,
      duckTargetGain: this.getDuckTargetGain(),
      fitilActive: this.fitilActive,
      suspendedByHidden: this.suspendedByHidden,
      contextState: this.ctx ? this.ctx.state : "uninitialized",
      crossfadeMs: AMBIENT_CROSSFADE_MS,
    };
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
      if (typeof document !== "undefined" && document.hidden) {
        this.suspendedByHidden = true;
      } else {
        this.suspendedByHidden = false;
        this.start();
      }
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
    if (this.g && this.ctx) {
      this.g.masterGain.gain.setTargetAtTime(
        this.volume * MASTER_GAIN_SCALE,
        this.ctx.currentTime,
        0.08
      );
    }
    this.notify();
  }

  public setRoom(room: NavTab): void {
    const resolved: NavTab = ROOM_AMBIENT_PROFILES[room] ? room : "market";
    if (resolved === this.currentRoom) return;
    this.currentRoom = resolved;
    this.applyRoomProfile(AMBIENT_CROSSFADE_TAU_S);
    this.notify();
  }

  public setFitilActive(active: boolean): void {
    if (this.fitilActive === active) return;
    this.fitilActive = active;
    if (this.currentRoom === "fitil") this.applyRoomProfile(0.12);
    this.notify();
  }

  public setVoiceDucking(speaking: boolean): void {
    if (this.ducked === speaking) return;
    this.ducked = speaking;
    if (this.g && this.ctx) {
      this.g.duckGain.gain.setTargetAtTime(
        speaking ? DUCK_GAIN_RATIO : 1,
        this.ctx.currentTime,
        speaking ? DUCK_ATTACK_TAU_S : DUCK_RELEASE_TAU_S
      );
    }
    this.notify();
  }

  public syncVisibility(hidden: boolean): void {
    this.suspendedByHidden = hidden;
    if (hidden) {
      this.stopAccentScheduler();
      if (this.ctx && this.ctx.state !== "closed") {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.enabled) {
      if (!this.g) {
        this.start();
      } else {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        this.startAccentScheduler();
      }
    }
    this.notify();
  }

  public resumeIfEnabled(): void {
    if (!this.enabled) return;
    if (typeof document !== "undefined" && document.hidden) {
      this.suspendedByHidden = true;
      return;
    }
    if (!this.g) {
      this.start();
    } else if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  public getAcousticLevels(nowMs = Date.now()): [number, number, number, number, number] {
    if (!this.enabled || this.suspendedByHidden) return [0.08, 0.08, 0.08, 0.08, 0.08];

    const volScale = 0.42 + 0.58 * Math.pow(Math.max(0.05, this.volume), 0.55);
    const duckFactor = this.getDuckTargetGain();
    const g = this.g;
    if (g && this.ctx && this.ctx.state === "running") {
      g.analyser.getByteFrequencyData(g.freqBins);
      const binCount = g.freqBins.length;
      if (binCount >= 5) {
        let energySum = 0;
        const span = Math.max(1, Math.floor(binCount / 5));
        const bands: number[] = [];
        for (let b = 0; b < 5; b++) {
          let acc = 0;
          const start = b * span;
          const end = b === 4 ? binCount : start + span;
          for (let i = start; i < end; i++) acc += g.freqBins[i] ?? 0;
          const avg = acc / Math.max(1, end - start) / 255;
          energySum += avg;
          bands.push(Math.max(0.08, Math.min(1, Number((avg * 2.1 * volScale * duckFactor).toFixed(3)))));
        }
        if (energySum > 0.05) {
          return [bands[0], bands[1], bands[2], bands[3], bands[4]];
        }
      }
    }

    const profile = this.getRoomProfile();
    const fitilBoost = this.currentRoom === "fitil" && this.fitilActive ? 1.22 : 1;
    const t = nowMs / 1000;
    const out = profile.bandSignature.map((base, idx) => {
      const wave =
        0.82 +
        0.18 *
          Math.sin(t * (1.7 + idx * 0.65 + (this.currentRoom === "fitil" ? 1.2 : 0)) + idx * 1.3);
      return Math.max(0.08, Math.min(1, Number((base * volScale * duckFactor * fitilBoost * wave).toFixed(3))));
    });
    return [out[0], out[1], out[2], out[3], out[4]];
  }

  private applyRoomProfile(tau: number): void {
    const g = this.g;
    if (!this.ctx || !g) return;
    const now = this.ctx.currentTime;
    const p = this.getRoomProfile();
    const fb = this.currentRoom === "fitil" && this.fitilActive;

    if (g.noiseFilter.type !== p.noiseFilterType) g.noiseFilter.type = p.noiseFilterType;
    g.noiseFilter.frequency.setTargetAtTime(fb ? p.noiseFreqHz + 650 : p.noiseFreqHz, now, tau);
    g.noiseFilter.Q.setTargetAtTime(p.noiseQ, now, tau);
    g.noiseGain.gain.setTargetAtTime(fb ? Math.min(0.45, p.noiseGain + 0.16) : p.noiseGain, now, tau);

    g.droneSineOsc.frequency.setTargetAtTime(p.droneFreqHz, now, tau);
    g.droneTriOsc.frequency.setTargetAtTime(p.droneFreqHz, now, tau);
    g.droneSineGain.gain.setTargetAtTime(p.droneSineGain, now, tau);
    g.droneTriGain.gain.setTargetAtTime(fb ? p.droneTriGain * 1.2 : p.droneTriGain, now, tau);
    g.droneFilter.frequency.setTargetAtTime(fb ? p.droneFilterHz + 24 : p.droneFilterHz, now, tau);

    g.pulseLfo.frequency.setTargetAtTime(fb ? 2.6 : p.pulseRateHz, now, tau);
    g.pulseDepthGain.gain.setTargetAtTime(fb ? 0.085 : p.pulseDepth, now, tau);
  }

  private start(): void {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === "suspended" && !this.suspendedByHidden) {
      this.ctx.resume().catch(() => {});
    }
    if (this.g) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const p = this.getRoomProfile();

    const roomBus = ctx.createGain();
    roomBus.gain.setValueAtTime(1, now);
    const duckGain = ctx.createGain();
    duckGain.gain.setValueAtTime(this.ducked ? DUCK_GAIN_RATIO : 1, now);
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, this.volume * MASTER_GAIN_SCALE),
      now + 0.6
    );
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.78;

    roomBus.connect(duckGain);
    roomBus.connect(analyser);
    duckGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    // 1. Deterministic 3-second looping pink-filtered texture buffer
    const sr = ctx.sampleRate;
    const len = sr * 3;
    const buffer = ctx.createBuffer(1, len, sr);
    const ch = buffer.getChannelData(0);
    const rng = mulberry32(20261127);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = rng() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const edge = i < 512 ? i / 512 : i > len - 512 ? (len - i) / 512 : 1;
      ch[i] = (b0 + b1 + b2 + white * 0.06) * 0.35 * edge;
    }

    const sparkLen = Math.max(1024, Math.floor(sr * 0.14));
    const sparkBuffer = ctx.createBuffer(1, sparkLen, sr);
    const sparkCh = sparkBuffer.getChannelData(0);
    const sparkRng = mulberry32(20261130);
    for (let i = 0; i < sparkLen; i++) {
      sparkCh[i] = (sparkRng() * 2 - 1) * Math.pow(1 - i / sparkLen, 1.8);
    }

    const rainSource = ctx.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = p.noiseFilterType;
    noiseFilter.frequency.setValueAtTime(p.noiseFreqHz, now);
    noiseFilter.Q.setValueAtTime(p.noiseQ, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(p.noiseGain, now);
    rainSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(roomBus);
    rainSource.start();

    // 2. Clickless dual-waveform drone bed + Fitil bass pulse LFO
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.setValueAtTime(p.droneFilterHz, now);
    const droneBus = ctx.createGain();
    droneBus.gain.setValueAtTime(1, now);

    const droneSineOsc = ctx.createOscillator();
    droneSineOsc.type = "sine";
    droneSineOsc.frequency.setValueAtTime(p.droneFreqHz, now);
    const droneSineGain = ctx.createGain();
    droneSineGain.gain.setValueAtTime(p.droneSineGain, now);

    const droneTriOsc = ctx.createOscillator();
    droneTriOsc.type = "triangle";
    droneTriOsc.frequency.setValueAtTime(p.droneFreqHz, now);
    const droneTriGain = ctx.createGain();
    droneTriGain.gain.setValueAtTime(p.droneTriGain, now);

    droneSineOsc.connect(droneSineGain);
    droneTriOsc.connect(droneTriGain);
    droneSineGain.connect(droneFilter);
    droneTriGain.connect(droneFilter);
    droneFilter.connect(droneBus);
    droneBus.connect(roomBus);

    const pulseLfo = ctx.createOscillator();
    pulseLfo.type = "sine";
    pulseLfo.frequency.setValueAtTime(p.pulseRateHz, now);
    const pulseDepthGain = ctx.createGain();
    pulseDepthGain.gain.setValueAtTime(p.pulseDepth, now);
    pulseLfo.connect(pulseDepthGain);
    pulseDepthGain.connect(droneBus.gain);

    droneSineOsc.start();
    droneTriOsc.start();
    pulseLfo.start();

    this.g = {
      roomBus,
      duckGain,
      masterGain,
      analyser,
      freqBins: new Uint8Array(analyser.frequencyBinCount),
      rainSource,
      noiseFilter,
      noiseGain,
      droneSineOsc,
      droneTriOsc,
      droneSineGain,
      droneTriGain,
      droneFilter,
      pulseLfo,
      pulseDepthGain,
      sparkBuffer,
    };

    this.applyRoomProfile(0.05);
    this.startAccentScheduler();
  }

  private startAccentScheduler(): void {
    this.stopAccentScheduler();
    if (typeof window === "undefined" || this.suspendedByHidden) return;
    this.accentTimer = window.setInterval(() => {
      if (!this.enabled || this.suspendedByHidden || !this.ctx || !this.g) return;
      this.accentStep = (this.accentStep + 1) % 24;
      const bus = this.g.roomBus;
      switch (this.currentRoom) {
        case "market":
          if (this.accentStep % 3 === 0) {
            const f = this.accentStep % 2 === 0 ? 1920 : 2280;
            playEnvTone(this.ctx, bus, "sine", f, f, 0.018, 0.004, 0.032);
          }
          break;
        case "traders":
          if (this.accentStep % 3 === 0) {
            this.clinkStep = (this.clinkStep + 1) % 6;
            if (this.clinkStep === 0 || this.clinkStep === 4) this.triggerTeaGlassClink();
          }
          if (this.accentStep % 9 === 2) {
            playEnvTone(this.ctx, bus, "triangle", 780, 405, 0.036, 0.004, 0.042, 0);
            playEnvTone(this.ctx, bus, "triangle", 940, 488, 0.036, 0.004, 0.042, 0.065);
          }
          break;
        case "fitil":
          if (this.fitilActive || this.accentStep % 4 === 0) {
            this.triggerFitilSpark(this.fitilActive);
          }
          break;
        case "debts": {
          const tick = this.accentStep % 2 === 0;
          playEnvTone(this.ctx, bus, "triangle", tick ? 1520 : 1180, tick ? 620 : 480, 0.045, 0.003, 0.032);
          break;
        }
        case "replay":
          if (this.accentStep % 3 === 0) {
            playEnvTone(this.ctx, bus, "sine", 420, 190, 0.02, 0.004, 0.03);
          }
          break;
      }
    }, 1000);
  }

  private stopAccentScheduler(): void {
    if (this.accentTimer !== null) {
      window.clearInterval(this.accentTimer);
      this.accentTimer = null;
    }
  }

  private triggerTeaGlassClink(): void {
    if (!this.ctx || !this.g) return;
    const freqs = this.clinkStep === 0 ? [2860, 4190] : [3120, 4480];
    freqs.forEach((f, idx) => {
      if (this.ctx && this.g) {
        playEnvTone(this.ctx, this.g.roomBus, "sine", f, f, 0.055, 0.008, 0.16, idx * 0.012);
      }
    });
  }

  private triggerFitilSpark(activeRound: boolean): void {
    if (!this.ctx || !this.g) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.g.sparkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(activeRound ? 3900 : 2500, now);
    bp.Q.setValueAtTime(2.1, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(activeRound ? 0.11 : 0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (activeRound ? 0.12 : 0.07));
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.g.roomBus);
    src.start(now);
    src.stop(now + 0.13);
  }

  public stop(): void {
    this.stopAccentScheduler();
    const g = this.g;
    if (g) {
      for (const n of [g.rainSource, g.droneSineOsc, g.droneTriOsc, g.pulseLfo]) {
        try {
          n.stop();
        } catch {
          // ignore
        }
      }
      g.roomBus.disconnect();
      g.duckGain.disconnect();
      g.masterGain.disconnect();
      g.analyser.disconnect();
      this.g = null;
    }
    if (this.ctx && this.ctx.state === "running") {
      this.ctx.suspend().catch(() => {});
    }
  }
}

export const ambientAudio = new KahvehaneAmbientEngine();
