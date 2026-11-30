import React, { useEffect, useRef } from "react";
import { AmbientParticlePool } from "../utils/particlePool";
import { cinematicDirector } from "../utils/cinematicDirector";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";
import type { TraderVoiceId } from "../utils/tts";

interface HeroAmbientCanvasProps {
  rain?: boolean;
  accentId?: TraderVoiceId;
}

interface RainStreak {
  u: number;
  vOffset: number;
  speed: number;
  length: number;
  alpha: number;
}

type RgbTuple = [number, number, number];

// TODO-VIS-012: Character-reactive light temperature palette (400ms smooth RGB shift)
const ACCENT_RGB: Record<TraderVoiceId, RgbTuple> = {
  selo: [244, 63, 94], // crimson rose
  mehmet: [245, 158, 11], // lantern amber
  nuri: [34, 211, 238], // cyan funding glow
  kemal: [16, 185, 129], // emerald tape glow
  sevil: [167, 139, 250], // violet velvet glow
  tefeci: [251, 146, 60], // warm brass-amber
};

const ACCENT_TRANSITION_MS = 400;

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
 * FAZ A2 + E1 + TODO-003 + TODO-004 + TODO-VIS-012:
 * Rainy Istanbul Night, Overhead Warm Lantern Light Cone, Character-Reactive
 * 400ms Light Temperature Shift, Lantern Motes & Tea Steam Canvas for HeroGate.
 * Delegates rAF + IntersectionObserver + visibility pause + DPR + FPS watchdog
 * exclusively to useCanvasLifecycle.startLoop.
 */
export const HeroAmbientCanvas: React.FC<HeroAmbientCanvasProps> = ({
  rain = true,
  accentId = "tefeci",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accentIdRef = useRef<TraderVoiceId>(accentId);
  accentIdRef.current = accentId;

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
    let lastMs = 0;
    const startMs = performance.now();

    let activeAccent: TraderVoiceId = accentIdRef.current;
    let curRgb: RgbTuple = [...(ACCENT_RGB[activeAccent] ?? ACCENT_RGB.tefeci)];
    let fromRgb: RgbTuple = [...curRgb];
    let toRgb: RgbTuple = [...curRgb];
    let shiftStartMs = startMs;

    return lifecycle.startLoop((ts: number) => {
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

      // Smooth 400ms character light-temperature interpolation
      const desired = accentIdRef.current;
      if (desired !== activeAccent) {
        activeAccent = desired;
        fromRgb = [...curRgb];
        toRgb = [...(ACCENT_RGB[desired] ?? ACCENT_RGB.tefeci)];
        shiftStartMs = ts;
      }
      const shiftT = Math.min(1, Math.max(0, (ts - shiftStartMs) / ACCENT_TRANSITION_MS));
      const eased = 1 - Math.pow(1 - shiftT, 3);
      curRgb = [
        Math.round(fromRgb[0] + (toRgb[0] - fromRgb[0]) * eased),
        Math.round(fromRgb[1] + (toRgb[1] - fromRgb[1]) * eased),
        Math.round(fromRgb[2] + (toRgb[2] - fromRgb[2]) * eased),
      ];
      const rgbStr = `${curRgb[0]}, ${curRgb[1]}, ${curRgb[2]}`;

      lifecycle.reportFrame(ts, targetFps);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // TODO-VIS-012: Soft volumetric overhead warm lantern light cone + character accent warmth
      const cx = width * 0.5;
      const coneH = height * 0.78;
      const breathe = 0.92 + Math.sin((ts - startMs) * 0.0016) * 0.08;

      // Soft feathered volumetric cone via vertically-stretched radial gradient (zero hard polygon edges)
      ctx.save();
      ctx.translate(cx, -10);
      ctx.scale(Math.min(1.15, Math.max(0.65, width / 1100)), 1.45);
      const beamR = Math.min(460, Math.max(260, coneH * 0.62));
      const coneGrad = ctx.createRadialGradient(0, 18, 12, 0, beamR * 0.32, beamR);
      coneGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.24 * breathe).toFixed(3)})`);
      coneGrad.addColorStop(0.24, `rgba(251, 191, 36, ${(0.14 * breathe).toFixed(3)})`);
      coneGrad.addColorStop(0.58, `rgba(${rgbStr}, ${(0.085 * breathe).toFixed(3)})`);
      coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.arc(0, beamR * 0.32, beamR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (quality === "high") {
        // Warm overhead filament halo + subtle hanging lantern rim at top center
        const bulbR = Math.min(190, width * 0.18);
        const bulbGrad = ctx.createRadialGradient(cx, 0, 4, cx, 8, bulbR);
        bulbGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.32 * breathe).toFixed(3)})`);
        bulbGrad.addColorStop(0.35, `rgba(${rgbStr}, ${(0.12 * breathe).toFixed(3)})`);
        bulbGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = bulbGrad;
        ctx.beginPath();
        ctx.arc(cx, 8, bulbR, 0, Math.PI * 2);
        ctx.fill();
      }

      // TODO-004 + TODO-VIS-012: Diagonal rainy Istanbul night streaks (high=32, balanced=14)
      if (rain) {
        const elapsedSec = (ts - startMs) / 1000;
        const streakCount = quality === "high" ? RAIN_STREAKS.length : 14;
        ctx.lineWidth = 1;
        for (let i = 0; i < streakCount; i++) {
          const s = RAIN_STREAKS[i];
          const progress = (s.vOffset + elapsedSec * s.speed) % 1;
          const x = ((s.u * (width + 120) - progress * 75 + width + 120) % (width + 120)) - 60;
          const y = progress * (height + 80) - 40;
          ctx.strokeStyle =
            i % 4 === 0
              ? `rgba(${rgbStr}, ${(s.alpha * 1.15).toFixed(3)})`
              : `rgba(148, 163, 184, ${s.alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - s.length * 0.24, y + s.length);
          ctx.stroke();
        }
      }

      pool.stepAndRender(ctx, width, height, cinematicDirector.getParticleCap());
    });
  }, [lifecycle, rain]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="hero-ambient-canvas"
      data-accent-id={accentId}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
