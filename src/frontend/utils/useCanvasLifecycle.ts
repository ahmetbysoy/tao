import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { cinematicDirector, QualityTier } from "./cinematicDirector";

export interface CanvasSize {
  width: number;
  height: number;
}

export interface CanvasLifecycleOptions {
  minWidth?: number;
  minHeight?: number;
  defaultWidth?: number;
  defaultHeight?: number;
  threshold?: number;
  onResize?: (width: number, height: number) => void;
}

export interface CanvasLifecycleState {
  isVisibleRef: RefObject<boolean>;
  isDocumentHiddenRef: RefObject<boolean>;
  qualityRef: RefObject<QualityTier>;
  sizeRef: RefObject<CanvasSize>;
  quality: QualityTier;
  isPaused: () => boolean;
  getDpr: () => number;
  getFrameIntervalMs: (maxFps?: number) => number;
  syncBackingStore: (canvas: HTMLCanvasElement) => {
    width: number;
    height: number;
    dpr: number;
    resized: boolean;
  };
  reportFrame: (nowPerf: number, targetFps?: number) => void;
  resetFpsWindow: (nowPerf: number) => void;
  startLoop: (onFrame: (ts: number) => void) => () => void;
}

/**
 * TODO-003 / FAZ G1: Unified Canvas Lifecycle Hook for ALL 4 Canvas visualizers.
 * Guarantees:
 *   1. IntersectionObserver off-screen pause (0 FPS when scrolled out of view)
 *   2. document.hidden background-tab pause (0 FPS when tab is inactive)
 *   3. ResizeObserver zero-reflow dimension tracking (0 per-frame getBoundingClientRect)
 *   4. QualityTier-clamped DPR (1.0 / <=1.5 / <=2.0) preventing mobile pixel blowup
 *   5. QualityTier FPS throttle cap + unified rolling 5s FPS Watchdog -> cinematicDirector
 */
export function useCanvasLifecycle(
  targetRef: RefObject<HTMLElement | null>,
  options: CanvasLifecycleOptions = {}
): CanvasLifecycleState {
  const {
    minWidth = 240,
    minHeight = 160,
    defaultWidth = 360,
    defaultHeight = 240,
    threshold = 0.02,
    onResize,
  } = options;

  const [quality, setQuality] = useState<QualityTier>(() =>
    cinematicDirector.getQuality()
  );
  const qualityRef = useRef<QualityTier>(quality);
  const isVisibleRef = useRef<boolean>(true);
  const isDocumentHiddenRef = useRef<boolean>(
    typeof document !== "undefined" ? document.hidden : false
  );
  const sizeRef = useRef<CanvasSize>({
    width: Math.max(minWidth, defaultWidth),
    height: Math.max(minHeight, defaultHeight),
  });
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;

  const fpsFramesRef = useRef<number>(0);
  const fpsWindowStartRef = useRef<number>(
    typeof performance !== "undefined" ? performance.now() : 0
  );
  const pauseListenersRef = useRef<Set<() => void>>(new Set());

  useEffect(() => {
    const current = cinematicDirector.getQuality();
    if (qualityRef.current !== current) {
      qualityRef.current = current;
      setQuality(current);
    }
    return cinematicDirector.subscribeQuality((q) => {
      qualityRef.current = q;
      setQuality(q);
    });
  }, []);

  useEffect(() => {
    const onVis = () => {
      isDocumentHiddenRef.current = document.hidden;
      pauseListenersRef.current.forEach((fn) => fn());
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    const initialW = Math.max(minWidth, Math.round(el.clientWidth || defaultWidth));
    const initialH = Math.max(minHeight, Math.round(el.clientHeight || defaultHeight));
    sizeRef.current = { width: initialW, height: initialH };
    onResizeRef.current?.(initialW, initialH);

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const cr = entries[0]?.contentRect;
            if (!cr) return;
            const nextW = Math.max(minWidth, Math.round(cr.width));
            const nextH = Math.max(minHeight, Math.round(cr.height));
            if (
              nextW !== sizeRef.current.width ||
              nextH !== sizeRef.current.height
            ) {
              sizeRef.current = { width: nextW, height: nextH };
              onResizeRef.current?.(nextW, nextH);
            }
          })
        : null;
    ro?.observe(el);

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (entry) {
                isVisibleRef.current = entry.isIntersecting;
                pauseListenersRef.current.forEach((fn) => fn());
              }
            },
            { threshold }
          )
        : null;
    io?.observe(el);

    return () => {
      ro?.disconnect();
      io?.disconnect();
    };
  }, [targetRef, minWidth, minHeight, defaultWidth, defaultHeight, threshold]);

  const stableApi = useMemo(() => {
    const isPaused = () =>
      !isVisibleRef.current ||
      isDocumentHiddenRef.current ||
      (typeof document !== "undefined" && document.hidden);

    const getDpr = () => cinematicDirector.getCanvasDprCap();

    const getFrameIntervalMs = (maxFps = 30) => {
      const tierFps = cinematicDirector.getTargetCanvasFps();
      const effective = Math.max(8, Math.min(maxFps, tierFps));
      return 1000 / effective;
    };

    const syncBackingStore = (canvas: HTMLCanvasElement) => {
      const dpr = cinematicDirector.getCanvasDprCap();
      const { width, height } = sizeRef.current;
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      let resized = false;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        resized = true;
      }
      return { width, height, dpr, resized };
    };

    const resetFpsWindow = (nowPerf: number) => {
      fpsFramesRef.current = 0;
      fpsWindowStartRef.current = nowPerf;
    };

    const reportFrame = (nowPerf: number, targetFps = 30) => {
      // Only feed auto-downgrade watchdog when target FPS is >= 24 so low-FPS throttles don't false-trip
      if (targetFps < 24 || qualityRef.current === "low") {
        fpsFramesRef.current = 0;
        fpsWindowStartRef.current = nowPerf;
        return;
      }
      fpsFramesRef.current += 1;
      const elapsed = nowPerf - fpsWindowStartRef.current;
      if (elapsed >= 5000) {
        const observed = (fpsFramesRef.current * 1000) / Math.max(1, elapsed);
        cinematicDirector.reportObservedFps(observed);
        fpsFramesRef.current = 0;
        fpsWindowStartRef.current = nowPerf;
      }
    };

    const startLoop = (onFrame: (ts: number) => void): (() => void) => {
      let rafId = 0;
      let disposed = false;

      const stop = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      const tick = (ts: number) => {
        rafId = 0;
        if (disposed || isPaused()) {
          resetFpsWindow(ts);
          return;
        }
        onFrame(ts);
        if (!disposed && !isPaused()) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const sync = () => {
        if (disposed) return;
        if (isPaused()) {
          stop();
          if (typeof performance !== "undefined") resetFpsWindow(performance.now());
        } else if (!rafId) {
          if (typeof performance !== "undefined") resetFpsWindow(performance.now());
          rafId = window.requestAnimationFrame(tick);
        }
      };

      pauseListenersRef.current.add(sync);
      sync();

      return () => {
        disposed = true;
        pauseListenersRef.current.delete(sync);
        stop();
      };
    };

    return {
      isPaused,
      getDpr,
      getFrameIntervalMs,
      syncBackingStore,
      reportFrame,
      resetFpsWindow,
      startLoop,
    };
  }, []);

  return useMemo(
    () => ({
      isVisibleRef,
      isDocumentHiddenRef,
      qualityRef,
      sizeRef,
      quality,
      ...stableApi,
    }),
    [quality, stableApi]
  );
}
