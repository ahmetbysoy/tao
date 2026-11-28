import { TraderVoiceId } from "./streetDialogue";
import { VoiceEventKind } from "./voiceManifest";

export type VoiceSourceKind = "ai_bank" | "ai_dynamic" | "browser_fallback";

export interface ActiveVoiceState {
  speaking: boolean;
  speaker: TraderVoiceId | null;
  text: string;
  eventKind: VoiceEventKind | "custom";
  source: VoiceSourceKind;
  amplitude: number; // 0..1 live RMS for lip-sync & waveform
  queueLength: number;
  startedAtMs: number;
}

const INITIAL_STATE: ActiveVoiceState = {
  speaking: false,
  speaker: null,
  text: "",
  eventKind: "custom",
  source: "ai_bank",
  amplitude: 0,
  queueLength: 0,
  startedAtMs: 0,
};

type VoiceListener = (state: ActiveVoiceState) => void;
type AmplitudeListener = (amp: number, speaker: TraderVoiceId | null) => void;

class VoiceStateBus {
  private state: ActiveVoiceState = { ...INITIAL_STATE };
  private stateListeners = new Set<VoiceListener>();
  private ampListeners = new Set<AmplitudeListener>();

  getState(): ActiveVoiceState {
    return this.state;
  }

  subscribe(fn: VoiceListener): () => void {
    this.stateListeners.add(fn);
    fn(this.state);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  /**
   * High-frequency amplitude stream (30-60fps while speaking, 0fps when silent).
   * Canvas & Waveform components subscribe here to avoid full React tree re-renders.
   */
  subscribeAmplitude(fn: AmplitudeListener): () => void {
    this.ampListeners.add(fn);
    return () => {
      this.ampListeners.delete(fn);
    };
  }

  setState(patch: Partial<ActiveVoiceState>): void {
    this.state = { ...this.state, ...patch };
    this.stateListeners.forEach((fn) => fn(this.state));
  }

  pushAmplitude(amp: number): void {
    const clamped = Math.max(0, Math.min(1, amp));
    this.state.amplitude = clamped;
    const sp = this.state.speaking ? this.state.speaker : null;
    this.ampListeners.forEach((fn) => fn(clamped, sp));
  }

  reset(): void {
    this.state = { ...INITIAL_STATE };
    this.stateListeners.forEach((fn) => fn(this.state));
    this.ampListeners.forEach((fn) => fn(0, null));
  }
}

export const voiceBus = new VoiceStateBus();
