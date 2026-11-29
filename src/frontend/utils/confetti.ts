import type { Options } from "canvas-confetti";
import { cinematicDirector } from "./cinematicDirector";

/**
 * TODO-VIS-001: On-demand dynamic import wrapper for canvas-confetti.
 * Keeps confetti completely out of the initial JS bundle and respects reduced-motion / low quality.
 */
export function fireConfetti(options: Options): void {
  if (typeof window === "undefined") return;
  if (cinematicDirector.getQuality() === "low") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  void import("canvas-confetti")
    .then((mod) => {
      const fn = mod.default;
      if (typeof fn === "function") fn(options);
    })
    .catch(() => {
      // Non-critical decorative burst
    });
}
