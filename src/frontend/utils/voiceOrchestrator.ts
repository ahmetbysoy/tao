import { MouthState, preloadLipSyncFrames } from "./avatars";
import {
  SPEAKER_GENDERS,
  TraderVoiceId,
  VoiceGender,
} from "./streetDialogue";
import { dynamicEdgeTtsAdapter, DynamicTtsAlignment } from "./ttsAdapters";
import { findStaticAiClip, VoiceEventKind } from "./voiceManifest";
import { voiceBus, VoiceSourceKind } from "./voiceBus";

export type VoicePriority = 0 | 1 | 2; // 0 = CRITICAL, 1 = ACTION, 2 = AMBIENT
export type VoiceVerbosity = "critical" | "balanced" | "full";

export interface VoiceRequest {
  speaker: TraderVoiceId;
  text: string;
  eventKind?: VoiceEventKind | "custom";
  priority?: VoicePriority;
  seedNumber?: number;
  pitch?: number;
  rate?: number;
  forceBypassCooldown?: boolean;
  preferredStaticUrl?: string;
}

export interface TtsAdapterResult {
  handled: boolean;
  source: VoiceSourceKind;
}

const STORAGE_VOL_KEY = "tao_voice_volume";
const STORAGE_VERBOSITY_KEY = "tao_voice_verbosity";
const MAX_BUFFER_CACHE = 30; // Strict LRU RAM cap (~15MB max decoded PCM)

const FALLBACK_VOICE_PROFILES: Record<TraderVoiceId, { pitch: number; rate: number }> = {
  selo: { pitch: 1.08, rate: 1.15 },
  kemal: { pitch: 0.74, rate: 0.86 },
  mehmet: { pitch: 0.96, rate: 1.08 },
  nuri: { pitch: 0.88, rate: 0.95 },
  sevil: { pitch: 1.24, rate: 0.95 },
  tefeci: { pitch: 0.72, rate: 0.96 },
};

/** Subtle Web Audio detune (cents) giving free single-voice dynamic Turkish MP3s 6 distinct character timbres. */
const FREE_DYNAMIC_DETUNE_CENTS: Record<TraderVoiceId, number> = {
  tefeci: -165,
  kemal: -125,
  nuri: -55,
  mehmet: -20,
  selo: 65,
  sevil: 0,
};

const FEMININE_HINTS = ["yelda", "emel", "seda", "filiz", "ayse", "zeynep", "female", "kadın"];
const MASCULINE_HINTS = ["cem", "ahmet", "tolga", "murat", "mehmet", "male", "erkek"];

function pickFallbackTurkishVoice(gender: VoiceGender): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  const trVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("tr"));
  if (trVoices.length === 0) return null;
  const hints = gender === "feminine" ? FEMININE_HINTS : MASCULINE_HINTS;
  const matched = trVoices.find((v) =>
    hints.some((h) => v.name.toLowerCase().includes(h))
  );
  if (matched) return matched;
  if (trVoices.length >= 2) return gender === "feminine" ? trVoices[0] : trVoices[1];
  return trVoices[0];
}

/**
 * FAZ D2: 3-Tier Provider-Agnostic Voice Orchestrator
 *   Tier 0: Static Pre-Generated AI Voice Bank (/audio/voices/*.mp3) + Web Audio AnalyserNode lip-sync
 *   Tier 1: Optional Dynamic Edge TTS Proxy (VITE_TTS_ENDPOINT, SHA-256 cached)
 *   Tier 2: Graceful Browser Web Speech Fallback (offline / uncached dynamic text)
 */
class VoiceOrchestratorEngine {
  private unlocked = false;
  private enabled = true;
  private volume = 0.92;
  private verbosity: VoiceVerbosity = "balanced";

  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private ampRafId = 0;
  private ampVisCleanup: (() => void) | null = null;
  private fallbackTimerId: number | null = null;

  private bufferCache = new Map<string, AudioBuffer>(); // Insertion-order LRU
  private queue: VoiceRequest[] = [];
  private activePriority: VoicePriority | null = null;
  private isPlaying = false;
  private isProcessing = false;
  private resolveActivePlay: ((ok: boolean) => void) | null = null;

