import React, { useEffect, useRef } from "react";
import { AmbientParticlePool } from "../utils/particlePool";
import { cinematicDirector } from "../utils/cinematicDirector";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";

interface HeroAmbientCanvasProps {
  rain?: boolean;
}

interface RainStreak {
  u: number;
  vOffset: number;
  speed: number;
  length: number;
  alpha: number;
}

// Deterministic Istanbul nocturnal rain streaks (zero Math.random)
const RAIN_STREAKS: RainStreak[] = Array.from({ length: 32 }, (_, i) => {
  const phi = (i * 0.61803398875) % 1;
  const psi = ((i * 7 + 3) % 31) / 31;
  return {
    u: phi,
    vOffset: psi,
    speed: 0.42 + (i % 5) * 0.11,
    length: 18 + (i % 4) * 9,
    alpha: 0.08 + (i % 3) * 0.055,
  };
});

/**
 * FAZ A2 + E1 + TODO-003 + TODO-004: Lightweight Rainy Istanbul Night,
 * Lantern Motes & Tea Steam Canvas for HeroGate.
 * Uses unified useCanvasLifecycle (IntersectionObserver + ResizeObserver + visibility pause + FPS watchdog)
 * and unmounts cleanly once the user enters the terminal.
 */
export const HeroAmbientCanvas: React.FC<HeroAmbientCanvasProps> = ({
  rain = true,
}) => {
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
    const startMs = performance.now();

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

      // TODO-004: Subtle diagonal rainy Istanbul night streaks (high=32, balanced=14)
      if (rain) {
        const elapsedSec = (ts - startMs) / 1000;
        const streakCount = quality === "high" ? RAIN_STREAKS.length : 14;
        ctx.lineWidth = 1;
        for (let i = 0; i < streakCount; i++) {
          const s = RAIN_STREAKS[i];
          const progress = (s.vOffset + elapsedSec * s.speed) % 1;
          const x = (s.u * (width + 120) - progress * 75 + width + 120) % (width + 120) - 60;
          const y = progress * (height + 80) - 40;
          ctx.strokeStyle =
            i % 4 === 0
              ? `rgba(251, 191, 36, ${(s.alpha * 0.85).toFixed(3)})`
              : `rgba(148, 163, 184, ${s.alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - s.length * 0.24, y + s.length);
          ctx.stroke();
        }
      }

      pool.stepAndRender(ctx, width, height, cinematicDirector.getParticleCap());
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [lifecycle, rain]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
