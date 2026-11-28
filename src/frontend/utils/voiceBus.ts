import { MouthState } from "./avatars";
import { TraderVoiceId } from "./streetDialogue";
import { VoiceEventKind } from "./voiceManifest";

export type VoiceSourceKind = "ai_bank" | "ai_dynamic" | "browser_fallback";

export interface ActiveVoiceState {
  speaking: boolean;
  speaker: TraderVoiceId | null;
  text: string;
  eventKind: VoiceEventKind | "custom";
  source: VoiceSourceKind;
  amplitude: number; // 0..1 live speech-band RMS for lip-sync & waveform
  mouthState: MouthState; // closed | half | open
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
  mouthState: "closed",
  queueLength: 0,
  startedAtMs: 0,
};

type VoiceListener = (state: ActiveVoiceState) => void;
type AmplitudeListener = (
  amp: number,
  speaker: TraderVoiceId | null,
  mouthState: MouthState
) => void;

/** Maps 300-3400Hz speech-band amplitude to natural 3-frame lip-sync state. */
export function resolveMouthStateFromAmplitude(amp: number): MouthState {
  if (amp >= 0.28) return "open";
  if (amp >= 0.08) return "half";
  return "closed";
}

class VoiceStateBus {
  private state: ActiveVoiceState = { ...INITIAL_STATE };
  private stateListeners = new Set<VoiceListener>();
  private ampListeners = new Set<AmplitudeListener>();
  private lastMouthChangeMs = 0;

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
   * High-frequency amplitude + mouth-frame stream (30-60fps while speaking, 0fps when silent).
   * Canvas, Avatar lip-sync & Waveform components subscribe here to avoid full React tree re-renders.
   */
  subscribeAmplitude(fn: AmplitudeListener): () => void {
    this.ampListeners.add(fn);
    return () => {
      this.ampListeners.delete(fn);
    };
  }

  setState(patch: Partial<ActiveVoiceState>): void {
    this.state = { ...this.state, ...patch };
    if (!this.state.speaking) {
      this.state.mouthState = "closed";
      this.state.amplitude = 0;
    }
    this.stateListeners.forEach((fn) => fn(this.state));
  }

  pushAmplitude(amp: number, explicitMouth?: MouthState): void {
    const clamped = Math.max(0, Math.min(1, amp));
    this.state.amplitude = clamped;
    const sp = this.state.speaking ? this.state.speaker : null;

    const now = performance.now();
    const candidate: MouthState =
      sp === null
        ? "closed"
        : explicitMouth ?? resolveMouthStateFromAmplitude(clamped);

    // 55ms cadence hold prevents robotic micro-strobing between adjacent frames
    if (
      candidate !== this.state.mouthState &&
      (candidate === "closed" || now - this.lastMouthChangeMs >= 55)
    ) {
      this.state.mouthState = candidate;
      this.lastMouthChangeMs = now;
    }

    this.ampListeners.forEach((fn) => fn(clamped, sp, this.state.mouthState));
  }

  reset(): void {
    this.state = { ...INITIAL_STATE };
    this.lastMouthChangeMs = 0;
    this.stateListeners.forEach((fn) => fn(this.state));
    this.ampListeners.forEach((fn) => fn(0, null, "closed"));
  }
}

export const voiceBus = new VoiceStateBus();
