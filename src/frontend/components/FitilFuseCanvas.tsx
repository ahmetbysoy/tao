import React, { useEffect, useRef } from "react";
import { AmbientParticlePool } from "../utils/particlePool";
import { cinematicDirector } from "../utils/cinematicDirector";
import { FitilDirection } from "../utils/fitilScoring";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";

interface FitilFuseCanvasProps {
  active: boolean;
  progress01: number;
  remainingMs: number;
  direction: FitilDirection | null;
  entryPrice: number;
  currentPrice: number;
  liveWinning: boolean;
  sparkPrices: number[];
  isFeedFresh: boolean;
  streak: number;
  lockFlashUntilMs: number;
}

/**
 * TODO-VIS-007: Live Sparking Fitil Arena Canvas.
 * - Powered by shared useCanvasLifecycle (off-screen pause, DPR cap, FPS watchdog) & AmbientParticlePool.
 * - Renders a textured braided hemp/cotton fuse burning right-to-left during the 10-second live round,
 *   reactive green/crimson energy wave driven by REAL Binance bookTicker prices vs locked entry,
 *   final-3s critical crimson overheat vibration, and 250ms ignition flash on YUKARI/AŞAĞI lock-in.
 * - Zero Math.random(), zero external deps, full prefers-reduced-motion & low-power fallback.
 */
