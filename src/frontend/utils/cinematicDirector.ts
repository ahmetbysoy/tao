/**
 * FAZ A1 + E2 + G1: Central Cinematic Director, Event Choreography Bus & Auto-FPS Quality Manager.
 * Coordinates scene atmosphere shifts, 2.5D camera focus cues, particle budgets,
 * shake de-duplication, and automatic FPS-based degradation on low-end / reduced-motion devices.
 */

export type QualityTier = "high" | "balanced" | "low";

export type MarketRegime = "calm" | "volatile" | "liquidation_alert" | "profit_boom";

export type CinematicCueKind =
  | "whale_hit"
  | "liquidation"
  | "big_profit"
  | "debt_collect"
  | "enforcer_dispatch"
  | "fitil_win"
  | "fitil_loss"
  | "tab_change"
  | "focus_seat"
  | "market_regime";

export interface CinematicCue {
  kind: CinematicCueKind;
  traderId?: string;
  symbol?: string;
  amountUsd?: number;
  label?: string;
  regime?: MarketRegime;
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
    if (isMobile) return cores <= 2 ? "low" : "balanced";
    return cores >= 4 ? "high" : "balanced";
  } catch {
    return "balanced";
  }
}

type CueListener = (cue: CinematicCue) => void;
type QualityListener = (tier: QualityTier) => void;

class CinematicDirectorBus {
  private quality: QualityTier = detectInitialQualityTier();
  private userLockedQuality = false;
  private cueListeners = new Set<CueListener>();
  private qualityListeners = new Set<QualityListener>();
  private lastShakeCueMs = 0;
  private lowFpsStrikes = 0;
  private lastAutoDowngradeMs = 0;
  private currentRegime: MarketRegime = "calm";

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
        if (saved === "high" || saved === "balanced" || saved === "low") {
          this.userLockedQuality = true;
        }
      } catch {
        // Ignore
      }
    }
  }

  getQuality(): QualityTier {
    return this.quality;
  }

  getRegime(): MarketRegime {
    return this.currentRegime;
  }

  setQuality(tier: QualityTier, fromUser = true): void {
    if (fromUser) this.userLockedQuality = true;
    if (this.quality === tier) return;
    this.quality = tier;
    if (fromUser) {
      try {
        window.localStorage.setItem(QUALITY_STORAGE_KEY, tier);
      } catch {
        // Ignore
      }
    }
    this.qualityListeners.forEach((fn) => fn(tier));
  }

  /**
   * FAZ G1: Runtime FPS Watchdog.
   * Canvases report rolling observed FPS every ~5s when visible; 2 consecutive strikes <20fps
   * automatically step down high -> balanced -> low unless user explicitly locked quality.
   */
  reportObservedFps(avgFps: number): void {
    if (this.userLockedQuality || this.quality === "low") return;
    const now = Date.now();
    if (now - this.lastAutoDowngradeMs < 20_000) return;
    if (avgFps > 0 && avgFps < 20) {
      this.lowFpsStrikes += 1;
      if (this.lowFpsStrikes >= 2) {
        this.lowFpsStrikes = 0;
        this.lastAutoDowngradeMs = now;
        this.setQuality(this.quality === "high" ? "balanced" : "low", false);
      }
    } else if (avgFps >= 26) {
      this.lowFpsStrikes = 0;
    }
  }

  getParticleCap(): number {
    if (this.quality === "low") return 0;
    if (this.quality === "balanced") return 16;
    return 34;
  }

  getTargetCanvasFps(): number {
    if (this.quality === "low") return 15;
    if (this.quality === "balanced") return 30;
    return 60;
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
    const now = Date.now();
    // De-duplicate high-intensity screen shakes within 500ms window (FAZ E2)
    if (cue.kind === "liquidation" || cue.kind === "whale_hit") {
      if (now - this.lastShakeCueMs < 500) return;
      this.lastShakeCueMs = now;
    }
    if (cue.kind === "market_regime" && cue.regime) {
      if (cue.regime === this.currentRegime) return;
      this.currentRegime = cue.regime;
    }
    const full: CinematicCue = { ...cue, tsMs: now };
    this.cueListeners.forEach((fn) => fn(full));
  }
}

export const cinematicDirector = new CinematicDirectorBus();