  private lastGlobalSpeakMs = 0;
  private lastByText = new Map<string, number>();
  private lastByKind = new Map<string, number>();

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const rawVol = window.localStorage.getItem(STORAGE_VOL_KEY);
        if (rawVol !== null && rawVol.trim() !== "") {
          const savedVol = Number(rawVol);
          if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
            this.volume = savedVol;
          }
        }
        const savedVerb = window.localStorage.getItem(STORAGE_VERBOSITY_KEY);
        if (savedVerb === "critical" || savedVerb === "balanced" || savedVerb === "full") {
          this.verbosity = savedVerb;
        }
      } catch {
        // Ignore storage errors
      }
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.activePriority === 2) {
          this.stopCurrent();
        }
      });
    }
  }

  private ensureAudioCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.audioCtx = new Ctor();
      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = this.volume;
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.65;
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  unlock(): boolean {
    this.unlocked = true;
    const ctx = this.ensureAudioCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
    return true;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.gainNode) {
      this.gainNode.gain.value = this.volume;
    }
    try {
      window.localStorage.setItem(STORAGE_VOL_KEY, String(this.volume));
    } catch {
      // Ignore
    }
  }

  getVerbosity(): VoiceVerbosity {
    return this.verbosity;
  }

  setVerbosity(v: VoiceVerbosity): void {
    this.verbosity = v;
    try {
      window.localStorage.setItem(STORAGE_VERBOSITY_KEY, v);
    } catch {
      // Ignore
    }
  }

  private stopAnalyserLoop(): void {
    if (this.ampRafId) {
      window.cancelAnimationFrame(this.ampRafId);
      this.ampRafId = 0;
    }
    if (this.ampVisCleanup) {
      this.ampVisCleanup();
      this.ampVisCleanup = null;
    }
  }

  stopCurrent(): void {
    this.stopAnalyserLoop();
    if (this.fallbackTimerId !== null) {
      window.clearInterval(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.isPlaying = false;
    this.activePriority = null;
    if (this.resolveActivePlay) {
      const resolve = this.resolveActivePlay;
      this.resolveActivePlay = null;
      resolve(true);
    }
    voiceBus.reset();
  }

  stopAll(): void {
    this.queue = [];
    this.stopCurrent();
  }

  enqueue(req: VoiceRequest): void {
    if (!this.enabled || !this.unlocked) return;
    const trimmed = req.text.trim();
    if (!trimmed) return;

    const priority: VoicePriority = req.priority ?? 1;

    // Verbosity filter (manual previews bypass via forceBypassCooldown)
    if (!req.forceBypassCooldown) {
      if (this.verbosity === "critical" && priority > 0) return;
      if (this.verbosity === "balanced" && priority === 2 && this.isPlaying) return;

      const now = Date.now();
      const lastTextMs = this.lastByText.get(trimmed) ?? 0;
      if (now - lastTextMs < 45_000) return;

      const kindKey = `${req.speaker}:${req.eventKind ?? "custom"}`;
      const lastKindMs = this.lastByKind.get(kindKey) ?? 0;
      if (priority > 0 && now - lastKindMs < 12_000) return;

      if (priority === 2 && now - this.lastGlobalSpeakMs < 6_000) return;
    }

    const normalized: VoiceRequest = { ...req, text: trimmed, priority };

    // Priority interruption policy
    if (this.isPlaying && this.activePriority !== null) {
      if (priority === 0 && this.activePriority > 0) {
        // Critical interrupts ambient/action immediately
        this.stopCurrent();
        this.queue.unshift(normalized);
      } else if (priority === 2) {
        // Ambient never queues behind active speech
        return;
      } else {
        // Cap pending queue to 2 items to prevent stale backlog
        if (this.queue.length >= 2) this.queue.shift();
        this.queue.push(normalized);
        voiceBus.setState({ queueLength: this.queue.length });
        return;
      }
    } else {
      this.queue.push(normalized);
    }

    void this.processNext();
  }

  private async loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached) {
      // Refresh LRU recency
      this.bufferCache.delete(url);
      this.bufferCache.set(url, cached);
      return cached;
    }
    const ctx = this.ensureAudioCtx();
    if (!ctx) return null;
    try {
      const res = await fetch(url, { cache: "force-cache" });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      if (this.bufferCache.size >= MAX_BUFFER_CACHE) {
        const oldestKey = this.bufferCache.keys().next().value;
        if (oldestKey) this.bufferCache.delete(oldestKey);
      }
      this.bufferCache.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  private startAnalyserLoop(
    alignment?: DynamicTtsAlignment,
    audioStartTime?: number
  ): void {
    const analyser = this.analyser;
    const ctx = this.audioCtx;
    if (!analyser) return;
    const timeData = new Uint8Array(analyser.frequencyBinCount);
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const sampleRate = ctx?.sampleRate ?? 44100;
    const binHz = sampleRate / analyser.fftSize;
    // Human vocal formant band: 300Hz - 3400Hz (crisp syllable detection for lip-sync)
    const minBin = Math.max(1, Math.floor(300 / binHz));
    const maxBin = Math.min(freqData.length - 1, Math.ceil(3400 / binHz));
    const vowels = new Set(["a", "e", "ı", "i", "o", "ö", "u", "ü", "A", "E", "I", "İ", "O", "Ö", "U", "Ü"]);

    this.stopAnalyserLoop();
    const tick = () => {
      this.ampRafId = 0;
      if (!this.isPlaying) {
        voiceBus.pushAmplitude(0, "closed");
        return;
      }
      if (typeof document !== "undefined" && document.hidden) return;
      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);

      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const centered = (timeData[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / timeData.length);

      let bandSum = 0;
      const bandCount = Math.max(1, maxBin - minBin + 1);
      for (let b = minBin; b <= maxBin; b++) {
        bandSum += freqData[b];
      }
      const speechBand = bandSum / (bandCount * 255);
      const norm = Math.min(1, Math.max(0, (rms - 0.01) * 3.6 + speechBand * 0.65));

      let explicitMouth: MouthState | undefined;
      if (alignment && ctx && audioStartTime !== undefined) {
        const elapsed = ctx.currentTime - audioStartTime;
        const starts = alignment.characterStartSeconds;
        const ends = alignment.characterEndSeconds;
        for (let i = 0; i < starts.length; i++) {
          if (elapsed >= starts[i] && elapsed <= ends[i]) {
            const ch = alignment.characters[i] ?? "";
            if (!ch.trim()) explicitMouth = "closed";
            else if (vowels.has(ch)) explicitMouth = "open";
            else explicitMouth = "half";
            break;
          }
        }
      }

      voiceBus.pushAmplitude(norm, explicitMouth);
      this.ampRafId = window.requestAnimationFrame(tick);
    };
    const onVis = () => {
      if (document.hidden) {
        if (this.ampRafId) {
          window.cancelAnimationFrame(this.ampRafId);
          this.ampRafId = 0;
        }
      } else if (this.isPlaying && !this.ampRafId) {
        this.ampRafId = window.requestAnimationFrame(tick);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVis);
      this.ampVisCleanup = () => document.removeEventListener("visibilitychange", onVis);
    }
    if (typeof document === "undefined" || !document.hidden) {
      this.ampRafId = window.requestAnimationFrame(tick);
    }
  }

  private async decodeBase64Buffer(base64: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return null;
    try {
      const bin = window.atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return await ctx.decodeAudioData(bytes.buffer);
    } catch {
      return null;
    }
  }

  private async playDecodedBuffer(
    buffer: AudioBuffer,
    req: VoiceRequest,
    sourceKind: VoiceSourceKind,
    alignment?: DynamicTtsAlignment,
    detuneCents = 0
  ): Promise<boolean> {
    const ctx = this.ensureAudioCtx();
    if (!ctx || !this.gainNode) return false;
    preloadLipSyncFrames(req.speaker);

    return new Promise<boolean>((resolve) => {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        if (detuneCents !== 0 && "detune" in src) {
          src.detune.value = detuneCents;
        }
        src.connect(this.gainNode!);
        this.activeSource = src;
        this.isPlaying = true;
        this.activePriority = req.priority ?? 1;

        voiceBus.setState({
          speaking: true,
          speaker: req.speaker,
          text: req.text,
          eventKind: req.eventKind ?? "custom",
          source: sourceKind,
          amplitude: 0.2,
          mouthState: "half",
          queueLength: this.queue.length,
          startedAtMs: Date.now(),
        });

        const startAt = ctx.currentTime;
        this.startAnalyserLoop(alignment, startAt);
        this.resolveActivePlay = resolve;

        src.onended = () => {
          this.stopAnalyserLoop();
          this.activeSource = null;
          this.isPlaying = false;
          this.activePriority = null;
          voiceBus.reset();
          if (this.resolveActivePlay === resolve) {
            this.resolveActivePlay = null;
          }
          resolve(true);
        };
        src.start(0);
      } catch {
        resolve(false);
      }
    });
  }

  private async playBuffer(
    url: string,
    req: VoiceRequest,
    sourceKind: VoiceSourceKind,
    alignment?: DynamicTtsAlignment,
    detuneCents = 0
  ): Promise<boolean> {
    const buffer = await this.loadAudioBuffer(url);
    if (!buffer) return false;
    return this.playDecodedBuffer(buffer, req, sourceKind, alignment, detuneCents);
  }

  private async tryDynamicEdgeAdapter(req: VoiceRequest): Promise<boolean> {
    const res = await dynamicEdgeTtsAdapter.synthesize({
      speaker: req.speaker,
      text: req.text,
      emotion: req.eventKind ?? "neutral",
      wantTimestamps: true,
    });
    if (!res) return false;
    const detune =
      res.provider === "free_google_tr"
        ? FREE_DYNAMIC_DETUNE_CENTS[req.speaker] ?? 0
        : 0;
    if (res.audioUrl) {
      return this.playBuffer(res.audioUrl, req, "ai_dynamic", res.alignment, detune);
    }
    if (res.audioBase64) {
      const decoded = await this.decodeBase64Buffer(res.audioBase64);
      if (!decoded) return false;
      return this.playDecodedBuffer(decoded, req, "ai_dynamic", res.alignment, detune);
    }
    return false;
  }

  private playBrowserFallback(req: VoiceRequest): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        resolve(false);
        return;
      }
      const profile = FALLBACK_VOICE_PROFILES[req.speaker] ?? FALLBACK_VOICE_PROFILES.tefeci;
      const gender = SPEAKER_GENDERS[req.speaker] ?? "masculine";
      const voice = pickFallbackTurkishVoice(gender);

      const utter = new SpeechSynthesisUtterance(req.text);
      utter.lang = "tr-TR";
      if (voice) utter.voice = voice;
      utter.pitch = req.pitch ?? profile.pitch;
      utter.rate = req.rate ?? profile.rate;
      utter.volume = this.volume;

      this.isPlaying = true;
      this.activePriority = req.priority ?? 1;

      voiceBus.setState({
        speaking: true,
        speaker: req.speaker,
        text: req.text,
        eventKind: req.eventKind ?? "custom",
        source: "browser_fallback",
        amplitude: 0.35,
        queueLength: this.queue.length,
        startedAtMs: Date.now(),
      });

      // Deterministic cadence pulse for lip-sync when browser speech is used as fallback
      let phase = 0;
      this.fallbackTimerId = window.setInterval(() => {
        phase += 0.7;
        const amp = 0.25 + Math.abs(Math.sin(phase) * Math.cos(phase * 0.43)) * 0.65;
        voiceBus.pushAmplitude(amp);
      }, 85);

      const finish = () => {
        if (this.fallbackTimerId !== null) {
          window.clearInterval(this.fallbackTimerId);
          this.fallbackTimerId = null;
        }
        this.isPlaying = false;
        this.activePriority = null;
        voiceBus.reset();
        resolve(true);
      };

      utter.onend = finish;
      utter.onerror = finish;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    });
  }

  private async processNext(): Promise<void> {
    if (this.isProcessing || this.isPlaying || this.queue.length === 0) return;
    this.isProcessing = true;
    try {
      const req = this.queue.shift()!;
      const now = Date.now();
      this.lastGlobalSpeakMs = now;
      this.lastByText.set(req.text, now);
      this.lastByKind.set(`${req.speaker}:${req.eventKind ?? "custom"}`, now);

      // Tier 0: Static Pre-Generated AI Voice Bank (zero latency, real user-picked AI voices)
      const matchedClip =
        !req.preferredStaticUrl && req.eventKind && req.eventKind !== "custom"
          ? findStaticAiClip(req.speaker, req.eventKind, req.seedNumber ?? 0)
          : null;
      const staticUrl = req.preferredStaticUrl ?? matchedClip?.url;
      const effectiveReq: VoiceRequest = matchedClip
        ? { ...req, text: matchedClip.text }
        : req;

      if (staticUrl) {
        const ok = await this.playBuffer(staticUrl, effectiveReq, "ai_bank");
        if (ok) return;
      }

      // Tier 1: Optional Dynamic Provider-Agnostic Edge TTS Adapter (SHA-256 cached)
      const dynamicOk = await this.tryDynamicEdgeAdapter(req);
      if (dynamicOk) return;

      // Tier 2: Graceful Browser Fallback
      await this.playBrowserFallback(req);
    } finally {
      this.isProcessing = false;
      if (this.queue.length > 0 && !this.isPlaying) {
        void this.processNext();
      }
    }
  }
}

export const voiceOrchestrator = new VoiceOrchestratorEngine();
