/**
 * FAZ A1 + G2: Central Cinematic Director & Device Quality Tier Manager.
 * Coordinates scene atmosphere shifts, camera focus cues, particle budgets,
 * and automatic performance degradation on low-end / reduced-motion devices.
 */

export type QualityTier = "high" | "balanced" | "low";

export type CinematicCueKind =
  | "whale_hit"
  | "liquidation"
  | "big_profit"
  | "debt_collect"
  | "enforcer_dispatch"
  | "fitil_win"
  | "fitil_loss"
  | "tab_change";

export interface CinematicCue {
  kind: CinematicCueKind;
  traderId?: string;
  symbol?: string;
  amountUsd?: number;
  label?: string;
  tsMs: number;
}

const QUALITY_STORAGE_KEY = "tao_quality_tier";

function detectInitialQualityTier(): QualityTier {
  if (typeof window === "undefined") return "balanced";
  try {
    const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (saved === "high" || saved === "balanced" || saved === "low") {
      return saved;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return "low";
    }
    const cores = navigator.hardwareConcurrency ?? 6;
    const isMobile = window.innerWidth < 768;
    if (cores <= 4 && isMobile) return "balanced";
    if (cores <= 2) return "low";
    return isMobile ? "balanced" : "high";
  } catch {
    return "balanced";
  }
}

type CueListener = (cue: CinematicCue) => void;
type QualityListener = (tier: QualityTier) => void;

class CinematicDirectorBus {
  private quality: QualityTier = detectInitialQualityTier();
  private cueListeners = new Set<CueListener>();
  private qualityListeners = new Set<QualityListener>();

  getQuality(): QualityTier {
    return this.quality;
  }

  setQuality(tier: QualityTier): void {
    this.quality = tier;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, tier);
    } catch {
      // Ignore
    }
    this.qualityListeners.forEach((fn) => fn(tier));
  }

  getParticleCap(): number {
    if (this.quality === "low") return 0;
    if (this.quality === "balanced") return 16;
    return 34;
  }

  getCanvasDprCap(): number {
    if (typeof window === "undefined") return 1;
    const dpr = window.devicePixelRatio || 1;
    if (this.quality === "low") return 1;
    if (this.quality === "balanced") return Math.min(dpr, 1.5);
    return Math.min(dpr, 2);
  }

  subscribeQuality(fn: QualityListener): () => void {
    this.qualityListeners.add(fn);
    fn(this.quality);
    return () => {
      this.qualityListeners.delete(fn);
    };
  }

  subscribeCues(fn: CueListener): () => void {
    this.cueListeners.add(fn);
    return () => {
      this.cueListeners.delete(fn);
    };
  }

  emit(cue: Omit<CinematicCue, "tsMs">): void {
    const full: CinematicCue = { ...cue, tsMs: Date.now() };
    this.cueListeners.forEach((fn) => fn(full));
  }
}

export const cinematicDirector = new CinematicDirectorBus();