export const FitilFuseCanvas: React.FC<FitilFuseCanvasProps> = ({
  active,
  progress01,
  remainingMs,
  direction,
  entryPrice,
  currentPrice,
  liveWinning,
  sparkPrices,
  isFeedFresh,
  streak,
  lockFlashUntilMs,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlePoolRef = useRef<AmbientParticlePool | null>(null);
  const lifecycle = useCanvasLifecycle(canvasRef, {
    minWidth: 240,
    minHeight: 54,
    defaultWidth: 540,
    defaultHeight: 68,
    threshold: 0.05,
  });
  const {
    isPaused,
    resetFpsWindow,
    qualityRef,
    getFrameIntervalMs,
    reportFrame,
    syncBackingStore,
  } = lifecycle;

  const stateRef = useRef({
    active,
    progress01,
    remainingMs,
    direction,
    entryPrice,
    currentPrice,
    liveWinning,
    sparkPrices,
    isFeedFresh,
    streak,
    lockFlashUntilMs,
  });
  stateRef.current = {
    active,
    progress01,
    remainingMs,
    direction,
    entryPrice,
    currentPrice,
    liveWinning,
    sparkPrices,
    isFeedFresh,
    streak,
    lockFlashUntilMs,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotionMql =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    if (!particlePoolRef.current) {
      particlePoolRef.current = new AmbientParticlePool(44);
    }
    const particlePool = particlePoolRef.current;
    let rafId = 0;
    let tick = 0;
    let lastFrameMs = 0;
    let lastSparkEmitTick = -10;
    let lastLockBurstMs = 0;

    const render = (tsMs: number) => {
      rafId = window.requestAnimationFrame(render);
      if (isPaused()) {
        resetFpsWindow(tsMs);
        return;
      }

      const st = stateRef.current;
      const quality = qualityRef.current ?? "high";
      const reducedMotion = Boolean(reducedMotionMql?.matches);
      const isIdle = !st.active;
      const targetFps =
        quality === "low" || reducedMotion
          ? 10
          : isIdle
          ? 15
          : quality === "high"
          ? 45
          : 30;

      const minFrameMs = getFrameIntervalMs(targetFps);
      if (tsMs - lastFrameMs < minFrameMs) {
        return;
      }
      lastFrameMs = tsMs;
      reportFrame(tsMs, targetFps);

      if (!reducedMotion) {
        tick += isIdle ? 0.035 : 0.095;
      }

      const { width, height, dpr } = syncBackingStore(canvas);
      const nowMs = Date.now();
      const clampedProg = Math.max(0, Math.min(1, st.progress01));
      const isCritical = st.active && st.remainingMs <= 3000;
      const isLockFlashing = st.lockFlashUntilMs > nowMs;

      // Real price delta intensity normalized deterministically (0..1)
      const deltaPct =
        st.entryPrice > 0 && st.currentPrice > 0
          ? ((st.currentPrice - st.entryPrice) / st.entryPrice) * 100
          : 0;
      const energyIntensity = Math.min(1, Math.abs(deltaPct) * 22 + (st.active ? 0.35 : 0.14));

      // Deterministic critical overheat shake in final 3 seconds (zero shake on reducedMotion/low)
      const shakeAmp =
        isCritical && !reducedMotion && quality !== "low"
          ? 1.4 + ((3000 - Math.max(0, st.remainingMs)) / 3000) * 1.8
          : 0;
      const shakeX = shakeAmp > 0 ? Math.sin(tick * 27) * shakeAmp : 0;
      const shakeY = shakeAmp > 0 ? Math.cos(tick * 31) * (shakeAmp * 0.65) : 0;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(shakeX, shakeY);

      // 1. Metallic Arena Chamber Backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, isCritical ? "#1b090b" : "#0b0d13");
      bgGrad.addColorStop(0.5, isCritical ? "#140709" : "#07090f");
      bgGrad.addColorStop(1, "#05060a");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle brass ruler ticks along bottom edge (10s -> 0s)
      const capX = 24;
      const rightX = width - 18;
      const trackSpan = Math.max(60, rightX - capX);
      const fuseY = Math.round(height * 0.54);

      ctx.strokeStyle = "rgba(245, 158, 11, 0.16)";
      ctx.lineWidth = 1;
      for (let step = 0; step <= 10; step += 1) {
        const tx = capX + (step / 10) * trackSpan;
        const tall = step % 5 === 0 ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(tx, height - 2);
        ctx.lineTo(tx, height - 2 - tall);
        ctx.stroke();
      }

      // 2. Real-Price Arena Energy Wave behind the braided fuse
      const waveRgb = !st.isFeedFresh
        ? "239, 68, 68"
        : st.active
        ? isCritical && !st.liveWinning
          ? "239, 68, 68"
          : st.liveWinning
          ? "16, 185, 129"
          : "244, 63, 94"
        : "56, 189, 248";

      const prices = st.sparkPrices;
      const pMin = prices.length >= 2 ? Math.min(...prices) : 0;
      const pMax = prices.length >= 2 ? Math.max(...prices) : 1;
      const pSpan = Math.max(pMax - pMin, Math.max(0.0001, pMin * 0.00005));

      ctx.save();
      ctx.beginPath();
      const samples = 40;
      for (let i = 0; i <= samples; i += 1) {
        const u = i / samples;
        const wx = capX + u * trackSpan;
        let priceNorm = 0;
        if (prices.length >= 2) {
          const idx = Math.min(prices.length - 1, Math.floor(u * (prices.length - 1)));
          priceNorm = (prices[idx] - pMin) / pSpan - 0.5;
        }
        const harmonic = reducedMotion
          ? 0
          : Math.sin(u * Math.PI * 6 + tick * (st.active ? 2.4 : 0.8)) *
            (3.5 + energyIntensity * 6.5);
        const wy = fuseY + priceNorm * (height * 0.34) + harmonic * 0.45;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.strokeStyle = `rgba(${waveRgb}, ${(0.34 + energyIntensity * 0.32).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Soft energy glow halo around chamber center
      const chamberGlow = ctx.createRadialGradient(
        width * 0.5,
        fuseY,
        8,
        width * 0.5,
        fuseY,
        trackSpan * 0.55
      );
      chamberGlow.addColorStop(0, `rgba(${waveRgb}, ${(0.08 + energyIntensity * 0.09).toFixed(3)})`);
      chamberGlow.addColorStop(1, `rgba(${waveRgb}, 0)`);
      ctx.fillStyle = chamberGlow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // 3. Fuse Geometry — burns RIGHT to LEFT as progress01 goes 0 -> 1
      const tipX = st.active ? rightX - clampedProg * trackSpan : rightX;

      // Spent charcoal ash trail to the right of tipX
      if (tipX < rightX - 1) {
        ctx.save();
        ctx.strokeStyle = "rgba(82, 82, 91, 0.36)";
        ctx.lineWidth = 3;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(tipX + 3, fuseY);
        ctx.lineTo(rightX, fuseY);
        ctx.stroke();
        ctx.restore();
      }

      // Unburned textured braided rope fuse from detonator cap (capX) to burning tip (tipX)
      const remainingLen = Math.max(0, tipX - capX);
      if (remainingLen > 2) {
        ctx.save();
        // Rope drop shadow
        ctx.strokeStyle = "rgba(0, 0, 0, 0.72)";
        ctx.lineWidth = 9;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(capX, fuseY + 2);
        ctx.lineTo(tipX, fuseY + 2);
        ctx.stroke();

        // Warm hemp rope base body
        const ropeGrad = ctx.createLinearGradient(0, fuseY - 4, 0, fuseY + 4);
        ropeGrad.addColorStop(0, "#d6b078");
        ropeGrad.addColorStop(0.5, "#9c7242");
        ropeGrad.addColorStop(1, "#5c3f21");
        ctx.strokeStyle = ropeGrad;
        ctx.lineWidth = 6.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(capX, fuseY);
        ctx.lineTo(tipX, fuseY);
        ctx.stroke();

        // Diagonal braided hemp strands along the rope
        ctx.strokeStyle = "rgba(38, 22, 10, 0.62)";
        ctx.lineWidth = 1.4;
        for (let bx = capX + 5; bx < tipX - 3; bx += 7) {
          ctx.beginPath();
          ctx.moveTo(bx - 2.2, fuseY - 3);
          ctx.lineTo(bx + 2.2, fuseY + 3);
          ctx.stroke();
        }

        // Scorched glowing ember neck immediately next to tipX
        const scorchStart = Math.max(capX, tipX - 14);
        const scorchGrad = ctx.createLinearGradient(scorchStart, fuseY, tipX, fuseY);
        scorchGrad.addColorStop(0, "rgba(28, 25, 23, 0)");
        scorchGrad.addColorStop(0.55, "rgba(28, 25, 23, 0.92)");
        scorchGrad.addColorStop(1, isCritical ? "#ef4444" : "#f97316");
        ctx.strokeStyle = scorchGrad;
        ctx.lineWidth = 6.8;
        ctx.beginPath();
        ctx.moveTo(scorchStart, fuseY);
        ctx.lineTo(tipX, fuseY);
        ctx.stroke();
        ctx.restore();
      }

      // Left Brass Detonator Cap (0.0s finish marker)
      ctx.save();
      const capGrad = ctx.createLinearGradient(capX - 14, fuseY - 10, capX + 2, fuseY + 10);
      capGrad.addColorStop(0, isCritical ? "#dc2626" : "#b45309");
      capGrad.addColorStop(0.5, isCritical ? "#7f1d1d" : "#78350f");
      capGrad.addColorStop(1, "#271408");
      ctx.fillStyle = capGrad;
      ctx.strokeStyle = isCritical ? "#fca5a5" : "#fbbf24";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(capX - 15, fuseY - 10, 17, 20, 4);
      ctx.fill();
      ctx.stroke();

      // Tiny glowing detonator LED on brass cap
      ctx.beginPath();
      ctx.arc(capX - 6.5, fuseY, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = !st.isFeedFresh
        ? "#ef4444"
        : isCritical
        ? "#fef08a"
        : st.active
        ? st.liveWinning
          ? "#34d399"
          : "#f87171"
        : "#fbbf24";
      ctx.fill();
      ctx.restore();

      // 4. Burning Fuse Tip Corona & Deterministic AmbientParticlePool Sparks
      const tipPulse = reducedMotion ? 0.6 : 0.65 + 0.35 * Math.sin(tick * 5.2);
      const coronaR = (st.active ? 16 : 9) + (isCritical ? 8 : 0) + tipPulse * 6;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const tipGlow = ctx.createRadialGradient(tipX, fuseY, 1, tipX, fuseY, coronaR);
      if (isCritical) {
        tipGlow.addColorStop(0, "rgba(254, 249, 195, 0.96)");
        tipGlow.addColorStop(0.35, "rgba(239, 68, 68, 0.72)");
        tipGlow.addColorStop(1, "rgba(239, 68, 68, 0)");
      } else if (st.active) {
        tipGlow.addColorStop(0, "rgba(254, 249, 195, 0.95)");
        tipGlow.addColorStop(0.38, "rgba(249, 115, 22, 0.68)");
        tipGlow.addColorStop(1, "rgba(245, 158, 11, 0)");
      } else {
        tipGlow.addColorStop(0, "rgba(253, 224, 71, 0.78)");
        tipGlow.addColorStop(0.45, "rgba(245, 158, 11, 0.3)");
        tipGlow.addColorStop(1, "rgba(245, 158, 11, 0)");
      }
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(tipX, fuseY, coronaR, 0, Math.PI * 2);
      ctx.fill();

      // White-hot burning core
      ctx.beginPath();
      ctx.arc(tipX, fuseY, st.active ? 3.8 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = "#fefce8";
      ctx.fill();

      // 250ms Lock-In Ignition Switch Flash Ring
      if (isLockFlashing && !reducedMotion) {
        const rem01 = Math.max(0, Math.min(1, (st.lockFlashUntilMs - nowMs) / 250));
        const flashR = 10 + (1 - rem01) * 44;
        const flashColor =
          st.direction === "UP"
            ? `rgba(52, 211, 153, ${(rem01 * 0.9).toFixed(3)})`
            : `rgba(248, 113, 113, ${(rem01 * 0.9).toFixed(3)})`;
        ctx.strokeStyle = flashColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tipX, fuseY, flashR, 0, Math.PI * 2);
        ctx.stroke();

        // One-shot ignition spark burst on lock-in
        if (lastLockBurstMs !== st.lockFlashUntilMs && quality !== "low") {
          lastLockBurstMs = st.lockFlashUntilMs;
          particlePool.spawnBurst(
            tipX,
            fuseY,
            st.direction === "UP" ? "gold_spark" : "crimson_ember",
            quality === "high" ? 12 : 6
          );
        }
      }
      ctx.restore();

      // Emit continuous deterministic sparks at the burning tip via AmbientParticlePool
      if (!reducedMotion && quality !== "low") {
        const emitEvery = st.active ? (isCritical ? 0.22 : 0.42) : 1.5;
        if (tick - lastSparkEmitTick >= emitEvery) {
          lastSparkEmitTick = tick;
          const burstKind =
            isCritical || (st.active && !st.liveWinning) ? "crimson_ember" : "gold_spark";
          const burstCount = st.active ? (isCritical ? 5 : 3) : 1;
          particlePool.spawnBurst(tipX, fuseY, burstKind, burstCount);
        }
        particlePool.stepAndRender(
          ctx,
          width,
          height,
          Math.min(36, cinematicDirector.getParticleCap())
        );
      }

      // 5. Crisp Diegetic HUD Readout inside top edge of fuse chamber (responsive width-aware labels)
      ctx.save();
      const compactHud = width < 420;
      ctx.font = compactHud
        ? "700 8.5px ui-monospace, SFMono-Regular, monospace"
        : "700 9px ui-monospace, SFMono-Regular, monospace";
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = isCritical
        ? "#fca5a5"
        : st.active
        ? st.liveWinning
          ? "#6ee7b7"
          : "#fda4af"
        : "#a1a1aa";
      const leftLabel = !st.isFeedFresh
        ? compactHud
          ? "BAĞLANTI YOK"
          : "BAĞLANTI BEKLENİYOR"
        : st.active
        ? isCritical
          ? compactHud
            ? `KRİTİK · ${(st.remainingMs / 1000).toFixed(1)}s`
            : `KRİTİK AŞIRI ISINMA · ${(st.remainingMs / 1000).toFixed(1)}s`
          : `FİTİL YANIYOR · ${st.direction === "UP" ? "YUKARI ▲" : "AŞAĞI ▼"}`
        : compactHud
        ? "FİTİL HAZIR"
        : "FİTİL HAZIR · YUKARI / AŞAĞI KİLİTLE";
      ctx.fillText(leftLabel, capX + 8, 5);

      ctx.textAlign = "right";
      ctx.fillStyle = st.streak >= 2 ? "#fcd34d" : "#71717a";
      const rightLabel = st.active
        ? `${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(3)}%`
        : st.streak >= 2
        ? `${st.streak}x SERİ`
        : compactHud
        ? "10.0s CANLI"
        : "10.0s GERÇEK FİYAT";
      ctx.fillText(rightLabel, rightX, 5);
      ctx.restore();

      ctx.restore();
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    isPaused,
    resetFpsWindow,
    qualityRef,
    getFrameIntervalMs,
    reportFrame,
    syncBackingStore,
  ]);

  return (
    <div className="relative overflow-hidden rounded-lg border border-amber-500/30 bg-black/90">
      <canvas
        ref={canvasRef}
        className="block h-[58px] w-full sm:h-[70px]"
        aria-label="Canlı Kıvılcımlı Fitil Arenası Göstergesi"
      />
    </div>
  );
};
