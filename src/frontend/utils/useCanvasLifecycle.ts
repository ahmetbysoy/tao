import { RefObject, useEffect, useRef, useState } from "react";
import { cinematicDirector, QualityTier } from "./cinematicDirector";

export interface CanvasLifecycleState {
  isVisibleRef: RefObject<boolean>;
  isDocumentHiddenRef: RefObject<boolean>;
  qualityRef: RefObject<QualityTier>;
  quality: QualityTier;
  getDpr: () => number;
  getFrameIntervalMs: (maxFps?: number) => number;
}

/**
 * FAZ G1: Unified Canvas Lifecycle Hook for ALL 4 Canvas visualizers.
 * Guarantees:
 *   1. IntersectionObserver off-screen pause (0 FPS when scrolled out of view)
 *   2. document.hidden background-tab pause (0 FPS when tab is inactive)
 *   3. QualityTier-clamped DPR (1.0 / <=1.5 / <=2.0) preventing 9x mobile pixel blowup
 *   4. QualityTier FPS throttle cap
 */
export function useCanvasLifecycle(
  containerRef: RefObject<HTMLElement | null>
): CanvasLifecycleState {
  const [quality, setQuality] = useState<QualityTier>(() =>
    cinematicDirector.getQuality()
  );
  const qualityRef = useRef<QualityTier>(quality);
  const isVisibleRef = useRef<boolean>(true);
  const isDocumentHiddenRef = useRef<boolean>(
    typeof document !== "undefined" ? document.hidden : false
  );

  useEffect(() => {
    return cinematicDirector.subscribeQuality((q) => {
      qualityRef.current = q;
      setQuality(q);
    });
  }, []);

  useEffect(() => {
    const onVis = () => {
      isDocumentHiddenRef.current = document.hidden;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) isVisibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.02 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [containerRef]);

  return {
    isVisibleRef,
    isDocumentHiddenRef,
    qualityRef,
    quality,
    getDpr: () => cinematicDirector.getCanvasDprCap(),
    getFrameIntervalMs: (maxFps = 30) => {
      const tierFps = cinematicDirector.getTargetCanvasFps();
      const effective = Math.max(10, Math.min(maxFps, tierFps));
      return 1000 / effective;
    },
  };
}
