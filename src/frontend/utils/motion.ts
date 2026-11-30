// Ece: Screen-shake toggle persisted locally + TODO-VIS-014 standardized S-Tier GPU Framer Motion presets.
// Every preset below animates strictly GPU-composited properties (transform / opacity)
// and cooperates with <MotionConfig reducedMotion="user"> + <LazyMotion features={domMax}>.

const STORAGE_KEY = "tefeci_shake_enabled";

let shakeEnabled = (() => {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved !== null) return saved === "1";
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
})();

export function isShakeEnabled(): boolean {
  return shakeEnabled;
}

export function setShakeEnabled(enabled: boolean): void {
  shakeEnabled = enabled;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore
  }
}

export const TAO_EASE_OUT: readonly [number, number, number, number] = [0.22, 1, 0.36, 1];

export const TAO_SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 460,
  damping: 32,
  mass: 0.72,
};

export const TAO_SPRING_GENTLE = {
  type: "spring" as const,
  stiffness: 320,
  damping: 28,
  mass: 0.85,
};

/** Cap list stagger so long feeds never delay readability or lock scrolling. */
export const MAX_STAGGER_ITEMS = 6;

export function staggerDelay(index: number, stepSec = 0.03): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  const clampedIdx = Math.min(Math.floor(index), MAX_STAGGER_ITEMS - 1);
  return Number((clampedIdx * stepSec).toFixed(4));
}

export const cardEnter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.22, ease: TAO_EASE_OUT },
} as const;

export function cardEnterTransition(index: number) {
  return {
    duration: 0.22,
    delay: staggerDelay(index, 0.032),
    ease: TAO_EASE_OUT,
  };
}

export const listItemEnter = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, x: 10 },
  transition: { duration: 0.18, ease: TAO_EASE_OUT },
} as const;

export function listItemTransition(index: number) {
  return {
    duration: 0.18,
    delay: staggerDelay(index, 0.025),
    ease: TAO_EASE_OUT,
  };
}

export const tactileTap = {
  whileTap: { scale: 0.97 },
  whileHover: { y: -1 },
  transition: { duration: 0.12, ease: TAO_EASE_OUT },
} as const;

export const tactileTapSubtle = {
  whileTap: { scale: 0.98 },
  transition: { duration: 0.1, ease: TAO_EASE_OUT },
} as const;

export const panelReveal = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.18, ease: TAO_EASE_OUT },
} as const;

export const edgeFlashAnimation = {
  initial: { opacity: 0.95, scaleX: 0.25 },
  animate: { opacity: 0, scaleX: 1 },
  transition: { duration: 0.32, ease: TAO_EASE_OUT },
} as const;

export const barScaleTransition = {
  duration: 0.36,
  ease: TAO_EASE_OUT,
} as const;
