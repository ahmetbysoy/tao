import React, { useEffect, useRef } from "react";
import { AmbientParticlePool } from "../utils/particlePool";
import { cinematicDirector } from "../utils/cinematicDirector";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";

/**
 * FAZ A2 + E1 + TODO-003: Lightweight Ambient Lantern Motes & Tea Steam Canvas for HeroGate.
 * Uses unified useCanvasLifecycle (IntersectionObserver + ResizeObserver + visibility pause + FPS watchdog)
 * and unmounts cleanly once the user enters the terminal.
 */
export const HeroAmbientCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lifecycle = useCanvasLifecycle(canvasRef, {
    minWidth: 320,
    minHeight: 420,
    defaultWidth: typeof window !== "undefined" ? window.innerWidth : 1280,
    defaultHeight: typeof window !== "undefined" ? window.innerHeight : 720,
    threshold: 0.02,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pool = new AmbientParticlePool(34);
    let seededQuality: string | null = null;
    let rafId = 0;
    let lastMs = 0;

    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);

      if (lifecycle.isPaused()) {
        lifecycle.resetFpsWindow(ts);
        return;
      }

      const quality = lifecycle.qualityRef.current;
      const targetFps = quality === "high" ? 30 : 24;
      const minInterval = lifecycle.getFrameIntervalMs(targetFps);
      if (ts - lastMs < minInterval) return;
      lastMs = ts;

      const { width, height, dpr, resized } = lifecycle.syncBackingStore(canvas);

      if (quality === "low") {
        if (seededQuality !== "low") {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);
          seededQuality = "low";
        }
        lifecycle.resetFpsWindow(ts);
        return;
      }

      if (resized || seededQuality !== quality) {
        pool.seedAmbient(width, height, quality === "high" ? 22 : 12, "lantern_mote");
        pool.seedAmbient(width, height, quality === "high" ? 8 : 4, "tea_steam");
        seededQuality = quality;
      }

      lifecycle.reportFrame(ts, targetFps);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      pool.stepAndRender(ctx, width, height, cinematicDirector.getParticleCap());
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [lifecycle]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
